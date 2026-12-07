/** Joins class names, skipping falsy ones (the shadcn `cn` helper's call shape, without tailwind-merge). */
export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
