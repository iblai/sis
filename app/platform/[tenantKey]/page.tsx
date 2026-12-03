"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Activity, BookOpen, GraduationCap, Home, Trophy, UserPlus, Users } from "lucide-react";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/sis/page-header";
import { SimpleSelect } from "@/components/sis/simple-select";
import { StatCard } from "@/components/sis/stat-card";
import { Panel } from "@/components/sis/dashboard/panel";
import { LoadError } from "@/components/sis/load-error";
import { OnboardingCard } from "@/components/sis/dashboard/onboarding-card";
import { OverTimeChart } from "@/components/sis/dashboard/over-time-chart";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { MyCredentials } from "@/components/sis/students/my-credentials";
import { MySections } from "@/components/sis/students/my-sections";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { PageGate, useGateLoading } from "@/components/sis/page-gate";
import { useSession } from "@/hooks/use-session";
import { useSections } from "@/hooks/use-sections";
import { useSisMetadata } from "@/hooks/use-sis-metadata";
import {
  useActiveUsersQuery,
  useAverageGradeQuery,
  useEnrollmentsOverTimeQuery,
  useLearnersOverviewQuery,
  useMostActiveCoursesQuery,
  usePlatformUsersQuery,
  useUsersCountQuery,
} from "@/lib/sis/api";
import { lastDays } from "@/lib/sis/dates";
import { formatDuration, formatPercent } from "@/lib/sis/format";
import { cn } from "@/lib/utils";

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

export default function HomePage() {
  const t = useTranslations("dashboard");
  const tn = useTranslations("nav");
  const { displayName } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  return (
    <PageGate>
      <PageHeader
        where="home"
        icon={<Home />}
        title={tn("home")}
        description={
          // A member's welcome names their own things, never "your school" (D-12).
          isLiveAdmin
            ? displayName
              ? t("welcomeNamed", { name: displayName })
              : t("welcome")
            : displayName
              ? t("welcomeMemberNamed", { name: displayName })
              : t("welcomeMember")
        }
      />
      {isLiveAdmin ? <AdminDashboard /> : <StudentHome />}
    </PageGate>
  );
}

/** Registered and active learners, enrollments, completions, average grade, the most active courses. */
function AdminDashboard() {
  const t = useTranslations("dashboard");
  const ts = useTranslations("students");
  const tsetup = useTranslations("setup");
  const locale = useLocale();
  const { tenantKey, href } = useSession();
  const [period, setPeriod] = useState<Period>(30);
  const range = lastDays(period);
  const metadata = useSisMetadata();
  const sections = useSections();
  const directory = usePlatformUsersQuery({ platformKey: tenantKey, page_size: 1 });
  const registered = usePlace(useUsersCountQuery({ platformKey: tenantKey, ...range }));
  const active = usePlace(useActiveUsersQuery({ platformKey: tenantKey, ...range }));
  const enrollments = usePlace(useEnrollmentsOverTimeQuery({ platformKey: tenantKey, ...range }));
  const grade = usePlace(useAverageGradeQuery({ platformKey: tenantKey }));
  const mostActive = usePlace(
    useMostActiveCoursesQuery({ platformKey: tenantKey, ...range, length: 6 }),
  );
  const learners = usePlace(useLearnersOverviewQuery({ platformKey: tenantKey, length: 8 }));
  // The page waits for its own data only; each analytics place loads in its own place (D-84).
  useGateLoading(metadata.isLoading || sections.isLoading || directory.isLoading);

  // A new period refetches its reads; until they answer, the numbers already shown stay, dimmed.
  const periodPending = registered.dim || active.dim || enrollments.dim || mostActive.dim;
  const memberCount = directory.data?.count ?? null;
  const mostActiveRows = (mostActive.value?.data ?? []) as Record<string, unknown>[];
  const learnerRows = (learners.value?.data ?? []) as Record<string, unknown>[];
  // A percent from 0 to 100; the platform answers 0 for nothing graded too (D-103).
  const avg = num(grade.value?.data) ?? num(rec(grade.value?.data).average);
  const joinedLoading = active.loading || registered.loading;

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-7xl space-y-4 p-4 md:p-6">
        {/* Unreadable school data fails on its own and offers no setup (D-10). */}
        {metadata.error ? (
          <LoadError
            title={t("schoolDataFailed")}
            error={metadata.error}
            retry={() => void metadata.refetch()}
          />
        ) : metadata.invalid ? (
          // Newer school data reads as on Setup, never as a school to set up (D-68, SET-06).
          <LoadError
            error={{ status: 0, detail: tsetup("invalidVersion") }}
            retry={() => void metadata.refetch()}
          />
        ) : metadata.meta ? null : (
          <OnboardingCard />
        )}
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-900">{t("overview")}</h2>
            <div className="flex items-center gap-2">
              {periodPending ? (
                <Spinner size="sm" className="text-muted-foreground size-4" />
              ) : null}
              <SimpleSelect
                value={String(period)}
                onChange={(v) => setPeriod(Number(v) as Period)}
                options={PERIODS.map((p) => ({
                  value: String(p),
                  label: t("period", { days: p }),
                }))}
                size="sm"
                className="w-36"
                aria-label={t("periodLabel")}
              />
              <Button
                variant="outline"
                size="sm"
                render={<Link href={href("/students?invite=1")} />}
              >
                <UserPlus data-icon="inline-start" /> {ts("invite")}
              </Button>
            </div>
          </div>
          <div aria-busy={periodPending} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label={t("stats.members.label")}
                value={memberCount ?? "—"}
                info={t("stats.members.info")}
                icon={<Users />}
                tone="brand"
                failed={!!directory.error}
              />
              <StatCard
                label={t("stats.courses.label")}
                value={sections.rows.length}
                hint={t("stats.courses.hint", { count: metadata.meta?.terms.length ?? 0 })}
                info={t("stats.courses.info")}
                icon={<BookOpen />}
                failed={!!sections.error}
              />
              <StatCard
                label={t("stats.active.label")}
                value={joinedLoading ? <PlaceSpinner /> : (num(active.value?.total) ?? "—")}
                hint={
                  joinedLoading ? (
                    " "
                  ) : registered.error ? (
                    // Never "0 joined" for a count that couldn't be read (D-09).
                    <span className="text-destructive">{t("stats.active.registeredFailed")}</span>
                  ) : (
                    t("stats.active.hint", { count: num(registered.value?.data?.count) ?? 0 })
                  )
                }
                info={t("stats.active.info")}
                icon={<Activity />}
                tone="success"
                failed={!!active.error}
                className={faded(active.dim || registered.dim)}
              />
              <StatCard
                label={t("stats.grade.label")}
                value={
                  grade.loading ? <PlaceSpinner /> : avg ? formatPercent(avg / 100, locale, 1) : "—"
                }
                hint={t("stats.grade.hint")}
                info={t("stats.grade.info")}
                icon={<GraduationCap />}
                failed={!!grade.error}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title={t("panels.active.title")}
                info={t("panels.active.info")}
                description={t("panels.cached")}
                className={faded(active.dim)}
              >
                {active.error ? (
                  <LoadError error={active.error} />
                ) : active.loading ? (
                  <PlaceSpinner className="h-56" />
                ) : (
                  <OverTimeChart series={active.value} label={t("panels.active.series")} />
                )}
              </Panel>
              <Panel
                title={t("panels.enrollments.title")}
                info={t("panels.enrollments.info")}
                description={t("panels.cached")}
                className={faded(enrollments.dim)}
              >
                {enrollments.error ? (
                  <LoadError error={enrollments.error} />
                ) : enrollments.loading ? (
                  <PlaceSpinner className="h-56" />
                ) : (
                  <OverTimeChart
                    series={enrollments.value}
                    label={t("panels.enrollments.series")}
                    color="#00b0ef"
                  />
                )}
              </Panel>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <Panel
                title={t("panels.mostActive.title")}
                info={t("panels.mostActive.info")}
                href={href("/courses")}
                bodyClassName="p-0 flex flex-col min-h-[calc(6*2.5rem_+_5px)]"
                className={faded(mostActive.dim)}
              >
                {mostActive.error ? (
                  <LoadError error={mostActive.error} className="m-4" />
                ) : mostActive.loading ? (
                  <PlaceSpinner className="flex-1" />
                ) : mostActiveRows.length === 0 ? (
                  <p className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm">
                    {t("panels.empty")}
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {mostActiveRows.map((row, i) => {
                      const id = String(row.course_id ?? row.id ?? i);
                      const name = String(row.course_name ?? row.name ?? id);
                      const seconds = num(row.time_spent) ?? num(row.total_time) ?? num(row.value);
                      return (
                        <li key={id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                          <Trophy className="size-4 shrink-0 text-gray-400" />
                          <Link
                            href={href(`/courses/${encodeURIComponent(id)}`)}
                            className="min-w-0 flex-1 truncate hover:underline"
                          >
                            {name}
                          </Link>
                          <span className="text-muted-foreground text-xs">
                            {formatDuration(seconds)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
              <Panel
                title={t("panels.learners.title")}
                info={t("panels.learners.info")}
                href={href("/students")}
                bodyClassName="p-0 flex flex-col min-h-[calc(8*2.5rem_+_7px)]"
              >
                {learners.error ? (
                  <LoadError error={learners.error} className="m-4" />
                ) : learners.loading ? (
                  <PlaceSpinner className="flex-1" />
                ) : learnerRows.length === 0 ? (
                  <p className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm">
                    {t("panels.noLearners")}
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {learnerRows.map((row, i) => {
                      const u = String(row.username ?? row.user ?? i);
                      const name = String(row.full_name ?? row.name ?? u);
                      return (
                        <li key={u} className="flex items-center gap-3 px-4 py-2 text-sm">
                          <EntityAvatar name={name} seed={u} size="sm" />
                          <Link
                            href={href(`/students/${encodeURIComponent(u)}`)}
                            className="min-w-0 flex-1 truncate hover:underline"
                          >
                            {name}
                          </Link>
                          <span className="text-muted-foreground hidden max-w-[50%] truncate text-xs sm:inline">
                            {String(row.email ?? "")}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
        </>
      </div>
    </div>
  );
}

/** One analytics read on home: this period's answer, else the last one shown while a new period loads (HOME-06). */
function usePlace<Q extends { currentData?: unknown; isFetching: boolean; error?: unknown }>(q: Q) {
  type T = NonNullable<Q["currentData"]>;
  const current = q.currentData as T | undefined;
  const [shown, setShown] = useState<T | undefined>(undefined);
  if (current !== undefined && current !== shown) setShown(current);
  const value = q.error ? undefined : (current ?? shown);
  return {
    value,
    error: q.error as Q["error"],
    loading: value === undefined && !q.error,
    dim: current === undefined && shown !== undefined && q.isFetching && !q.error,
  };
}

/** The loading indicator alone, in a place's own space (D-84). */
function PlaceSpinner({ className }: { className?: string }) {
  const tc = useTranslations("common");
  return (
    <output
      aria-label={tc("loading")}
      className={cn("flex items-center justify-center", className)}
    >
      <Spinner size="sm" className="text-muted-foreground size-5" />
    </output>
  );
}

const faded = (dim: boolean) => cn("transition-opacity", dim && "opacity-60");

/** A student's home: their sections with grade and progress, and their credentials. */
function StudentHome() {
  const t = useTranslations("dashboard");
  const { username, href } = useSession();
  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6">
        <Panel title={t("mySections.title")} info={t("mySections.info")} bodyClassName="p-0">
          <MySections username={username} />
        </Panel>
        <Panel
          title={t("myCredentials.title")}
          href={href(`/students/${encodeURIComponent(username)}?tab=credentials`)}
          linkLabel={t("myCredentials.link")}
          bodyClassName="p-0"
        >
          <MyCredentials username={username} />
        </Panel>
      </div>
    </div>
  );
}
