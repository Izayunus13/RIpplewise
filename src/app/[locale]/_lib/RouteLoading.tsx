import { Skeleton } from '@/ui';

/** Shared loading.tsx body: a neutral skeleton (no text, so no translations needed in the static shell). */
export function RouteLoading() {
  return (
    <div aria-busy="true" className="mx-auto grid w-full max-w-5xl gap-4 p-4 pt-8">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-36" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}
