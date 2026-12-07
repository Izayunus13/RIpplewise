import {
  Manrope,
  Noto_Sans_Arabic,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_JP,
  Noto_Sans_KR,
  Noto_Sans_SC,
  Noto_Sans_TC,
  Noto_Sans_Thai,
} from 'next/font/google';
import type { FontKey } from './locales';

// Manrope covers latin, latin-ext, cyrillic, vietnamese. Script fonts are preload:false and only applied
// (hence only downloaded) for their own locale.
export const manrope = Manrope({ subsets: ['latin', 'latin-ext', 'cyrillic', 'vietnamese'], variable: '--font-manrope', display: 'swap' });

// next/font needs literal options in every call (no shared object).
const arabic = Noto_Sans_Arabic({ variable: '--font-script', display: 'swap', preload: false });
const devanagari = Noto_Sans_Devanagari({ variable: '--font-script', display: 'swap', preload: false });
const bengali = Noto_Sans_Bengali({ variable: '--font-script', display: 'swap', preload: false });
const thai = Noto_Sans_Thai({ variable: '--font-script', display: 'swap', preload: false });
const sc = Noto_Sans_SC({ variable: '--font-script', display: 'swap', preload: false });
const tc = Noto_Sans_TC({ variable: '--font-script', display: 'swap', preload: false });
const jp = Noto_Sans_JP({ variable: '--font-script', display: 'swap', preload: false });
const kr = Noto_Sans_KR({ variable: '--font-script', display: 'swap', preload: false });

export const scriptFont: Record<FontKey, string> = {
  latin: '',
  arabic: arabic.variable,
  devanagari: devanagari.variable,
  bengali: bengali.variable,
  thai: thai.variable,
  sc: sc.variable,
  tc: tc.variable,
  jp: jp.variable,
  kr: kr.variable,
};
