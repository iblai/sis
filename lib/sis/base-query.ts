import { fetchBaseQuery, type BaseQueryFn, type FetchArgs } from "@reduxjs/toolkit/query/react";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { isSampleOrg } from "@/lib/iblai/house-journeys";
import { readCurrentTenantKey, tenantKeyFromPath, tenantMismatch } from "@/lib/iblai/tenant";
import { detailFromBody, throttleWaitMs, type SisApiError } from "./errors";
import { sampleResponse } from "./sample/respond";

/**
 * The base query the three slices share. `credentials: "omit"` always — the
 * gateway answers `Access-Control-Allow-Origin: *`, which refuses cookies —
 * and `Authorization: Token <dm_token>` from localStorage under `tokenKey`: the
 * DM itself, and the LMS and Studio through the DM's edX proxy.
 * A stale tab whose URL names another platform than the session is sent
 * home before anything is sent; a 401 signs the user in again; a 429 is
 * retried twice after the wait the backend names. On the community platform
 * nothing is sent: reads answer from the sample school and a write opens the
 * upgrade dialog (/iblai-vibe-house-journeys).
 */
export function makeBaseQuery(
  baseUrl: string,
  tokenKey: string,
): BaseQueryFn<string | FetchArgs, unknown, SisApiError> {
  const raw = fetchBaseQuery({
    baseUrl,
    credentials: "omit",
    prepareHeaders: (headers) => {
      const token = typeof window !== "undefined" ? window.localStorage.getItem(tokenKey) : null;
      if (token) headers.set("Authorization", `Token ${token}`);
      return headers;
    },
  });
  return async (args, api, extra) => {
    if (typeof window !== "undefined") {
      const pathname = window.location.pathname;
      if (tenantMismatch(pathname, readCurrentTenantKey())) {
        window.location.href = "/";
        // No detail: the caller's translated fallback shows while the navigation lands.
        return { error: { status: "CUSTOM_ERROR", detail: "" } };
      }
      if (isSampleOrg(tenantKeyFromPath(pathname) ?? readCurrentTenantKey())) {
        const request = typeof args === "string" ? { url: args } : args;
        const data = sampleResponse(request.method ?? "GET", request.url, request.body);
        if (data !== undefined) return { data };
        api.dispatch(setOpenPricingModal(true));
        return { error: { status: "SAMPLE", detail: "" } };
      }
    }
    let result = await raw(args, api, extra);
    // A throttled call is retried twice: the wait the backend names, then twice that.
    for (let attempt = 1; attempt <= 2 && result.error?.status === 429; attempt++) {
      const wait = throttleWaitMs(
        result.meta?.response?.headers.get("Retry-After"),
        detailFromBody(result.error.data),
      );
      await new Promise((resolve) => setTimeout(resolve, wait * attempt));
      result = await raw(args, api, extra);
    }
    if (result.error) {
      const { data } = result.error;
      // An error page that is not JSON (the edX proxy's HTML 404) keeps its HTTP status.
      const status =
        result.error.status === "PARSING_ERROR" && result.error.originalStatus >= 400
          ? result.error.originalStatus
          : result.error.status;
      if (status === 401 && typeof window !== "undefined") {
        void redirectToAuthSpa(undefined, undefined, true);
      }
      return { error: { status, detail: detailFromBody(data), data } };
    }
    return { data: result.data };
  };
}
