// The client-side AuthGuard renders only a loader on the server, so this segment never prerenders.
export const instant = false;

export default function NoModal() {
  return null;
}
