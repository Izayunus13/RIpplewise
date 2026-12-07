// Every bank bundled, for synchronous rendering on the server (chat route) and in Functions. Never import from the browser.
import ar from '../../../messages/ai/ar.json';
import bn from '../../../messages/ai/bn.json';
import de from '../../../messages/ai/de.json';
import es from '../../../messages/ai/es.json';
import fil from '../../../messages/ai/fil.json';
import fr from '../../../messages/ai/fr.json';
import hi from '../../../messages/ai/hi.json';
import id from '../../../messages/ai/id.json';
import it from '../../../messages/ai/it.json';
import ja from '../../../messages/ai/ja.json';
import ko from '../../../messages/ai/ko.json';
import ms from '../../../messages/ai/ms.json';
import nl from '../../../messages/ai/nl.json';
import pl from '../../../messages/ai/pl.json';
import ptBR from '../../../messages/ai/pt-BR.json';
import ru from '../../../messages/ai/ru.json';
import th from '../../../messages/ai/th.json';
import tr from '../../../messages/ai/tr.json';
import ur from '../../../messages/ai/ur.json';
import vi from '../../../messages/ai/vi.json';
import zhHans from '../../../messages/ai/zh-Hans.json';
import zhHant from '../../../messages/ai/zh-Hant.json';
import type { Locale } from '@/i18n/locales';
import type { Bank } from './bank.schema';
import type { Selection } from './intents';
import { EN, renderWithBank, type RenderCtx, type Rendered } from './render';

// JSON shapes are checked by check-i18n (zod); the cast keeps tsc from re-checking 23 large literals.
export const BANKS = {
  en: EN, id, ms, es, 'pt-BR': ptBR, fr, de, it, nl, tr, ru, pl, ar, ur, hi, bn, th, vi, fil, 'zh-Hans': zhHans, 'zh-Hant': zhHant, ja, ko,
} as Record<Locale, Bank>;

export const bankFor = (locale: string): Bank => BANKS[locale as Locale] ?? EN;

/** Selection → one localized line from `locale`'s bank (English fallback). Pure and synchronous. */
export const renderSelection = (locale: string, sel: Selection, ctx: RenderCtx): Rendered => renderWithBank(bankFor(locale), sel, ctx);
