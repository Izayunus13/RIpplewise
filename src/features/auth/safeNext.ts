/** Only same-app relative paths; anything else (//evil.com, https://…, javascript:) falls back to the dashboard. */
export const safeNext = (next: string | null) => (next && /^\/(?!\/)[\w\-/?=&%.]*$/.test(next) ? next : '/dashboard');
