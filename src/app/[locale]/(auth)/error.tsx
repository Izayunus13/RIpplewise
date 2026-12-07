'use client';
import { RouteError } from '../_lib/RouteError';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError reset={reset} />;
}
