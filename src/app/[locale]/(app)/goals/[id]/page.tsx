import { GoalDetail } from '@/features/goals';

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
// Its title comes from ../layout.tsx.
export const instant = false;

export default async function GoalPage({ params }: PageProps<'/[locale]/goals/[id]'>) {
  const { id } = await params;
  return <GoalDetail id={id} />;
}
