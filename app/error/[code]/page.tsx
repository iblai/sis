"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { openTenantSwitcher } from "@iblai/iblai-js/web-utils";
import { NOTICE_PRIMARY, NOTICE_SECONDARY, NoticeCard } from "@/components/notice-card";
import { usePageTitle } from "@/components/sis/page-header";
import config from "@/lib/iblai/config";
import { handleLogout } from "@/lib/iblai/auth-utils";

const MESSAGES: Record<string, "badRequest" | "notSignedIn" | "forbidden" | "notFound"> = {
  "400": "badRequest",
  // A second "not signed in" straight after the sign-in trip (AUTH-16).
  "401": "notSignedIn",
  "403": "forbidden",
  "404": "notFound",
};

export default function ErrorPage() {
  return (
    <Suspense>
      <ErrorNotice />
    </Suspense>
  );
}

/** Any code, signed out too (D-55); `?tenant=` names the platform that refused the sign-in (D-52). */
function ErrorNotice() {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  const { code } = useParams<{ code: string }>();
  const tenant = useSearchParams().get("tenant") ?? "";
  const key = Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : undefined;
  const message = key
    ? {
        title: t(`${key}.title`),
        body:
          key === "forbidden" && tenant
            ? t("forbidden.bodyNamed", { platform: tenant })
            : t(`${key}.body`),
      }
    : { title: tc("errorGeneric"), body: t("fallbackBody") };
  const eyebrow = t("code", { code: /^\d{3}$/.test(code) ? code : "—" });
  usePageTitle(eyebrow);
  return (
    <NoticeCard eyebrow={eyebrow} title={message.title} body={message.body}>
      {key === "forbidden" ? (
        <button
          type="button"
          onClick={() => openTenantSwitcher({ authUrl: config.authUrl() })}
          className={NOTICE_SECONDARY}
        >
          {t("organizations")}
        </button>
      ) : null}
      <Link href="/" className={NOTICE_SECONDARY}>
        {t("goHome")}
      </Link>
      <button type="button" onClick={() => handleLogout()} className={NOTICE_PRIMARY}>
        {t("signInAgain")}
      </button>
    </NoticeCard>
  );
}
