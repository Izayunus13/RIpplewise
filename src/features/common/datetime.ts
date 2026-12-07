// shortcut: <input type="datetime-local|date"> works in the browser's timezone, not profile.timezone; fine while they match (timezoneSource 'auto'), revisit for travellers with a manual override.
const pad = (n: number) => String(n).padStart(2, '0');

/** epoch ms → "YYYY-MM-DDTHH:mm" (or "YYYY-MM-DD" with dateOnly) in browser-local time. */
export function toLocalInput(t: number, dateOnly = false) {
  const d = new Date(t);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return dateOnly ? date : `${date}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DD[THH:mm]" → epoch ms (browser-local); undefined when empty/invalid. */
export function fromLocalInput(v: string): number | undefined {
  if (!v) return undefined;
  const t = new Date(v.length === 10 ? `${v}T00:00` : v).getTime();
  return Number.isFinite(t) ? t : undefined;
}
