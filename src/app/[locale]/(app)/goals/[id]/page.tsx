import { Suspense } from 'react';
import { connection } from 'next/server';
import { GoalDetail } from '@/features/goals';
import { pageMeta } from '../../../_lib/meta';

export const generateMetadata = pageMeta('goal');

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

// The goal id is only known per request, so the title (which awaits params) is too. This marker tells Next.js the
// page streams request-time content on purpose; without it the production build fails with "metadata is blocked".
async function DynamicMarker() {
  await connection();
  return null;
}

export default async function GoalPage({ params }: PageProps<'/[locale]/goals/[id]'>) {
  const { id } = await params;
  return (
    <>
      <GoalDetail id={id} />
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
    </>
  );
}
