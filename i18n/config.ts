/** UI locales for ibl.ai/sis: English only for now; Spanish, French and Chinese return in a later feature. */
export const SUPPORTED_LOCALES = ["en"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
