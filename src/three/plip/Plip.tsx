'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { AQUA, look, mixLook, MOOD_ACCENT, MOOD_ACCENT_LIGHT, MOOD_BODY, pointer, VIOLET } from '../shared';
import { useScene, type Mood } from '../store';

export const PLIP_URL = '/models/plip.glb';

type V3 = [number, number, number];
/**
 * Mood poses in glTF space (+Y up, +Z toward the viewer, +X = Plip's own left). Arm/leg values are aim directions
 * for the left side (right mirrors X unless armR is given), converted from assets-src/blender/plip.py.
 * brow = [raise, inner tilt in degrees]; tilt = body lean in degrees.
 */
const POSE: Record<
  Mood,
  { armL: V3; armR?: V3; reach?: number; leg: V3; brow: [number, number]; pupil: number; tilt: V3 }
> = {
  calm: {
    armL: [0.45, -1, 0.15],
    leg: [0.12, -1, 0.12],
    brow: [0, -4],
    pupil: 1,
    tilt: [0, -6, -3],
  },
  worried: { armL: [-0.5, -0.45, 0.85], leg: [-0.1, -1, 0.15], brow: [0.05, 28], pupil: 0.95, tilt: [0, 4, 5] },
  alarmed: {
    armL: [-0.41, 0.03, 0.91],
    reach: 1.7,
    leg: [0.04, -1, -0.05],
    brow: [0.075, 12],
    pupil: 0.78,
    tilt: [-5, 0, 0],
  },
  celebrating: { armL: [0.55, 0.95, 0.15], leg: [0.45, -1, 0.25], brow: [0.045, -8], pupil: 1, tilt: [0, -4, -7] },
};
const MOUTH: Record<Mood, string> = {
  calm: 'Mouth',
  worried: 'Mouth_Worried',
  alarmed: 'Mouth_Alarmed',
  celebrating: 'Mouth_Celebrating',
};
const BROW_REST_TILT = -4; // the GLB is exported in the calm pose
const MOOD_TIME = 0.14; // damping smooth time: mood changes settle in about 0.5 s (brief: ≤ 600 ms)
const FLOOR_Y = -1.5;
const SPARKS = 10;
const WAVE_ARM: V3 = [-0.95, 0.75, 0.35]; // Plip's right arm raised (not mirrored)
const HOP_TIME = 0.95; // s: anticipation dip → air → landing squash
// Every idle beat runs on fixed cycles (no randomness), so Plip's loop looks the same however long the page is open.
const HOP_EVERY = 8; // s, first hop at HOP_EVERY - HOP_OFFSET
const HOP_OFFSET = 5;
const GLANCES: [number, number][] = [[0, 0], [0.5, 0.12], [-0.45, -0.08], [0.2, 0.25], [-0.55, 0.05], [0.1, -0.2]];
const GLANCE_EVERY = 2.2; // s per glance → a 13.2 s cycle
const BLINKS = [3.4, 7.9, 8.2, 12.6]; // s within a 16 s cycle (7.9 + 8.2 is a double blink)
const BLINK_EVERY = 16;

/** Vertical offset over one hop, h in [0, 1): a dip to wind up, a parabola in the air, a soft landing dip. */
function hopCurve(h: number) {
  if (h < 0.18) return -0.07 * Math.sin((h / 0.18) * (Math.PI / 2));
  if (h < 0.78) {
    const u = (h - 0.18) / 0.6;
    return -0.07 * (1 - u) ** 2 + 0.34 * 4 * u * (1 - u);
  }
  return -0.05 * Math.sin(Math.PI * ((h - 0.78) / 0.22));
}

const DOWN = new THREE.Vector3(0, -1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const col = new THREE.Color();
const dawnCol = new THREE.Color();
const D2R = Math.PI / 180;

function aim(out: THREE.Quaternion, d: V3, mirror: number) {
  return out.setFromUnitVectors(DOWN, v.set(d[0] * mirror, d[1], d[2]).normalize());
}

let mounted = 0; // several PlipViews can be on screen; the static fallback hides while any is live

export function Plip() {
  const gltf = useGLTF(PLIP_URL, false); // meshopt only: no Draco decoder fetched from a CDN
  // clone + rig in one memo: rig mutates the clone, and StrictMode runs memo factories twice in development
  const { scene, parts } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    return { scene: clone, parts: rig(clone) };
  }, [gltf.scene]);
  const outer = useRef<THREE.Group>(null);
  const floor = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Group>(null);
  const anim = useRef({
    seenParty: useScene.getState().celebratedAt,
    partyAt: -10,
    px: -1,
    py: -1,
    movedAt: -10,
  });

  useEffect(() => {
    mounted++;
    useScene.getState().setReady(true);
    return () => {
      mounted--;
      useScene.getState().setReady(mounted > 0);
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const a = anim.current;
    const { mood, celebratedAt } = useScene.getState();
    if (celebratedAt !== a.seenParty) {
      a.seenParty = celebratedAt;
      a.partyAt = t;
    }
    const partyAge = t - a.partyAt;
    const shown: Mood = partyAge < 1.6 ? 'celebrating' : mood;
    const pose = POSE[shown];
    const g = outer.current!;

    // where to look: follow the cursor while it moves, otherwise glance around now and then
    const view = state.size as typeof state.size & { left?: number; top?: number };
    const cx = (view.left ?? 0) + view.width / 2;
    const cy = (view.top ?? 0) + view.height / 2;
    if (pointer.clientX !== a.px || pointer.clientY !== a.py) {
      a.px = pointer.clientX;
      a.py = pointer.clientY;
      a.movedAt = t;
    }
    const following = pointer.clientX >= 0 && t - a.movedAt < 2.5;
    const glance = GLANCES[Math.floor(t / GLANCE_EVERY) % GLANCES.length];
    const gx = following ? THREE.MathUtils.clamp((pointer.clientX - cx) / (window.innerWidth / 2), -1, 1) : glance[0];
    const gy = following ? THREE.MathUtils.clamp((cy - pointer.clientY) / (window.innerHeight / 2), -1, 1) : glance[1];

    // hop: once per HOP_EVERY cycle when content, never while worried or alarmed; touch-down splashes one ripple
    const happy = shown === 'calm' || shown === 'celebrating';
    const cycle = (t + HOP_OFFSET) % HOP_EVERY;
    const h = happy ? cycle / HOP_TIME : -1;
    const hopping = h >= 0 && h < 1;
    const hopY = hopping ? hopCurve(h) : 0;
    const sinceTouch = cycle - 0.78 * HOP_TIME;
    const splash = happy && sinceTouch >= 0 && sinceTouch < 0.9 ? sinceTouch / 0.9 : -1;
    const air = hopping && h > 0.18 && h < 0.78 ? Math.sin(Math.PI * ((h - 0.18) / 0.6)) : 0;

    // bob: a damped follower on a layered target (springy, not a bare sine); squash & stretch from its speed,
    // the hop's wind-up and landing, and a slow breath
    const prevY = g.position.y;
    const bob = 0.07 * Math.sin(t * 1.4) + 0.025 * Math.sin(t * 3.1 + 1.3);
    easing.damp(g.position, 'y', bob * (hopping ? 0.3 : 1) + hopY, hopping ? 0.035 : 0.18, dt);
    const vy = (g.position.y - prevY) / Math.max(dt, 1e-3);
    const squash = THREE.MathUtils.clamp(vy * 0.3 + Math.min(0, hopY) * 1.5 + 0.012 * Math.sin(t * 2.1), -0.12, 0.1);
    easing.damp3(g.scale, [1 - squash / 2, 1 + squash, 1 - squash / 2], 0.06, dt);
    const spin = partyAge < 0.9 ? Math.PI * 2 * (1 - (1 - partyAge / 0.9) ** 3) : 0;
    g.rotation.y = spin;

    // lean toward the mood pose, idle sway, a little yaw toward the gaze and a curious head tilt
    easing.dampE(
      scene.rotation,
      [
        pose.tilt[0] * D2R + 0.03 * Math.sin(t * 1.1) - gy * 0.08,
        pose.tilt[1] * D2R + gx * 0.28,
        pose.tilt[2] * D2R + 0.05 * Math.sin(t * 0.8) - gx * 0.07,
      ],
      0.25,
      dt,
    );

    // limbs: arms ease into the mood pose, lag behind the body (they rise as it falls) and flare out mid-hop;
    // when calm, the right arm now and then lifts into a wave; legs dangle with a lagged swing
    const lift = THREE.MathUtils.clamp(-vy * 0.35, -0.35, 0.5) + 0.06 * Math.sin(t * 1.4 - 0.9);
    const wave = shown === 'calm' && !hopping ? Math.max(0, Math.sin(t * 0.45 - 1)) ** 6 : 0;
    parts.arms.forEach(([arm, rest], i) => {
      const mirror = i === 0 ? 1 : -1;
      const own = i === 1 && pose.armR;
      const base = own ? pose.armR! : pose.armL;
      const d: V3 = [(own ? base[0] : base[0] * mirror) + air * 0.45 * mirror, base[1] + lift + air * 0.7, base[2]];
      if (i === 1 && wave) for (let k = 0; k < 3; k++) d[k] += (WAVE_ARM[k] - d[k]) * wave;
      aim(q, d, 1);
      if (i === 1 && wave > 0.05) q.premultiply(q2.setFromAxisAngle(Z, wave * 0.45 * Math.sin(t * 11)));
      easing.dampQ(arm.quaternion, q, hopping ? 0.07 : MOOD_TIME, dt);
      easing.damp(arm.scale, 'y', rest.y * (pose.reach ?? 1), MOOD_TIME, dt);
    });
    parts.legs.forEach((leg, i) => {
      const mirror = i === 0 ? 1 : -1;
      const swing = THREE.MathUtils.clamp(-vy * 0.8, -0.35, 0.35);
      aim(q, [pose.leg[0], pose.leg[1], pose.leg[2] + swing + 0.06 * Math.sin(t * 2.2 + i)], mirror);
      easing.dampQ(leg.quaternion, q, 0.32, dt);
    });

    // face: brows (raise + inner tilt), pupils (size + gaze), mouth swap, blinks
    const [raise, tilt] = pose.brow;
    parts.brows.forEach(([brow, restPos, restQ], i) => {
      const mirror = i === 0 ? 1 : -1;
      easing.damp3(brow.position, [restPos.x, restPos.y + raise, restPos.z], MOOD_TIME, dt);
      q.copy(restQ).multiply(q2.setFromAxisAngle(Z, -(tilt - BROW_REST_TILT) * mirror * D2R));
      easing.dampQ(brow.quaternion, q, MOOD_TIME, dt);
    });
    parts.pupils.forEach(([pupil, rest]) => {
      easing.damp3(pupil.scale, [rest.x * pose.pupil, rest.y * pose.pupil, rest.z], MOOD_TIME, dt);
      easing.dampE(pupil.rotation, [-gy * 0.3, gx * 0.4, 0], 0.12, dt);
    });
    parts.mouths.forEach((m, name) => {
      const on = name === MOUTH[shown];
      easing.damp3(m.scale, on ? [1, 1, 1] : [0.001, 0.001, 0.001], 0.07, dt);
      m.visible = m.scale.x > 0.01;
    });
    const bt = t % BLINK_EVERY;
    const bp = BLINKS.reduce((m, at) => (bt >= at && bt <= at + 0.16 ? (bt - at) / 0.16 : m), -1);
    const blink = bp >= 0 ? Math.sin(Math.PI * bp) : 0;
    parts.lids.forEach(([lid, idx]) => (lid.morphTargetInfluences![idx] = blink));

    // colour: body, core, limbs and floor rings ease to the mood tint
    col.set(MOOD_BODY[shown]);
    easing.dampC(parts.shell.color, col, MOOD_TIME, dt);
    easing.dampC(parts.shell.emissive, col, MOOD_TIME, dt);
    easing.dampC(parts.limb.color, col, MOOD_TIME, dt);
    easing.dampC(parts.core.color, col.multiplyScalar(mixLook(0.78, 1)), MOOD_TIME, dt);
    // theme (§18.10): at dawn the body is a little denser and glows less; accents take the deeper light-theme hues and blend
    // normally, since additive light vanishes on a pale page
    dawnShell(parts.shell);
    col.set(MOOD_ACCENT[shown]).lerp(dawnCol.set(MOOD_ACCENT_LIGHT[shown]), look.light);
    const blending = look.light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    SPARK_AQUA.blending = SPARK_VIOLET.blending = blending;

    // water floor: ripple rings drift outward under Plip; the contact shadow tightens as Plip dips
    const f = floor.current!;
    f.children.forEach((child, i) => {
      if (i === 0) {
        const s = 1 - g.position.y * 1.2;
        child.scale.set(s, s, s);
        ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (0.42 - g.position.y * 0.6) * mixLook(1, 0.55);
        return;
      }
      const s = i === 1 ? splash : -1;
      const p = s >= 0 ? s : (t / 3.2 + i / 3) % 1;
      child.scale.setScalar(s >= 0 ? 0.35 + s * 1.25 : 0.5 + p * 1.1); // stays inside the PlipView rect
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.blending = blending;
      easing.dampC(mat.color, col, MOOD_TIME, dt);
      mat.opacity = s >= 0 ? 0.9 * (1 - s) : 0.55 * Math.sin(Math.PI * p);
    });

    // sparkles: orbit while celebrating, burst outward on celebrate()
    const sp = sparks.current!;
    const live = shown === 'celebrating';
    sp.visible = live;
    if (live) {
      const burst = partyAge < 1.2 ? 1 - partyAge / 1.2 : 0;
      sp.children.forEach((s, i) => {
        const ang = (i / SPARKS) * Math.PI * 2 + t * 0.35;
        const r = 1.5 + 0.12 * Math.sin(t * 2 + i) + burst * 0.8;
        s.position.set(Math.cos(ang) * r, 0.25 + Math.sin(ang) * r * 0.75, 0.4);
        s.rotation.z = t * (i % 2 ? 1.2 : -1.2);
        s.scale.setScalar((0.6 + 0.4 * Math.sin(t * 5 + i * 1.7)) * (i % 3 ? 0.09 : 0.13) * (1 + burst));
      });
    }
  });

  return (
    <>
      <group ref={outer}>
        <primitive object={scene} />
        <group ref={sparks}>
          {Array.from({ length: SPARKS }, (_, i) => (
            <mesh key={i} geometry={STAR} material={i % 2 ? SPARK_VIOLET : SPARK_AQUA} />
          ))}
        </group>
      </group>
      <group ref={floor} position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh renderOrder={-1}>
          <circleGeometry args={[0.95, 48]} />
          <meshBasicMaterial map={shadowTexture()} transparent depthWrite={false} color="#01040E" />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <ringGeometry args={[0.97, 1, 96]} />
            <meshBasicMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}

const STAR = (() => {
  const s = new THREE.Shape();
  for (let k = 0; k < 8; k++) {
    const r = k % 2 ? 0.22 : 1;
    const ang = (k * Math.PI) / 4 + Math.PI / 2;
    if (k) s.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    else s.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  return new THREE.ShapeGeometry(s);
})();
const sparkMat = (c: string) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(c).multiplyScalar(1.6),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
const SPARK_AQUA = sparkMat(AQUA);
const SPARK_VIOLET = sparkMat(VIOLET);

function dawnShell(shell: THREE.MeshPhysicalMaterial) {
  shell.opacity = mixLook(0.62, 0.7);
  shell.emissiveIntensity = mixLook(0.1, 0.07);
}

let shadowTex: THREE.CanvasTexture | null = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

/** Finds the named nodes, records rest transforms and swaps in the real-time water materials. */
function rig(scene: THREE.Object3D) {
  const node = (name: string) => {
    const o = scene.getObjectByName(name);
    if (!o) throw new Error(`plip.glb is missing node ${name}`);
    return o;
  };
  // GLTFLoader wraps a node that has both a mesh and children in an Object3D, with the mesh as a child
  const bodyNode = node('Body');
  const body = ((bodyNode as THREE.Mesh).isMesh
    ? bodyNode
    : bodyNode.children.find((c) => (c as THREE.Mesh).isMesh && !/^(Arm|Leg|Brow|Eye|Mouth)/.test(c.name))) as THREE.Mesh;
  if (!body) throw new Error('plip.glb Body has no mesh');
  // Tinted water without a transmission pass (which breaks inside drei View scissors and costs a full extra
  // render): a glossy translucent shell over a soft inner core, so the middle reads lighter than the rim.
  const shell = new THREE.MeshPhysicalMaterial({
    transparent: true,
    opacity: 0.62,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 0.35,
    iridescenceIOR: 1.3,
    envMapIntensity: 1.5,
    emissiveIntensity: 0.1,
    depthWrite: false,
  });
  body.material = shell;
  body.renderOrder = 2;
  const core = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.72, depthWrite: false });
  const coreMesh = new THREE.Mesh(body.geometry, core);
  coreMesh.scale.setScalar(0.84);
  coreMesh.renderOrder = 1;
  body.add(coreMesh);

  const limb = new THREE.MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.4 });
  limb.color.set(AQUA);
  for (const n of ['Arm_L', 'Arm_R', 'Leg_L', 'Leg_R']) (node(n) as THREE.Mesh).material = limb;

  const lid = (n: string): [THREE.Mesh, number] => {
    const m = node(n) as THREE.Mesh;
    return [m, m.morphTargetDictionary?.blink ?? 0];
  };
  return {
    shell,
    core,
    limb,
    arms: ['Arm_L', 'Arm_R'].map((n) => [node(n), node(n).scale.clone()] as const),
    legs: ['Leg_L', 'Leg_R'].map(node),
    brows: ['Brow_L', 'Brow_R'].map((n) => [node(n), node(n).position.clone(), node(n).quaternion.clone()] as const),
    pupils: ['Pupil_L', 'Pupil_R'].map((n) => [node(n), node(n).scale.clone()] as const),
    mouths: new Map(Object.values(MOUTH).map((n) => [n, node(n)])),
    lids: [lid('Lid_L'), lid('Lid_R')],
  };
}

useGLTF.preload(PLIP_URL, false);
