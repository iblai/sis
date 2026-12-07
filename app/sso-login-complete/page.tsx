"use client";

import { Suspense, useEffect, useLayoutEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SsoLogin } from "@iblai/iblai-js/web-containers/next";
import { LoadingScreen } from "@/components/loading-screen";
import { signInReturned } from "@/lib/iblai/sign-in";
import { parseSsoData, resolveSsoRedirectPath } from "@/lib/iblai/sso-redirect";

/**
 * SSO landing. The Auth SPA redirects here with the session in `?data=`; the
 * SDK's SsoLogin stores it and navigates to the saved return path. This route
 * lives OUTSIDE the providers so AuthProvider cannot bounce it back to login.
 */
function SsoLoginComplete() {
  const t = useTranslations("auth");
  const valid = parseSsoData(useSearchParams().get("data")) !== null;

  // Before SsoLogin stores the session and moves on: only a return with a session can loop (AUTH-16).
  useLayoutEffect(() => {
    if (valid) signInReturned();
  }, [valid]);

  useEffect(() => {
    // SsoLogin renders nothing without a payload and throws on a malformed one.
    if (!valid) window.location.replace("/error/400");
  }, [valid]);

  // SsoLogin draws nothing: the loading indicator alone, named for assistive technology (D-81).
  if (!valid) return <LoadingScreen message={t("completingSignIn")} />;
  return (
    <>
      <LoadingScreen message={t("completingSignIn")} />
      <SsoLogin
        localStorageKeys={{
          CURRENT_TENANT: "current_tenant",
          USER_DATA: "userData",
          TENANTS: "tenants",
          AXD_TOKEN: "axd_token",
          AXD_TOKEN_EXPIRES: "axd_token_expires",
          DM_TOKEN: "dm_token",
          DM_TOKEN_EXPIRES: "dm_token_expires",
          EDX_TOKEN_KEY: "edx_jwt_token",
        }}
        redirectPathKey="redirect-to"
        defaultRedirectPath="/"
        resolveRedirectPath={(_resolved, parsedData) =>
          resolveSsoRedirectPath(
            localStorage.getItem("redirect-to"),
            new URLSearchParams(window.location.search).get("redirect-path"),
            parsedData as Record<string, string>,
          )
        }
      />
    </>
  );
}

export default function SsoLoginCompletePage() {
  const t = useTranslations("auth");
  return (
    <Suspense fallback={<LoadingScreen message={t("completingSignIn")} />}>
      <SsoLoginComplete />
    </Suspense>
  );
}
