'use client';

import { Environment, Lightformer, PerspectiveCamera } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import { AQUA, KEY_DAWN, KEY_NIGHT, mixLook, look, VIOLET } from '../shared';
import { Plip } from './Plip';

/** Everything inside one PlipView: its own camera, studio light (Lightformers, no HDR download) and Plip. */
export function PlipStage() {
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.PointLight>(null);
  // night: cool key + strong violet rim; dawn: warm, brighter key and a softer rim (look.light is damped in Scene)
  useFrame(() => {
    key.current!.color.copy(KEY_NIGHT).lerp(KEY_DAWN, look.light);
    key.current!.intensity = mixLook(2.2, 3.2);
    rim.current!.intensity = mixLook(18, 11);
  });
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0.3, 6.4]} fov={30} onUpdate={(c) => c.lookAt(0, -0.22, 0)} />
      <ambientLight intensity={0.35} />
      <directionalLight ref={key} position={[-2, 5, 4]} intensity={2.2} />
      <pointLight ref={rim} position={[1.8, 2.2, -2.5]} intensity={18} color={VIOLET} distance={9} />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 4]} scale={[8, 2.5, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-4, 0.5, 2]} scale={[2, 6, 1]} color={AQUA} />
        <Lightformer form="ring" intensity={4} position={[3, 1.5, -3]} scale={2.5} color={VIOLET} />
        <Lightformer form="rect" intensity={0.8} position={[0, -3, 2]} scale={[8, 1, 1]} color="#1E3A6E" />
      </Environment>
      <Plip />
    </>
  );
}
