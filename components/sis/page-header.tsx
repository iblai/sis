"use client";

import { useEffect, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { WhereTip, type WhereKey } from "@/components/sis/where-tip";
import { cn } from "@/lib/utils";

/** The title the tab holds, put back whenever a navigation sets the layout's again (A11Y-05). */
let held: string | null = null;
let watch: MutationObserver | null = null;
const putBack = () => {
  if (held && document.title !== held) document.title = held;
};

/** The browser tab reads "{page} · ibl.ai/sis", {page} being the heading as shown (A11Y-05, D-89). */
export function usePageTitle(page: string | null) {
  const t = useTranslations("common");
  const title = page ? t("pageTitle", { page }) : null;
  useEffect(() => {
    if (!title) return;
    held = title;
    putBack();
    watch ??= new MutationObserver(putBack);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      if (held === title) held = null;
    };
  }, [title]);
}

/**
 * The page header every page shares: an icon + title on the left, the
 * actions (New, view toggles, filters) on the right; an optional second row
 * for the toolbar. Sits under the top bar, above the content.
 */
/** The tab follows the first h1 or h2 inside `root`, for steps another library renders (onboarding). */
export function useHeadingTitle(root: HTMLElement | null) {
  const t = useTranslations("common");
  useEffect(() => {
    if (!root) return;
    const sync = () => {
      const page = root.querySelector("h1, h2")?.textContent?.trim();
      if (page) document.title = t("pageTitle", { page });
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [root, t]);
}

export function PageHeader({
  icon,
  title,
  count,
  description,
  actions,
  toolbar,
  where,
  tabTitle,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  count?: number | null;
  description?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  /** Where this page's data is added, as a question-mark tooltip. */
  where?: WhereKey;
  /** The browser tab's {page} when it isn't the heading, such as the section while a name loads. */
  tabTitle?: string;
  className?: string;
}) {
  usePageTitle(tabTitle ?? (typeof title === "string" ? title : null));
  return (
    <div
      className={cn("shrink-0 border-b border-[var(--border-color,#e5e7eb)] bg-white", className)}
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#eef6fc] text-[#0058cc] [&_svg]:size-4">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            {/* The where-tip sits beside the heading, so the heading's name is the page's alone. */}
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="flex min-w-0 items-center gap-2 text-base font-semibold text-gray-900 outline-none">
                <span className="truncate">{title}</span>
                {typeof count === "number" ? (
                  <span className="rounded-full bg-gray-100 px-2 py-px text-xs font-medium text-gray-600">
                    {count}
                  </span>
                ) : null}
              </h1>
              {where ? <WhereTip k={where} side="bottom" /> : null}
            </div>
            {description ? (
              <p className="text-muted-foreground truncate text-xs">{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {toolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-2 md:px-6">
          {toolbar}
        </div>
      ) : null}
    </div>
  );
}
