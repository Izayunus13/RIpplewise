'use client';
import FlowFieldBackground from '@/components/ui/flow-field-background';
import { useBackgroundMotion } from './backgroundMotion';

/** The §19 flow field behind every page, switched by the user's background-animation setting. */
export function FlowBackground() {
  return <FlowFieldBackground enabled={useBackgroundMotion()} />;
}
