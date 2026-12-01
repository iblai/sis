"use client";

import { WebContainersI18nProvider } from "@iblai/iblai-js/web-containers/next";
import { DEFAULT_LOCALE } from "@/i18n/config";

/** Renders the shared @iblai/iblai-js/web-containers components in the SIS's one locale, English. */
export function WebContainersLocaleProvider({ children }: { children: React.ReactNode }) {
  return <WebContainersI18nProvider locale={DEFAULT_LOCALE}>{children}</WebContainersI18nProvider>;
}
