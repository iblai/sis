"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { failureText } from "@/lib/sis/errors";

/** Toast a backend failure in its own words; no connection and a refusal say so plainly (D-53). */
export function useToastError() {
  const tc = useTranslations("common");
  return (err: unknown) => {
    toast.error(
      failureText(err, {
        network: tc("errorNetwork"),
        timeout: tc("errorTimeout"),
        forbidden: tc("errorForbidden"),
        generic: tc("errorGeneric"),
      }),
    );
  };
}
