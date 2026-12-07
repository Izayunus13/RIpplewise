'use client';

import { Environment, Lightformer, PerspectiveCamera } from '@react-three/drei';
import { AQUA, VIOLET } from '../shared';
import { Plip } from './Plip';

/** Everything inside one PlipView: its own camera, studio light (Lightformers, no HDR download) and Plip. */
export function PlipStage() {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0.3, 6.4]} fov={30} onUpdate={(c) => c.lookAt(0, -0.22, 0)} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-2, 5, 4]} intensity={2.2} />
      <pointLight position={[1.8, 2.2, -2.5]} intensity={18} color={VIOLET} distance={9} />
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
