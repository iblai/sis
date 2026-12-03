"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/sis/empty-state";
import { failureText } from "@/lib/sis/errors";

/** A list or panel that failed to load, with the reason and Try Again — never an empty state (FR-021). */
export function LoadError({
  error,
  retry,
  title,
  forbidden,
  className,
}: {
  error: unknown;
  /** Reads again; without it, Try Again reloads the page. */
  retry?: () => void;
  /** Names what couldn't be read; "Couldn’t load this" without it. */
  title?: string;
  /** Why the platform refused the read; the permission message without it. */
  forbidden?: string;
  className?: string;
}) {
  const tc = useTranslations("common");
  return (
    <EmptyState
      icon={<AlertTriangle strokeWidth={1.75} />}
      title={title ?? tc("errorLoadTitle")}
      description={failureText(error, {
        network: tc("errorNetwork"),
        timeout: tc("errorTimeout"),
        forbidden: forbidden ?? tc("errorForbidden"),
        generic: tc("errorGeneric"),
      })}
      action={
        <Button variant="outline" size="sm" onClick={retry ?? (() => window.location.reload())}>
          {tc("tryAgain")}
        </Button>
      }
      className={className}
    />
  );
}
