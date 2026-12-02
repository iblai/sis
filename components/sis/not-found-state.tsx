"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/sis/empty-state";
import { PageHeader } from "@/components/sis/page-header";
import { errorStatus } from "@/lib/sis/errors";

/** A read that says the record does not exist (the DM answers an unknown user with a 400). */
export const isNotFound = (error: unknown) => [400, 404].includes(Number(errorStatus(error)));

/** A record page whose link names nothing on this platform: its list's frame, none of its tools. */
export function NotFoundState({
  icon,
  title,
  list,
}: {
  icon: ReactNode;
  title: string;
  list: { href: string; label: string };
}) {
  const t = useTranslations("common");
  return (
    <>
      {/* The not-found title is the page's heading (ERR-05, A11Y-05). */}
      <PageHeader icon={icon} title={title} />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <EmptyState
          icon={<SearchX strokeWidth={1.75} />}
          description={t("notFoundBody")}
          action={
            // A link, not a button that navigates: it goes somewhere.
            <Link href={list.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t("backTo", { page: list.label })}
            </Link>
          }
        />
      </div>
    </>
  );
}
