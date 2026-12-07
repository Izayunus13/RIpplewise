/** Swap `[[goal:id]]`, `[[recurring:id]]`, `[[category:id]]` refs for the user's own names (never sent to the server or the bank). */
export type RefNames = Partial<Record<'goal' | 'recurring' | 'category', Record<string, string>>>;

export const resolveRefs = (text: string, names: RefNames, fallback: (kind: string) => string) =>
  text.replace(/\[\[(goal|recurring|category):([^\]]+)\]\]/g, (_, kind: keyof RefNames, id: string) => names[kind]?.[id] ?? fallback(kind));
