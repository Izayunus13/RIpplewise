import { AddTransactionModal } from '@/features/transactions';

// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default function AddModal() {
  return <AddTransactionModal />;
}
