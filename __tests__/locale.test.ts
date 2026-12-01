import { describe, expect, it, vi } from "vitest";

import en from "../messages/en.json";
import { SUPPORTED_LOCALES } from "../i18n/config";

vi.mock("next-intl/server", () => ({ getRequestConfig: (create: unknown) => create }));

describe("the request config", () => {
  it("pins English and its catalog whatever locale the request names", async () => {
    const { default: requestConfig } = await import("../i18n/request");
    expect(SUPPORTED_LOCALES).toEqual(["en"]);
    expect(await requestConfig({ requestLocale: Promise.resolve("fr") })).toEqual({
      locale: "en",
      messages: en,
    });
  });
});
