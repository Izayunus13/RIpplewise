'use client';

import { Environment, Lightformer, Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { AQUA, AQUA_SOFT, dropletGeometry, KEY_DAWN, KEY_NIGHT, look, mixLook, MOOD_ACCENT, MOOD_ACCENT_LIGHT, pointer, VIOLET } from '../shared';
import { useScene, type Quality } from '../store';
import { FORMATIONS, type FormationName } from './formations';

const CAM_Z = 10;
const FOV = 40;
const MOVE_TIME = 0.7; // formation transitions settle in ~2 s, a slow glide behind the page
const HALF_TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
const RING_TILT = 1.18; // rad: rings read as ripples seen from slightly above

const obj = new THREE.Object3D();
const target = new THREE.Vector3();
const accent = new THREE.Color();
const dawnAccent = new THREE.Color();

/** Background ornaments in the root scene: glass droplets, ripple rings, light-blade rods and drifting particles. */
export function Ornaments({ formation, quality, rtl }: { formation: FormationName; quality: Quality; rtl: boolean }) {
  const mood = useScene((s) => s.mood);
  const theme = useScene((s) => s.theme);
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const f = FORMATIONS[formation];
  const drops = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.Group>(null);
  const rods = useRef<THREE.Group>(null);
  const geo = useMemo(() => dropletGeometry(), []);
  const state = useMemo(
    () => ({ pos: Array.from({ length: 8 }, () => new THREE.Vector3(0, -8, -6)), size: new Float32Array(8) }),
    [],
  );
  const count = quality === 'low' ? 4 : 8;

  useFrame(({ camera, clock, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const aspect = size.width / Math.max(size.height, 1);
    const mirror = rtl ? -1 : 1;
    const place = (fx: number, fy: number, z: number) =>
      target.set(fx * mirror * HALF_TAN * (CAM_Z - z) * aspect * 0.95, fy * HALF_TAN * (CAM_Z - z) * 0.92, z);

    // scroll parallax (ornaments trail the page) and a subtle cursor drift
    const scroll = Math.min(window.scrollY, 2400) * 0.0012;
    easing.damp3(camera.position, [pointer.x * 0.35, pointer.y * 0.22 - scroll, CAM_Z], 0.6, dt);
    camera.lookAt(0, -scroll, 0);

    const d = drops.current!;
    d.count = count;
    f.droplets.slice(0, count).forEach(([fx, fy, z, s], i) => {
      place(fx, fy, z);
      target.y += 0.12 * Math.sin(t * 0.6 + i * 1.7);
      easing.damp3(state.pos[i], target, MOVE_TIME, dt);
      state.size[i] += (s - state.size[i]) * (1 - Math.exp(-dt / MOVE_TIME));
      obj.position.copy(state.pos[i]);
      obj.rotation.set(0.25 * Math.sin(t * 0.4 + i), t * 0.2 * (i % 2 ? 1 : -1), 0.2 * Math.sin(t * 0.5 + i * 2));
      obj.scale.setScalar(state.size[i]);
      obj.updateMatrix();
      d.setMatrixAt(i, obj.matrix);
    });
    d.instanceMatrix.needsUpdate = true;

    // theme (§18.10): night = cool rim + additive glowing blades; dawn = warm key, deeper accents, normal blending
    // (additive light disappears on a pale page). look.light is damped in Scene, so this crosses over in ~600 ms.
    accent.set(MOOD_ACCENT[mood]).lerp(dawnAccent.set(MOOD_ACCENT_LIGHT[mood]), look.light);
    const blending = look.light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    key.current!.color.copy(KEY_NIGHT).lerp(KEY_DAWN, look.light);
    key.current!.intensity = mixLook(0.4, 1.4);
    rim.current!.intensity = mixLook(1.6, 0.3);
    const glass = d.material as THREE.MeshPhysicalMaterial;
    glass.emissiveIntensity = mixLook(0.12, 0.02);
    glass.opacity = mixLook(0.36, 0.5);
    rings.current!.children.forEach((ring, i) => {
      const [fx, fy, z, r] = f.rings[i];
      place(fx, fy, z);
      easing.damp3(ring.position, target, MOVE_TIME, dt);
      const breathe = r * (1 + 0.04 * Math.sin(t * 0.9 + i * 2.1));
      easing.damp3(ring.scale, [breathe, breathe, breathe], MOVE_TIME, dt);
      ring.rotation.set(RING_TILT, 0, t * 0.05);
      const m = (ring as THREE.Mesh).material as THREE.MeshBasicMaterial;
      m.blending = blending;
      easing.dampC(m.color, accent, 0.3, dt);
    });

    rods.current!.children.forEach((rod, i) => {
      const [fx, fy, z, deg, len] = f.rods[i];
      place(fx, fy, z);
      easing.damp3(rod.position, target, MOVE_TIME, dt);
      easing.dampE(rod.rotation, [0, 0, ((deg * Math.PI) / 180) * mirror], MOVE_TIME, dt);
      easing.damp(rod.scale, 'y', len * (1 + 0.03 * Math.sin(t * 1.3 + i)), MOVE_TIME, dt);
      rod.visible = rod.scale.y > 0.05;
      rod.children.forEach((part, k) => {
        const m = (part as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (k) m.blending = blending;
        easing.dampC(m.color, k ? accent : accentCore(accent), 0.3, dt);
      });
    });
  });

  return (
    <>
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 4]} scale={[10, 3, 1]} />
        <Lightformer form="ring" intensity={3} position={[-5, 1, -3]} scale={4} color={VIOLET} />
        <Lightformer form="rect" intensity={1.4} position={[5, -2, 2]} scale={[4, 6, 1]} color={AQUA} />
      </Environment>
      <directionalLight ref={key} position={[-3, 6, 5]} intensity={0.4} />
      {/* cool rim from behind: strong at night, nearly off at dawn */}
      <directionalLight ref={rim} position={[4, 2, -6]} intensity={1.6} color={AQUA} />
      <instancedMesh ref={drops} args={[geo, undefined, 8]} frustumCulled={false}>
        <meshPhysicalMaterial
          color={AQUA_SOFT}
          transparent
          opacity={0.36}
          roughness={0.05}
          clearcoat={1}
          iridescence={0.5}
          iridescenceIOR={1.3}
          envMapIntensity={1.8}
          emissive={AQUA}
          emissiveIntensity={0.12}
          depthWrite={false}
        />
      </instancedMesh>
      <group ref={rings}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, -8, -6]} scale={0.01}>
            <torusGeometry args={[1, 0.008, 6, 128]} />
            <meshBasicMaterial
              transparent
              opacity={0.3 - i * 0.06}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
      <group ref={rods}>
        {[0, 1, 2].map((i) => (
          <group key={i} position={[0, -8, -6]} scale={[1, 0.01, 1]}>
            {/* bright core (blooms on the high tier) + soft halo so it still glows without post-processing */}
            <mesh>
              <cylinderGeometry args={[0.014, 0.014, 1, 8, 1, true]} />
              <meshBasicMaterial toneMapped={false} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.09, 0.09, 1, 12, 1, true]} />
              <meshBasicMaterial
                transparent
                opacity={0.14}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>
      {quality !== 'low' && (
        <Sparkles
          count={quality === 'high' ? 60 : 28}
          scale={[16, 9, 6]}
          position={[0, 0, -2]}
          size={2.2}
          speed={0.25}
          opacity={0.5}
          color={(theme === 'light' ? MOOD_ACCENT_LIGHT : MOOD_ACCENT)[mood]}
        />
      )}
    </>
  );
}

const core = new THREE.Color();
/** Core of a light blade: at night the accent pushed past 1.0 and toward white (a hot filament that blooms); at dawn
 *  the plain deeper accent, since a white core is invisible on a pale page and bloom is softer. */
function accentCore(c: THREE.Color) {
  return core.copy(c).lerp(WHITE, mixLook(0.35, 0)).multiplyScalar(mixLook(1.5, 1));
}
const WHITE = new THREE.Color('#ffffff');
