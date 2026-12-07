"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, FileChartColumn, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { StillWaiting } from "@/components/sis/still-waiting";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/sis/page-header";
import { EmptyState } from "@/components/sis/empty-state";
import { LoadError } from "@/components/sis/load-error";
import { SectionPicker } from "@/components/sis/section-picker";
import { StatusPill } from "@/components/sis/status-pill";
import { useBreadcrumbs } from "@/components/sis/breadcrumbs";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { WhereTip } from "@/components/sis/where-tip";
import { PageGate, useGateLoading } from "@/components/sis/page-gate";
import { useSections } from "@/hooks/use-sections";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import {
  useCreateReportMutation,
  useDownloadReportMutation,
  useLazyReportDetailQuery,
  useReportsQuery,
} from "@/lib/sis/api";
import {
  useInstructorReportsQuery,
  useInstructorTasksQuery,
  useRosterCsvMutation,
} from "@/lib/sis/lms-api";
import { downloadFile } from "@/lib/sis/download";
import { errorStatus } from "@/lib/sis/errors";
import { formatDateTime, taskStateKey } from "@/lib/sis/format";
import {
  courseTaskKey,
  datesReversed,
  reportActive,
  reportStarted,
  reportState,
  schoolReports,
  stillCurrent,
} from "@/lib/sis/reports";
import type { ReportInfo, ReportStatus } from "@/lib/sis/types";

/** The platform's reports (DM): run, poll, download; and a section's instructor reports (LMS). */
export default function ReportsPage() {
  const t = useTranslations("reports");
  const tn = useTranslations("nav");
  const { tenantKey, href } = useSession();
  const reports = useReportsQuery(tenantKey);
  const rows = schoolReports(reports.data ?? []);
  useBreadcrumbs([{ label: tn("reports"), href: href("/reports") }]);
  return (
    <PageGate loading={reports.isLoading}>
      <PageHeader
        where="reports"
        icon={<FileChartColumn />}
        title={tn("reports")}
        description={t("description")}
      />
      <div className="flex-1 space-y-6 overflow-auto p-4 md:p-6">
        {reports.error ? (
          <LoadError error={reports.error} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<FileChartColumn strokeWidth={1.75} />} title={t("none")} />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((r) => (
              <ReportCard key={r.report_name} report={r} />
            ))}
          </div>
        )}
        <SectionReports />
      </div>
    </PageGate>
  );
}

function ReportCard({ report }: { report: ReportInfo }) {
  const t = useTranslations("reports");
  const locale = useLocale();
  const { tenantKey } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const [dates, setDates] = useState({ start: "", end: "" });
  const [create, createState] = useCreateReportMutation();
  const [download, downloadState] = useDownloadReportMutation();
  // The newest status this card has seen of the run it follows (D-31).
  const [own, setOwn] = useState<ReportStatus | undefined>();
  // Run's answer was the platform's completed run, still valid, instead of a new one (D-145).
  const [current, setCurrent] = useState(false);
  const status = own ?? report.status;
  const state = reportState(status);
  const active = reportActive(state);
  const [poll] = useLazyReportDetailQuery();
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const tick = async () => {
      const next = (await poll({ platformKey: tenantKey, report_name: report.report_name })).data
        ?.status;
      if (stopped || !next) return;
      // Only the run being followed: the platform may still answer an older one.
      setOwn((cur) => (cur?.report_id && next.report_id !== cur.report_id ? cur : next));
    };
    const timer = setInterval(() => void tick(), 5000);
    void tick();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [active, poll, tenantKey, report.report_name]);
  const wantsDates = report.extra_query_params?.some((p) => /date/.test(p)) ?? true;
  const reversed = datesReversed(dates.start, dates.end);
  const started = reportStarted(status);

  const run = async () => {
    if (reversed) return;
    setCurrent(false);
    try {
      const next = await create({
        platformKey: tenantKey,
        report_name: report.report_name,
        start_date: dates.start || undefined,
        end_date: dates.end || undefined,
      }).unwrap();
      if (stillCurrent(next)) {
        setOwn(next);
        setCurrent(true);
        return;
      }
      setOwn({ state: "pending", ...next });
      toast.success(t("started", { name: report.display_name }));
    } catch (err) {
      toastError(err, { unseen: true });
    }
  };
  const save = async () => {
    if (!status?.report_id) return;
    try {
      const blob = await download({
        platformKey: tenantKey,
        taskId: status.report_id,
        format: "csv",
      }).unwrap();
      downloadFile(`${report.report_name}.csv`, blob);
    } catch (err) {
      // The platform answers 404 once the file is gone (D-32).
      if (errorStatus(err) === 404) toast.error(t("downloadGone"));
      else toastError(err);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">{report.display_name}</h2>
        <p className="text-muted-foreground text-xs">{report.description}</p>
      </div>
      {status?.state ? (
        <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
          <StatusPill
            label={t(`state.${state}`)}
            tone={state === "completed" ? "ok" : state === "failed" ? "bad" : "muted"}
          />
          {started ? <span>{formatDateTime(started, locale)}</span> : null}
          {status.expires && state !== "expired" ? (
            <span>· {t("expires", { when: formatDateTime(status.expires, locale) })}</span>
          ) : null}
        </div>
      ) : null}
      <div className="mt-auto flex flex-wrap items-end gap-2">
        {current ? (
          <output className="text-muted-foreground basis-full text-xs">
            {t("stillCurrent", {
              name: report.display_name,
              time: formatDateTime(reportStarted(status), locale),
            })}
          </output>
        ) : null}
        {isLiveAdmin && wantsDates ? (
          <>
            <div className="space-y-1">
              <Label htmlFor={`${report.report_name}-from`} className="text-xs">
                {t("from")}
              </Label>
              <Input
                id={`${report.report_name}-from`}
                type="date"
                value={dates.start}
                onChange={(e) => setDates((d) => ({ ...d, start: e.target.value }))}
                aria-invalid={reversed || undefined}
                className="h-8 w-36 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${report.report_name}-to`} className="text-xs">
                {t("to")}
              </Label>
              <Input
                id={`${report.report_name}-to`}
                type="date"
                value={dates.end}
                onChange={(e) => setDates((d) => ({ ...d, end: e.target.value }))}
                aria-invalid={reversed || undefined}
                className="h-8 w-36 text-xs"
              />
            </div>
          </>
        ) : null}
        <StillWaiting busy={createState.isLoading} />
        {isLiveAdmin ? (
          <Button
            size="sm"
            variant="outline"
            disabled={createState.isLoading || active || reversed}
            onClick={() => void run()}
          >
            {createState.isLoading || active ? (
              <Spinner size="sm" className="size-4 text-current" />
            ) : (
              <Play data-icon="inline-start" />
            )}
            {t("run")}
          </Button>
        ) : null}
        {state === "completed" && status?.report_id ? (
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={downloadState.isLoading}
            onClick={() => void save()}
          >
            {downloadState.isLoading ? (
              <Spinner size="sm" className="size-4 text-current" />
            ) : (
              <Download data-icon="inline-start" />
            )}
            {t("download")}
          </Button>
        ) : null}
      </div>
      {isLiveAdmin && reversed ? (
        <p role="alert" className="text-destructive text-xs">
          {t("datesReversed")}
        </p>
      ) : null}
    </section>
  );
}

/** A course's instructor reports and tasks from the LMS; the roster CSV can be requested here. */
function SectionReports() {
  const t = useTranslations("reports.lms");
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const sections = useSections();
  const [courseId, setCourseId] = useState("");
  useGateLoading(sections.isLoading);
  const [rosterCsv, rosterState] = useRosterCsvMutation();
  const request = async () => {
    try {
      await rosterCsv(courseId).unwrap();
      toast.success(t("rosterRequested"));
    } catch (err) {
      toastError(err, { unseen: true });
    }
  };
  return (
    <section className="space-y-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1 text-sm font-semibold text-gray-900">
            <span>{t("title")}</span>
            <WhereTip k="sectionReports" />
          </h2>
          <p className="text-muted-foreground text-xs">{t("description")}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <SectionPicker
            value={courseId}
            onChange={setCourseId}
            rows={sections.rows}
            placeholder={t("pickSection")}
            size="sm"
            className="w-full sm:w-64"
            aria-label={t("pickSection")}
          />
          {isLiveAdmin ? (
            <Button
              size="sm"
              variant="outline"
              disabled={!courseId || rosterState.isLoading}
              onClick={() => void request()}
            >
              {rosterState.isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("rosterCsv")}
            </Button>
          ) : null}
          <StillWaiting busy={rosterState.isLoading} />
        </div>
      </div>
      {courseId ? (
        // One gate per course: the loading indicator until its downloads and tasks answer (D-81).
        <PageGate inline key={courseId}>
          <CourseDownloads courseId={courseId} />
        </PageGate>
      ) : null}
    </section>
  );
}

/** A picked course's downloads and up to 8 recent tasks, with Refresh (D-34). */
function CourseDownloads({ courseId }: { courseId: string }) {
  const t = useTranslations("reports.lms");
  const tc = useTranslations("codes");
  const locale = useLocale();
  const downloads = useInstructorReportsQuery(courseId);
  const tasks = useInstructorTasksQuery(courseId);
  useGateLoading(downloads.isLoading || tasks.isLoading);
  const refreshing = downloads.isFetching || tasks.isFetching;
  const refresh = () => {
    void downloads.refetch();
    void tasks.refetch();
  };
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" disabled={refreshing} onClick={refresh}>
          {refreshing ? (
            <Spinner size="sm" className="size-4 text-current" />
          ) : (
            <RefreshCw data-icon="inline-start" />
          )}
          {t("refresh")}
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <p className="text-muted-foreground text-xs font-medium">{t("downloads")}</p>
          {downloads.error ? (
            <LoadError error={downloads.error} className="py-4" />
          ) : (downloads.data?.length ?? 0) === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">—</p>
          ) : (
            <ul className="mt-1 space-y-1 text-sm">
              {downloads.data!.map((d) => (
                <li key={d.name}>
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-[#0058cc] hover:underline"
                  >
                    {d.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs font-medium">{t("tasks")}</p>
          {tasks.error ? (
            <LoadError error={tasks.error} className="py-4" />
          ) : (tasks.data?.length ?? 0) === 0 ? (
            <p className="text-muted-foreground mt-1 text-sm">—</p>
          ) : (
            <ul className="mt-1 space-y-1 text-xs">
              {tasks.data!.slice(0, 8).map((task) => (
                <li key={task.task_id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {tc(`taskType.${courseTaskKey(task.task_type)}`)}
                  </span>
                  <span className="text-muted-foreground">
                    {tc(`task.${taskStateKey(task.task_state)}`)} ·{" "}
                    {formatDateTime(task.created, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
