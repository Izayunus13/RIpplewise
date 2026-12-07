import { notFound } from 'next/navigation';

// A 404 can't be validated for instant navigation (it always throws), so opt it out.
export const instant = false;

// Unknown paths under a locale render [locale]/not-found.tsx inside the localized layout.
export default function CatchAll() {
  notFound();
}
