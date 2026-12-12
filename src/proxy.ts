import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

// Locale detection + prefixing (cookie NEXT_LOCALE → Accept-Language → en). Signed-in profile locale is applied client-side.
export default createMiddleware(routing);

export const config = { matcher: '/((?!api|admin|_next|_vercel|.*\\..*).*)' };
