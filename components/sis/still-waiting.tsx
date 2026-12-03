"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

/** How long a write waits before it says so (ERR-08). */
export const STILL_WAITING_MS = 30_000;

/** True once `busy` has lasted 30 seconds; the write itself is never cut short (D-126). */
export function useStillWaiting(busy: boolean): boolean {
  const [late, setLate] = useState(false);
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy) setLate(false);
  }
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setLate(true), STILL_WAITING_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return busy && late;
}

/** The quiet line beside a write control the platform hasn't answered for 30 seconds (ERR-08, D-126). */
export function StillWaiting({ busy }: { busy: boolean }) {
  const t = useTranslations("common");
  return useStillWaiting(busy) ? (
    <output className="text-muted-foreground mr-auto self-center text-xs">
      {t("stillWaiting")}
    </output>
  ) : null;
}
