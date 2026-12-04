"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { errorStatus, failureText } from "@/lib/sis/errors";

/** Toast a backend failure in its own words; no connection and a refusal say so plainly (D-53). */
export function useToastError() {
  const tc = useTranslations("common");
  /** `unseen`: a write whose effect the page doesn't show yet, which may have gone out (ERR-04). */
  return (err: unknown, { unseen = false }: { unseen?: boolean } = {}) => {
    // The sample school's write already opened the upgrade dialog: that is the answer (D-21).
    if (errorStatus(err) === "SAMPLE") return;
    toast.error(
      failureText(err, {
        network: unseen ? tc("errorNetworkUnseen") : tc("errorNetwork"),
        timeout: tc("errorTimeout"),
        forbidden: tc("errorForbidden"),
        generic: tc("errorGeneric"),
      }),
    );
  };
}
