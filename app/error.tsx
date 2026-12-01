"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { NOTICE_PRIMARY, NOTICE_SECONDARY, NoticeCard } from "@/components/notice-card";
import { handleLogout } from "@/lib/iblai/auth-utils";

/** A page that crashes shows the SIS's own card, as the error pages do (D-54, AUTH-20). */
export default function CrashPage() {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  return (
    <NoticeCard title={tc("errorGeneric")} body={t("fallbackBody")}>
      <Link href="/" className={NOTICE_SECONDARY}>
        {t("goHome")}
      </Link>
      <button type="button" onClick={() => handleLogout()} className={NOTICE_PRIMARY}>
        {t("signInAgain")}
      </button>
    </NoticeCard>
  );
}
