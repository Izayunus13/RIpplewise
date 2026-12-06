// Locale registry: the one list every part of the app (routing, fonts, onboarding picker, functions) reads.
export const locales = [
  'en', 'id', 'ms', 'es', 'pt-BR', 'fr', 'de', 'it', 'nl', 'tr', 'ru', 'pl',
  'ar', 'ur', 'hi', 'bn', 'th', 'vi', 'fil', 'zh-Hans', 'zh-Hant', 'ja', 'ko',
] as const;

export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

export type FontKey = 'latin' | 'arabic' | 'devanagari' | 'bengali' | 'thai' | 'sc' | 'tc' | 'jp' | 'kr';

export interface LocaleMeta {
  name: string; // native name, shown in the language picker
  english: string; // for search
  dir: 'ltr' | 'rtl';
  font: FontKey;
  currency: string; // default when the browser region gives no better hint
}

export const localeMeta: Record<Locale, LocaleMeta> = {
  en: { name: 'English', english: 'English', dir: 'ltr', font: 'latin', currency: 'USD' },
  id: { name: 'Bahasa Indonesia', english: 'Indonesian', dir: 'ltr', font: 'latin', currency: 'IDR' },
  ms: { name: 'Bahasa Melayu', english: 'Malay', dir: 'ltr', font: 'latin', currency: 'MYR' },
  es: { name: 'Español', english: 'Spanish', dir: 'ltr', font: 'latin', currency: 'EUR' },
  'pt-BR': { name: 'Português (Brasil)', english: 'Portuguese (Brazil)', dir: 'ltr', font: 'latin', currency: 'BRL' },
  fr: { name: 'Français', english: 'French', dir: 'ltr', font: 'latin', currency: 'EUR' },
  de: { name: 'Deutsch', english: 'German', dir: 'ltr', font: 'latin', currency: 'EUR' },
  it: { name: 'Italiano', english: 'Italian', dir: 'ltr', font: 'latin', currency: 'EUR' },
  nl: { name: 'Nederlands', english: 'Dutch', dir: 'ltr', font: 'latin', currency: 'EUR' },
  tr: { name: 'Türkçe', english: 'Turkish', dir: 'ltr', font: 'latin', currency: 'TRY' },
  ru: { name: 'Русский', english: 'Russian', dir: 'ltr', font: 'latin', currency: 'RUB' },
  pl: { name: 'Polski', english: 'Polish', dir: 'ltr', font: 'latin', currency: 'PLN' },
  ar: { name: 'العربية', english: 'Arabic', dir: 'rtl', font: 'arabic', currency: 'SAR' },
  ur: { name: 'اردو', english: 'Urdu', dir: 'rtl', font: 'arabic', currency: 'PKR' },
  hi: { name: 'हिन्दी', english: 'Hindi', dir: 'ltr', font: 'devanagari', currency: 'INR' },
  bn: { name: 'বাংলা', english: 'Bengali', dir: 'ltr', font: 'bengali', currency: 'BDT' },
  th: { name: 'ไทย', english: 'Thai', dir: 'ltr', font: 'thai', currency: 'THB' },
  vi: { name: 'Tiếng Việt', english: 'Vietnamese', dir: 'ltr', font: 'latin', currency: 'VND' },
  fil: { name: 'Filipino', english: 'Filipino', dir: 'ltr', font: 'latin', currency: 'PHP' },
  'zh-Hans': { name: '中文（简体）', english: 'Chinese (Simplified)', dir: 'ltr', font: 'sc', currency: 'CNY' },
  'zh-Hant': { name: '中文（繁體）', english: 'Chinese (Traditional)', dir: 'ltr', font: 'tc', currency: 'TWD' },
  ja: { name: '日本語', english: 'Japanese', dir: 'ltr', font: 'jp', currency: 'JPY' },
  ko: { name: '한국어', english: 'Korean', dir: 'ltr', font: 'kr', currency: 'KRW' },
};
