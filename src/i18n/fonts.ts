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

const opts = { variable: '--font-script', display: 'swap', preload: false } as const;
const arabic = Noto_Sans_Arabic(opts);
const devanagari = Noto_Sans_Devanagari(opts);
const bengali = Noto_Sans_Bengali(opts);
const thai = Noto_Sans_Thai(opts);
const sc = Noto_Sans_SC(opts);
const tc = Noto_Sans_TC(opts);
const jp = Noto_Sans_JP(opts);
const kr = Noto_Sans_KR(opts);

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
