"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Download, Mail, Plus, Search, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/sis/empty-state";
import { LoadError } from "@/components/sis/load-error";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { UserPicker } from "@/components/sis/user-picker";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { ImportDialog } from "@/components/sis/students/import-dialog";
import { WhereTip } from "@/components/sis/where-tip";
import { useGateLoading } from "@/components/sis/page-gate";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import { useCreateCourseInvitationMutation } from "@/lib/sis/api";
import { useRosterQuery } from "@/lib/sis/lms-api";
import { toCsv } from "@/lib/sis/csv";
import { downloadFile } from "@/lib/sis/download";
import { enrollmentModeKey, formatRelative } from "@/lib/sis/format";
import { StillWaiting } from "@/components/sis/still-waiting";
import type { PlatformUser } from "@/lib/sis/types";

/** The section's roster from the instructor API; enroll by invitation, import a CSV, export, email. */
export function RosterTab({ courseId }: { courseId: string }) {
  const t = useTranslations("roster");
  const tc = useTranslations("common");
  const tm = useTranslations("codes");
  const locale = useLocale();
  const { tenantKey, href } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const roster = useRosterQuery(courseId);
  useGateLoading(roster.isLoading);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<PlatformUser | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [invite, inviteState] = useCreateCourseInvitationMutation();
  const needle = query.trim().toLowerCase();
  const rows = (roster.data?.students ?? []).filter(
    (s) =>
      !needle ||
      s.username.toLowerCase().includes(needle) ||
      s.name.toLowerCase().includes(needle) ||
      s.email.toLowerCase().includes(needle),
  );

  const enroll = async () => {
    if (!picked) return;
    try {
      await invite({
        platformKey: tenantKey,
        body: { course_id: courseId, username: picked.username },
      }).unwrap();
      toast.success(t("invited", { name: picked.username }));
      setPicked(null);
      // The roster is another slice's read: ask it again, so the learner shows at once (D-37).
      void roster.refetch();
    } catch (err) {
      toastError(err);
    }
  };

  const exportCsv = () => {
    const all = roster.data?.students ?? [];
    downloadFile(
      `roster-${courseId.replace(/[^\w.-]+/g, "_")}.csv`,
      toCsv(
        ["username", "name", "email", "mode", "last_login"],
        all.map((s) => [s.username, s.name, s.email, s.enrollment_mode ?? "", s.last_login ?? ""]),
      ),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-8 pl-8 text-sm"
            aria-label={tc("search")}
          />
        </div>
        <WhereTip k="roster" />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={!roster.data?.students?.length}
          >
            <Download data-icon="inline-start" /> {t("export")}
          </Button>
          {isLiveAdmin ? (
            <>
              {/* A link, not a button rendering one, so it reads as a link (D-02). */}
              <Link
                href={href(`/messages?course=${encodeURIComponent(courseId)}`)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Mail data-icon="inline-start" /> {t("email")}
              </Link>
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                <Upload data-icon="inline-start" /> {t("import")}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {isLiveAdmin ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-3">
          <div className="min-w-64 flex-1">
            <UserPicker value={picked} onChange={setPicked} placeholder={t("pickUser")} size="sm" />
          </div>
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={!picked || inviteState.isLoading}
            onClick={() => void enroll()}
          >
            {inviteState.isLoading ? (
              <Spinner size="sm" className="size-4 text-current" />
            ) : (
              <Plus data-icon="inline-start" />
            )}
            {t("enroll")}
          </Button>
          <StillWaiting busy={inviteState.isLoading} />
          <p className="text-muted-foreground w-full text-xs">{t("enrollHint")}</p>
        </div>
      ) : null}
      {roster.data ? (
        <p className="text-muted-foreground text-xs">
          {t("count", { count: roster.data.students_count ?? 0 })}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
        {roster.error ? (
          <LoadError error={roster.error} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Users strokeWidth={1.75} />}
            title={needle ? t("noMatch") : t("none")}
            className="border-0"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tc("name")}</TableHead>
                <TableHead className="hidden md:table-cell">{tc("email")}</TableHead>
                <TableHead>{t("columns.mode")}</TableHead>
                <TableHead>{t("columns.lastLogin")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <Link
                      href={href(`/students/${encodeURIComponent(s.username)}`)}
                      className="flex max-w-xs items-center gap-2 font-medium text-gray-900 hover:underline sm:max-w-md"
                    >
                      <EntityAvatar name={s.name || s.username} seed={s.username} size="sm" />
                      <span className="truncate">{s.name || s.username}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden md:table-cell">
                    {s.email}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {tm(`mode.${enrollmentModeKey(s.enrollment_mode)}`)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatRelative(s.last_login, locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} courseId={courseId} />
    </div>
  );
}
