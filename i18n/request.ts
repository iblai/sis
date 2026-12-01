import { getRequestConfig } from "next-intl/server";
import messages from "../messages/en.json";
import { DEFAULT_LOCALE } from "./config";

/** next-intl request config (no i18n routing): English whatever the cookies or profile say (constitution V). */
export default getRequestConfig(async () => ({ locale: DEFAULT_LOCALE, messages }));
