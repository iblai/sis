"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Search, UserCog, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/sis/page-header";
import { InviteStaffDialog } from "@/components/sis/invite-staff-dialog";
import { PaginationBar } from "@/components/sis/pagination-bar";
import { EmptyState } from "@/components/sis/empty-state";
import { LoadError } from "@/components/sis/load-error";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { StatusPill } from "@/components/sis/status-pill";
import { LoadingScreen } from "@/components/loading-screen";
import { useBreadcrumbs } from "@/components/sis/breadcrumbs";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { OnceShown, PageGate } from "@/components/sis/page-gate";
import { useDebounced } from "@/hooks/use-debounced";
import { useSession } from "@/hooks/use-session";
import { isSampleOrg } from "@/lib/iblai/house-journeys";
import { useUpgradeInstead } from "@/components/house/upgrade-modal";
import { usePlatformUsersQuery } from "@/lib/sis/api";
import { displayName, formatDate, roleOf } from "@/lib/sis/format";
import { unseenRows } from "@/lib/sis/paging";

const PAGE_SIZE = 25;

export default function StaffPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <StaffView />
    </Suspense>
  );
}

/** Staff: the platform's members with the admin or the staff flag. Teachers are platform admins in this version. */
function StaffView() {
  const t = useTranslations("staff");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { tenantKey, href } = useSession();
  // The invite flag changes the address in place: a navigation would mount the page, and its gate, again.
  const setFlag = (search: string) =>
    window.history.replaceState(null, "", href(`/staff${search}`));
  const isLiveAdmin = useIsLiveAdmin();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(query.trim(), 300);
  useBreadcrumbs([{ label: tn("staff"), href: href("/staff") }]);
  const { data, currentData, isLoading, isFetching, error } = usePlatformUsersQuery({
    platformKey: tenantKey,
    query: q,
    page,
    page_size: PAGE_SIZE,
  });
  // The directory has no role filter yet: the page keeps the members with a flag.
  // The directory pages in no fixed order: a member an earlier page showed isn't shown again (List order).
  const [shownByList] = useState(() => new Map<string, Map<number, Set<unknown>>>());
  const listKey = `${tenantKey}\n${q}`;
  if (!shownByList.has(listKey)) shownByList.set(listKey, new Map());
  const shown = shownByList.get(listKey)!;
  const pageRows = currentData
    ? unseenRows(shown, page, currentData.results ?? [], (u) => u.user_id)
    : (data?.results ?? []);
  const rows = pageRows.filter((u) => roleOf(u) !== "student");
  // On the sample school an invitation is the upgrade, never the SDK's dialog for the real platform (D-21).
  const sample = isSampleOrg(tenantKey);
  const inviteAsked = isLiveAdmin && searchParams.get("invite") === "1";
  const inviteOpen = inviteAsked && !sample;
  useUpgradeInstead(inviteAsked && sample, () => setFlag(""));
  // On a single page the rows kept are the whole list; across pages the server counts every member.
  const onePage = !!data && !data.next_page && !data.previous_page;
  const count = onePage ? rows.length : (data?.count ?? 0);

  return (
    <PageGate loading={isLoading}>
      <PageHeader
        where="staff"
        icon={<UserCog />}
        title={tn("staff")}
        description={t("description")}
        actions={
          isLiveAdmin ? (
            <Button size="sm" className="ibl-button-primary" onClick={() => setFlag("?invite=1")}>
              <UserPlus data-icon="inline-start" /> {t("invite")}
            </Button>
          ) : null
        }
        toolbar={
          <div className="relative w-full max-w-xs">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t("searchPlaceholder")}
              className="h-8 pl-8 text-sm"
              aria-label={tc("search")}
            />
          </div>
        }
      />
      <div className="flex-1 overflow-auto">
        {error ? (
          <LoadError error={error} className="m-4 md:m-6" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<UserCog strokeWidth={1.75} />}
            // "Yet" only when every member fit on one page (D-104).
            title={q ? t("empty.noMatch") : onePage ? t("empty.title") : t("empty.onPage")}
            description={q || !onePage ? undefined : t("empty.body")}
            className="m-4 md:m-6"
          />
        ) : (
          <Table bleed className={isFetching ? "opacity-70" : undefined}>
            <TableHeader>
              <TableRow>
                <TableHead>{tc("name")}</TableHead>
                <TableHead className="hidden md:table-cell">{tc("email")}</TableHead>
                <TableHead>{t("columns.role")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("columns.joined")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u) => (
                <TableRow key={u.user_id}>
                  <TableCell>
                    <Link
                      href={href(`/staff/${encodeURIComponent(u.username)}`)}
                      className="flex max-w-xs items-center gap-2 font-medium text-gray-900 hover:underline sm:max-w-md"
                    >
                      <EntityAvatar name={displayName(u)} seed={u.username} size="sm" />
                      <span className="truncate">{displayName(u)}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden md:table-cell">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <StatusPill
                      label={u.is_admin ? t("roles.admin") : t("roles.teacher")}
                      tone={u.is_admin ? "ok" : "muted"}
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden md:table-cell">
                    {formatDate(u.added_on, locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <PaginationBar
        failed={!!error}
        data={{
          count,
          next_page: data?.next_page ?? null,
          previous_page: data?.previous_page ?? null,
          results: rows,
        }}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        label={t("countLabel")}
      />
      <OnceShown>
        <InviteStaffDialog open={inviteOpen} onClose={() => setFlag("")} tenant={tenantKey} />
      </OnceShown>
    </PageGate>
  );
}
