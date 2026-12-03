"use client";

import { Fragment, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { LoadError } from "@/components/sis/load-error";
import { SimpleSelect } from "@/components/sis/simple-select";
import { UserPicker } from "@/components/sis/user-picker";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { WhereTip, type WhereKey } from "@/components/sis/where-tip";
import { useGateLoading } from "@/components/sis/page-gate";
import { StillWaiting } from "@/components/sis/still-waiting";
import { useUnsavedChanges } from "@/components/sis/unsaved-changes";
import { MetadataConflictError, useSisMetadata } from "@/hooks/use-sis-metadata";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import { useModifyAccessMutation, useRoleMembersQuery } from "@/lib/sis/lms-api";
import {
  useCourseDetailsQuery,
  useCourseGradingQuery,
  useUpdateCourseDetailsMutation,
  useUpdateCourseGradingMutation,
} from "@/lib/sis/studio-api";
import { gradingPolicyProblems, weightsTotal, type PolicyError } from "@/lib/sis/grades";
import { focusAfterRemove } from "@/components/sis/row-focus";
import { WEEKDAYS, type Section, type SisMetadata, type Weekday } from "@/lib/sis/metadata";
import { samePlacement } from "@/lib/sis/sections";
import type { CourseGrading, CourseRole, PlatformUser, StudioCourseDetails } from "@/lib/sis/types";

const Card = ({
  title,
  where,
  children,
}: {
  title: string;
  where?: WhereKey;
  children: React.ReactNode;
}) => (
  <section className="space-y-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
    <h2 className="flex items-center gap-1 text-sm font-semibold text-gray-900">
      <span>{title}</span>
      {where ? <WhereTip k={where} /> : null}
    </h2>
    {children}
  </section>
);

/** Term and dates (Studio), grading policy (Studio), teachers (LMS roles), the section row (metadata). */
export function SettingsTab({ courseId }: { courseId: string }) {
  const t = useTranslations("courses.settings");
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <DatesCard courseId={courseId} />
      <SectionCard courseId={courseId} />
      <TeachersCard courseId={courseId} />
      <GradingCard courseId={courseId} />
      <p className="text-muted-foreground text-xs lg:col-span-2">{t("hint")}</p>
    </div>
  );
}

const day = (v?: string | null) => (v ? v.slice(0, 10) : "");
/** A date as Studio stores it: an unchanged day sends the stored value back, not a rewritten time. */
const stamp = (value: string, stored: string | null | undefined, time: string) =>
  !value ? null : stored && value === day(stored) ? stored : `${value}T${time}Z`;

function DatesCard({ courseId }: { courseId: string }) {
  const t = useTranslations("courses.settings");
  const details = useCourseDetailsQuery(courseId);
  useGateLoading(details.isLoading);
  if (details.error)
    return (
      <Card title={t("dates")} where="courseDates">
        <LoadError error={details.error} />
      </Card>
    );
  if (!details.data) return null;
  return (
    <DatesForm key={JSON.stringify(details.data)} courseId={courseId} details={details.data} />
  );
}

function DatesForm({ courseId, details }: { courseId: string; details: StudioCourseDetails }) {
  const t = useTranslations("courses.settings");
  const tc = useTranslations("common");
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const { meta } = useSisMetadata();
  const opened = {
    start: day(details.start_date),
    end: day(details.end_date),
    enrollStart: day(details.enrollment_start),
    enrollEnd: day(details.enrollment_end),
    selfPaced: !!details.self_paced,
  };
  const [form, setForm] = useState(opened);
  useUnsavedChanges(isLiveAdmin && JSON.stringify(form) !== JSON.stringify(opened));
  // Checked before sending, each named under its field; the same day is allowed (D-42, CRS-39).
  const problems = {
    start: form.start ? undefined : t("dateErrors.startRequired"),
    end:
      form.start && form.end && form.end < form.start ? t("dateErrors.endBeforeStart") : undefined,
    enrollEnd:
      form.enrollStart && form.enrollEnd && form.enrollEnd < form.enrollStart
        ? t("dateErrors.enrollEndBeforeStart")
        : undefined,
  } as Partial<Record<"start" | "end" | "enrollStart" | "enrollEnd", string>>;
  const blocked = Object.values(problems).some(Boolean);
  const [save, { isLoading }] = useUpdateCourseDetailsMutation();
  const applyTerm = (termId: string) => {
    const term = meta?.terms.find((x) => x.id === termId);
    if (term) setForm((f) => ({ ...f, start: term.start, end: term.end }));
  };
  const submit = async () => {
    try {
      await save({
        courseId,
        body: {
          ...details,
          start_date: stamp(form.start, details.start_date, "00:00:00"),
          end_date: stamp(form.end, details.end_date, "23:59:59"),
          enrollment_start: stamp(form.enrollStart, details.enrollment_start, "00:00:00"),
          enrollment_end: stamp(form.enrollEnd, details.enrollment_end, "23:59:59"),
          self_paced: form.selfPaced,
        },
      }).unwrap();
      toast.success(t("saved"));
    } catch (err) {
      toastError(err);
    }
  };
  const field = (key: "start" | "end" | "enrollStart" | "enrollEnd", label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`dates-${key}`}>{label}</Label>
      <Input
        id={`dates-${key}`}
        type="date"
        value={form[key]}
        disabled={!isLiveAdmin}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        aria-invalid={isLiveAdmin && !!problems[key]}
        aria-describedby={isLiveAdmin && problems[key] ? `dates-${key}-problem` : undefined}
      />
      {isLiveAdmin && problems[key] ? (
        <p id={`dates-${key}-problem`} className="text-destructive text-xs">
          {problems[key]}
        </p>
      ) : null}
    </div>
  );
  return (
    <Card title={t("dates")} where="courseDates">
      {meta?.terms.length && isLiveAdmin ? (
        <SimpleSelect
          value=""
          onChange={applyTerm}
          options={meta.terms.map((x) => ({ value: x.id, label: x.name }))}
          placeholder={t("applyTerm")}
          size="sm"
          className="w-56"
          aria-label={t("applyTerm")}
        />
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field("start", t("start"))}
        {field("end", t("end"))}
        {field("enrollStart", t("enrollStart"))}
        {field("enrollEnd", t("enrollEnd"))}
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="dates-self-paced"
          checked={form.selfPaced}
          disabled={!isLiveAdmin}
          onCheckedChange={(v) => setForm((f) => ({ ...f, selfPaced: Boolean(v) }))}
        />
        <Label htmlFor="dates-self-paced">{t("selfPaced")}</Label>
      </div>
      {isLiveAdmin ? (
        <div className="flex justify-end gap-3">
          <StillWaiting busy={isLoading} />
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={isLoading || blocked}
            onClick={() => void submit()}
          >
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {tc("save")}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function SectionCard({ courseId }: { courseId: string }) {
  const t = useTranslations("courses.settings");
  const ts = useTranslations("setup");
  const { href } = useSession();
  const { meta, invalid, error, isLoading } = useSisMetadata();
  useGateLoading(isLoading);
  if (error)
    return (
      <Card title={t("section")} where="section">
        <LoadError error={error} />
      </Card>
    );
  // A newer format, or no school data yet: said so, with no fields and no Save (D-43, CRS-42).
  if (invalid || !meta)
    return (
      <Card title={t("section")} where="section">
        <p className="text-muted-foreground text-sm">
          {invalid ? ts("invalidVersion") : t("noSetup")}{" "}
          {invalid ? null : (
            <Link href={href("/setup")} className="text-gray-900 underline">
              {t("goToSetup")}
            </Link>
          )}
        </p>
      </Card>
    );
  // The stored placement by course id, listed or not (D-43, CRS-40). The form keeps what was
  // typed, a stale save's included, until Reload (D-63, CRS-41).
  return (
    <SectionForm
      courseId={courseId}
      stored={meta.sections.find((s) => s.courseId === courseId)}
      meta={meta}
    />
  );
}

/** The card's values for a stored placement, or an empty one. */
const placementForm = (courseId: string, stored?: Section): Section => ({
  courseId,
  termId: stored?.termId,
  subjectId: stored?.subjectId,
  gradeLevelId: stored?.gradeLevelId,
  roomId: stored?.roomId,
  periodId: stored?.periodId,
  days: stored?.days ?? [],
  credits: stored?.credits,
  seats: stored?.seats,
});

function SectionForm({
  courseId,
  stored,
  meta,
}: {
  courseId: string;
  stored?: Section;
  meta: SisMetadata;
}) {
  const t = useTranslations("courses.settings");
  const tw = useTranslations("courses.weekday");
  const tc = useTranslations("common");
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const { saveSection, isSaving } = useSisMetadata();
  // The placement the form opened on: the save is refused when it changed meanwhile (D-124).
  const [base, setBase] = useState<Section | undefined>(stored);
  const [form, setForm] = useState<Section>(() => placementForm(courseId, stored));
  const [stale, setStale] = useState(false);
  const dirty = !samePlacement(form, placementForm(courseId, base));
  // A newer stored placement replaces an unchanged form; changes stay until Reload.
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    if (!dirty && !stale) {
      setBase(stored);
      setForm(placementForm(courseId, stored));
    }
  }
  useUnsavedChanges(isLiveAdmin && dirty);
  // 0 is kept; a negative, credits between halves or seats that aren't whole are refused (CRS-41).
  const problems = {
    credits:
      form.credits !== undefined && (form.credits < 0 || !Number.isInteger(form.credits * 2))
        ? t("sectionErrors.credits")
        : undefined,
    seats:
      form.seats !== undefined && (form.seats < 0 || !Number.isInteger(form.seats))
        ? t("sectionErrors.seats")
        : undefined,
  };
  const blocked = !!problems.credits || !!problems.seats;
  const pick = (key: keyof Section, label: string, rows: { id: string; name: string }[]) => (
    <div className="space-y-1">
      <Label htmlFor={`section-${key}`}>{label}</Label>
      <SimpleSelect
        id={`section-${key}`}
        value={(form[key] as string | undefined) ?? ""}
        onChange={(v) => setForm((f) => ({ ...f, [key]: v || undefined }))}
        options={rows.map((x) => ({ value: x.id, label: x.name }))}
        allowEmpty
        size="sm"
        disabled={!isLiveAdmin}
      />
    </div>
  );
  const number = (key: "credits" | "seats", label: string, step: string) => (
    <div className="space-y-1">
      <Label htmlFor={`section-${key}`}>{label}</Label>
      <Input
        id={`section-${key}`}
        type="number"
        min={0}
        step={step}
        value={form[key] ?? ""}
        disabled={!isLiveAdmin}
        onChange={(e) =>
          setForm((f) => ({ ...f, [key]: e.target.value ? Number(e.target.value) : undefined }))
        }
        aria-invalid={!!problems[key]}
        aria-describedby={problems[key] ? `section-${key}-problem` : undefined}
      />
      {problems[key] ? (
        <p id={`section-${key}-problem`} className="text-destructive text-xs">
          {problems[key]}
        </p>
      ) : null}
    </div>
  );
  const toggleDay = (d: Weekday) =>
    setForm((f) => ({
      ...f,
      days: f.days?.includes(d) ? f.days.filter((x) => x !== d) : [...(f.days ?? []), d],
    }));
  const submit = async () => {
    const next: Section = { ...form, days: form.days?.length ? form.days : undefined };
    try {
      await saveSection(next, base);
      setBase(next);
      setStale(false);
      toast.success(t("saved"));
    } catch (err) {
      if (err instanceof MetadataConflictError) {
        // Nothing saved; what was typed stays, and Reload shows the other change (D-63).
        setStale(true);
        toast.error(t("conflict"));
      } else toastError(err);
    }
  };
  const reload = () => {
    setBase(stored);
    setForm(placementForm(courseId, stored));
    setStale(false);
  };
  return (
    <Card title={t("section")} where="section">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {pick("termId", t("term"), meta.terms)}
        {pick("subjectId", t("subject"), meta.subjects)}
        {pick("gradeLevelId", t("gradeLevel"), meta.gradeLevels)}
        {pick("periodId", t("period"), meta.periods)}
        {pick("roomId", t("room"), meta.rooms)}
        {number("credits", t("credits"), "0.5")}
        {number("seats", t("seats"), "1")}
      </div>
      {/* One group, named for assistive technology (D-110). */}
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{t("days")}</legend>
        <div className="flex flex-wrap gap-1">
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              disabled={!isLiveAdmin}
              onClick={() => toggleDay(d)}
              className={
                form.days?.includes(d)
                  ? "rounded-md bg-[#eef6fc] px-2 py-1 text-xs font-medium text-[#0058cc]"
                  : "rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-600"
              }
              aria-pressed={form.days?.includes(d)}
            >
              {tw(d)}
            </button>
          ))}
        </div>
      </fieldset>
      {isLiveAdmin ? (
        <div className="flex justify-end gap-3">
          <StillWaiting busy={isSaving} />
          {stale ? (
            <Button size="sm" variant="outline" onClick={reload}>
              {t("reload")}
            </Button>
          ) : null}
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={isSaving || blocked}
            onClick={() => void submit()}
          >
            {isSaving ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {tc("save")}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function TeachersCard({ courseId }: { courseId: string }) {
  const t = useTranslations("courses.settings");
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const staff = useRoleMembersQuery({ courseId, rolename: "staff" });
  const instructors = useRoleMembersQuery({ courseId, rolename: "instructor" });
  useGateLoading(staff.isLoading || instructors.isLoading);
  const [picked, setPicked] = useState<PlatformUser | null>(null);
  // A teacher without an email is named by username (D-44).
  const [removing, setRemoving] = useState<{ id: string; name: string; rolename: CourseRole }>();
  const [modify, { isLoading }] = useModifyAccessMutation();
  /** Whether the learning platform made the change. */
  const change = async (identifier: string, rolename: CourseRole, action: "allow" | "revoke") => {
    try {
      const res = await modify({
        courseId,
        unique_student_identifier: identifier,
        rolename,
        action,
      }).unwrap();
      if (res.success === "no") throw new Error(t("roleRefused"));
      toast.success(action === "allow" ? t("teacherAdded") : t("teacherRemoved"));
      setPicked(null);
      return true;
    } catch (err) {
      toastError(err);
      return false;
    }
  };
  const list = (title: string, rolename: CourseRole, q: typeof staff) => (
    <div>
      <p className="text-muted-foreground text-xs font-medium">{title}</p>
      {q.error ? (
        <LoadError error={q.error} className="py-4" />
      ) : (q.data?.users.length ?? 0) === 0 ? (
        <p className="text-muted-foreground mt-1 text-sm">—</p>
      ) : (
        <ul className="mt-1 space-y-1 text-sm">
          {q.data!.users.map((u) => {
            const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username;
            return (
              <li key={u.username} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  {name}
                  <span className="text-muted-foreground ml-2 text-xs">{u.email || "—"}</span>
                </span>
                {isLiveAdmin ? (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={isLoading}
                    onClick={() => setRemoving({ id: u.email || u.username, name, rolename })}
                    aria-label={t("removeTeacher")}
                  >
                    <X />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
  return (
    <Card title={t("teachers")} where="teachers">
      <p className="text-muted-foreground text-xs">{t("teachersHint")}</p>
      {list(t("courseStaff"), "staff", staff)}
      {list(t("courseInstructors"), "instructor", instructors)}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title={t("removeTeacherTitle", { name: removing?.name ?? "" })}
        description={t("removeTeacherBody")}
        confirmLabel={t("removeTeacher")}
        destructive
        loading={isLoading}
        onConfirm={async () => {
          // A failure keeps the dialog open with its reason (D-44).
          if (removing && (await change(removing.id, removing.rolename, "revoke")))
            setRemoving(undefined);
        }}
      />
      {isLiveAdmin ? (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <UserPicker
              value={picked}
              onChange={setPicked}
              placeholder={t("pickTeacher")}
              size="sm"
            />
          </div>
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={!picked || isLoading}
            onClick={() => picked && void change(picked.email || picked.username, "staff", "allow")}
          >
            {isLoading ? (
              <Spinner size="sm" className="size-4 text-current" />
            ) : (
              <Plus data-icon="inline-start" />
            )}
            {t("addTeacher")}
          </Button>
          <StillWaiting busy={isLoading} />
        </div>
      ) : null}
    </Card>
  );
}

function GradingCard({ courseId }: { courseId: string }) {
  const t = useTranslations("courses.settings");
  const grading = useCourseGradingQuery(courseId);
  useGateLoading(grading.isLoading);
  if (grading.error)
    return (
      <Card title={t("grading")} where="courseGrading">
        <LoadError error={grading.error} />
      </Card>
    );
  if (!grading.data) return null;
  return (
    <GradingForm key={JSON.stringify(grading.data)} courseId={courseId} grading={grading.data} />
  );
}

function GradingForm({ courseId, grading }: { courseId: string; grading: CourseGrading }) {
  const t = useTranslations("courses.settings");
  const tc = useTranslations("common");
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const scope = useRef<HTMLDivElement>(null);
  const openedCutoffs = Object.entries(grading.grade_cutoffs).map(([letter, cut]) => ({
    letter,
    cut: String(Math.round(cut * 100)),
  }));
  const [graders, setGraders] = useState(grading.graders);
  const [cutoffs, setCutoffs] = useState(openedCutoffs);
  useUnsavedChanges(
    isLiveAdmin &&
      (JSON.stringify(graders) !== JSON.stringify(grading.graders) ||
        JSON.stringify(cutoffs) !== JSON.stringify(openedCutoffs)),
  );
  const [save, { isLoading }] = useUpdateCourseGradingMutation();
  const numbers = graders.map((g) => ({
    ...g,
    min_count: Number(g.min_count),
    drop_count: Number(g.drop_count),
    weight: Number(g.weight),
  }));
  const total = weightsTotal(numbers);
  // Every broken rule shows beside its row; the weights' one is the red total (CRS-47).
  const problems = gradingPolicyProblems(numbers, cutoffs);
  const said = (row: "grader" | "cutoff", index: number) =>
    problems.flatMap((p) =>
      p.row === row && p.index === index
        ? [t(`policyErrors.${p.error as Exclude<PolicyError, "total">}`)]
        : [],
    );
  const submit = async () => {
    if (problems.length) return;
    try {
      await save({
        courseId,
        body: {
          ...grading,
          graders: numbers,
          grade_cutoffs: Object.fromEntries(
            cutoffs
              .filter((c) => c.letter.trim())
              .map((c) => [c.letter.trim(), Number(c.cut) / 100]),
          ),
        },
      }).unwrap();
      toast.success(t("saved"));
    } catch (err) {
      toastError(err);
    }
  };
  const edit = (i: number, patch: Partial<CourseGrading["graders"][number]>) =>
    setGraders((g) => g.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const removeGrader = (i: number) => {
    setGraders((x) => x.filter((_, j) => j !== i));
    focusAfterRemove(scope.current, "[data-remove-grader]", i);
  };
  const removeCutoff = (i: number) => {
    setCutoffs((x) => x.filter((_, j) => j !== i));
    focusAfterRemove(scope.current, "[data-remove-cutoff]", i);
  };
  return (
    <Card title={t("grading")} where="courseGrading">
      <div ref={scope} className="space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground text-left text-[11px] font-semibold tracking-wide uppercase">
              <tr>
                <th className="py-1">{t("assignmentType")}</th>
                <th className="py-1">{t("count")}</th>
                <th className="py-1">{t("drop")}</th>
                <th className="py-1">{t("weight")}</th>
                <th aria-label={tc("actions")} />
              </tr>
            </thead>
            <tbody>
              {graders.map((g, i) => {
                const row = `${t("assignmentType")} ${i + 1}`;
                const errors = said("grader", i);
                return (
                  <Fragment key={i}>
                    <tr>
                      <td className="py-1 pr-2">
                        <Input
                          value={g.type}
                          disabled={!isLiveAdmin}
                          onChange={(e) =>
                            edit(i, {
                              type: e.target.value,
                              short_label: g.short_label || e.target.value.slice(0, 3),
                            })
                          }
                          className="h-7 min-w-28 text-xs"
                          aria-label={row}
                          aria-invalid={errors.length > 0}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          type="number"
                          min={1}
                          value={g.min_count}
                          disabled={!isLiveAdmin}
                          onChange={(e) => edit(i, { min_count: Number(e.target.value) })}
                          className="h-7 w-16 text-xs"
                          aria-label={`${t("count")} ${i + 1}`}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          type="number"
                          min={0}
                          value={g.drop_count}
                          disabled={!isLiveAdmin}
                          onChange={(e) => edit(i, { drop_count: Number(e.target.value) })}
                          className="h-7 w-16 text-xs"
                          aria-label={`${t("drop")} ${i + 1}`}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          value={g.weight}
                          disabled={!isLiveAdmin}
                          onChange={(e) => edit(i, { weight: Number(e.target.value) })}
                          className="h-7 w-16 text-xs"
                          aria-label={`${t("weight")} ${i + 1}`}
                        />
                      </td>
                      <td className="py-1">
                        {isLiveAdmin ? (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            data-remove-grader
                            onClick={() => removeGrader(i)}
                            aria-label={`${tc("remove")} ${row}`}
                          >
                            <X />
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                    {errors.length ? (
                      <tr>
                        <td colSpan={5} className="text-destructive pb-1 text-xs">
                          {errors.join(" ")}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between">
          <p className={total === 100 ? "text-muted-foreground text-xs" : "text-xs text-red-500"}>
            {t("weightTotal", { total })}
          </p>
          {isLiveAdmin ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setGraders((g) => [
                  ...g,
                  { type: "", min_count: 1, drop_count: 0, short_label: "", weight: 0 },
                ])
              }
            >
              <Plus data-icon="inline-start" /> {t("addGrader")}
            </Button>
          ) : null}
        </div>
        <div className="space-y-1">
          <Label>{t("cutoffs")}</Label>
          <div className="flex flex-wrap gap-2">
            {cutoffs.map((c, i) => {
              const errors = said("cutoff", i);
              return (
                <div key={i} className="space-y-0.5">
                  <div className="flex items-center gap-1">
                    <Input
                      value={c.letter}
                      disabled={!isLiveAdmin}
                      onChange={(e) =>
                        setCutoffs((x) =>
                          x.map((y, j) => (j === i ? { ...y, letter: e.target.value } : y)),
                        )
                      }
                      className="h-7 w-12 text-center text-xs"
                      aria-label={`${t("letter")} ${i + 1}`}
                      aria-invalid={errors.length > 0}
                    />
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={c.cut}
                      disabled={!isLiveAdmin}
                      onChange={(e) =>
                        setCutoffs((x) =>
                          x.map((y, j) => (j === i ? { ...y, cut: e.target.value } : y)),
                        )
                      }
                      className="h-7 w-16 text-xs"
                      aria-label={`${t("cutoff")} ${i + 1}`}
                    />
                    <span className="text-muted-foreground text-xs">%</span>
                    {isLiveAdmin ? (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        data-remove-cutoff
                        onClick={() => removeCutoff(i)}
                        aria-label={`${tc("remove")} ${t("cutoff")} ${i + 1}`}
                      >
                        <X />
                      </Button>
                    ) : null}
                  </div>
                  {errors.length ? (
                    <p className="text-destructive max-w-48 text-xs">{errors.join(" ")}</p>
                  ) : null}
                </div>
              );
            })}
            {isLiveAdmin ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCutoffs((x) => [...x, { letter: "", cut: "0" }])}
              >
                <Plus data-icon="inline-start" /> {t("addCutoff")}
              </Button>
            ) : null}
          </div>
        </div>
        {isLiveAdmin ? (
          <div className="flex justify-end gap-3">
            <StillWaiting busy={isLoading} />
            <Button
              size="sm"
              className="ibl-button-primary"
              disabled={isLoading || problems.length > 0}
              onClick={() => void submit()}
            >
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {tc("save")}
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
