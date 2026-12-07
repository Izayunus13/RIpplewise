'use client';

import { View } from '@react-three/drei';
import { Suspense } from 'react';
import { PlipStage } from './PlipStage';

/** Loaded lazily by PlipView: the DOM side of a drei View whose contents render in the shared canvas. */
export default function PlipPortal({ className }: { className?: string }) {
  return (
    <View className={className} index={3}>
      <Suspense fallback={null}>
        <PlipStage />
      </Suspense>
    </View>
  );
}
