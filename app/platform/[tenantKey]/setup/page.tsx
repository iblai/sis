"use client";

import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Building2,
  CalendarRange,
  Clock,
  DoorOpen,
  IdCard,
  Layers,
  Library,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/sis/page-header";
import { LoadError } from "@/components/sis/load-error";
import { LoadingScreen } from "@/components/loading-screen";
import { useBreadcrumbs } from "@/components/sis/breadcrumbs";
import { ListEditor, type Column } from "@/components/sis/setup/list-editor";
import { FieldsTab } from "@/components/sis/setup/fields-tab";
import { PageGate } from "@/components/sis/page-gate";
import { StillWaiting } from "@/components/sis/still-waiting";
import { useUnsavedChanges } from "@/components/sis/unsaved-changes";
import { focusAfterRemove } from "@/components/sis/row-focus";
import { useSession } from "@/hooks/use-session";
import { MetadataConflictError, useSisMetadata } from "@/hooks/use-sis-metadata";
import { useSections } from "@/hooks/use-sections";
import { useToastError } from "@/hooks/use-toast-error";
import {
  sisApi,
  useCreateUserGroupMutation,
  useDeleteUserGroupMutation,
  useUserGroupQuery,
} from "@/lib/sis/api";
import { courseRunParts, type SectionRow } from "@/lib/sis/sections";
import type { IblaiAppDispatch } from "@/store/iblai-store";
import {
  EMPTY_SIS_METADATA,
  createThenLink,
  gpaScaleProblems,
  gpaScaleUpdate,
  type GradeLevel,
  type Period,
  type Room,
  type SchoolYear,
  type SisMetadata,
  type Subject,
  type Term,
} from "@/lib/sis/metadata";

const TABS = ["school", "terms", "levels", "periods", "rooms", "subjects", "fields"] as const;
type Tab = (typeof TABS)[number];
/** The tabs whose rows courses are placed by: a removal there names those courses (D-64). */
const PLACED: readonly Tab[] = ["terms", "periods", "rooms", "subjects"];

export default function SetupPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SetupView />
    </Suspense>
  );
}

/** The school's own data, each tab one list of the platform metadata's `sis` block. */
function SetupView() {
  const t = useTranslations("setup");
  const tn = useTranslations("nav");
  const searchParams = useSearchParams();
  const { href } = useSession();
  const metadata = useSisMetadata();
  useBreadcrumbs([{ label: tn("setup"), href: href("/setup") }]);
  const tab = useMemo<Tab>(() => {
    const raw = searchParams.get("tab");
    return TABS.includes(raw as Tab) ? (raw as Tab) : "school";
  }, [searchParams]);
  // No navigation: a tab switch must not fetch the route (offline it would drop the page).
  const setTab = useCallback(
    (value: Tab) =>
      window.history.replaceState(
        null,
        "",
        value === "school" ? href("/setup") : `${href("/setup")}?tab=${value}`,
      ),
    [href],
  );
  // Course names for the removal notes, read only once a tab that places courses is open.
  const courses = useSections({ skip: !PLACED.includes(tab) });
  const usedBy = useUsedBy(courses.byCourseId);
  const icons = {
    school: Building2,
    terms: CalendarRange,
    levels: Layers,
    periods: Clock,
    rooms: DoorOpen,
    subjects: Library,
    fields: IdCard,
  } as const;
  const meta = metadata.meta ?? EMPTY_SIS_METADATA;

  return (
    <PageGate loading={metadata.isLoading}>
      <PageHeader
        where="setup"
        icon={<Settings />}
        title={tn("setup")}
        description={t("description")}
      />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        {/* A refetch that fails offline keeps the tabs, and what was typed (SET-27, D-53). */}
        {metadata.error && !metadata.loaded ? (
          <LoadError error={metadata.error} />
        ) : metadata.invalid ? (
          <LoadError error={{ status: 0, detail: t("invalidVersion") }} />
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="gap-4">
            <TabsList
              variant="line"
              className="flex-wrap border-b border-gray-200 pb-1 group-data-horizontal/tabs:h-auto"
            >
              {TABS.map((key) => {
                const Icon = icons[key];
                return (
                  <TabsTrigger key={key} value={key}>
                    <Icon strokeWidth={1.75} /> {t(`tabs.${key}`)}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {/* Kept mounted, so unsaved changes survive a tab switch and a sibling's save (D-38, SET-03). */}
            <TabsContent value="school" keepMounted>
              <SchoolTab meta={meta} />
            </TabsContent>
            <TabsContent value="terms" keepMounted>
              <TermsTab meta={meta} usedBy={usedBy} />
            </TabsContent>
            <TabsContent value="levels" keepMounted>
              <LevelsTab meta={meta} />
            </TabsContent>
            <TabsContent value="periods" keepMounted>
              <PeriodsTab meta={meta} usedBy={usedBy} />
            </TabsContent>
            <TabsContent value="rooms" keepMounted>
              <RoomsTab meta={meta} usedBy={usedBy} />
            </TabsContent>
            <TabsContent value="subjects" keepMounted>
              <SubjectsTab meta={meta} usedBy={usedBy} />
            </TabsContent>
            <TabsContent value="fields" keepMounted>
              <PageGate inline>
                <FieldsTab />
              </PageGate>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </PageGate>
  );
}

type UsedBy = (row: { id: string; name: string }, ids: string[]) => { message: string } | null;

/** "Algebra I, Biology and 3 more courses use “Fall”." for the courses a removal leaves unset (D-64). */
function useUsedBy(byCourseId: Map<string, SectionRow>): UsedBy {
  const t = useTranslations("setup.editor");
  return (row, ids) => {
    if (!ids.length) return null;
    const names = ids.map(
      (id) => byCourseId.get(id)?.course.name ?? courseRunParts(id)?.number ?? id,
    );
    const shown =
      names.length > 3 ? [...names.slice(0, 2), t("andMore", { count: names.length - 2 })] : names;
    // "A, B and C", with no comma before "and" (SET-17).
    const courses =
      shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0];
    return { message: t("usedBy", { count: names.length, courses, name: row.name }) };
  };
}

const placedIn = (
  meta: SisMetadata,
  key: "termId" | "periodId" | "roomId" | "subjectId",
  id: string,
) => meta.sections.filter((s) => s[key] === id).map((s) => s.courseId);

function SchoolTab({ meta }: { meta: SisMetadata }) {
  const t = useTranslations("setup.school");
  const tc = useTranslations("common");
  const toastError = useToastError();
  const { saveSchool, isSaving } = useSisMetadata();
  const scope = useRef<HTMLDivElement>(null);
  const opened = (m: SisMetadata) => ({
    school: {
      address: m.school.address ?? "",
      phone: m.school.phone ?? "",
      timezone: m.school.timezone ?? "",
    },
    scale: Object.entries(m.gpaScale).map(([letter, points]) => ({
      letter,
      points: String(points),
    })),
  });
  // What the form opened on: a save is refused when the platform's changed meanwhile (D-63).
  const [base, setBase] = useState(meta);
  const [form, setForm] = useState(() => opened(meta));
  const [stale, setStale] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(opened(base));
  const [seen, setSeen] = useState(meta);
  if (seen !== meta) {
    setSeen(meta);
    if (!dirty && !stale) {
      setBase(meta);
      setForm(opened(meta));
    }
  }
  useUnsavedChanges(dirty);
  // Every problem beside its row (SET-11); the scale's own one under it.
  const problems = gpaScaleProblems(form.scale);
  const said = (index?: number) =>
    problems.filter((p) => p.index === index).map((p) => t(`scaleErrors.${p.error}`));
  const submit = async () => {
    const update = gpaScaleUpdate(base.gpaScale, form.scale);
    if ("error" in update) return;
    try {
      // "" rather than undefined: a cleared field must reach the JSON to replace the stored one.
      await saveSchool(form.school, update.scale, base);
      const gpaScale = Object.fromEntries(
        Object.entries(update.scale).filter((e): e is [string, number] => e[1] !== null),
      );
      const saved = { ...base, school: form.school, gpaScale };
      setBase(saved);
      setForm(opened(saved));
      setStale(false);
      toast.success(t("saved"));
    } catch (err) {
      if (err instanceof MetadataConflictError) {
        // Nothing saved; what was typed stays, and Reload shows the other change.
        setStale(true);
        toast.error(t("conflict"));
      } else toastError(err);
    }
  };
  const reload = () => {
    setBase(meta);
    setForm(opened(meta));
    setStale(false);
  };
  const setRow = (i: number, patch: Partial<{ letter: string; points: string }>) =>
    setForm((f) => ({ ...f, scale: f.scale.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const field = (key: "address" | "phone" | "timezone", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`school-${key}`}>{label}</Label>
      <Input
        id={`school-${key}`}
        value={form.school[key]}
        onChange={(e) => setForm((f) => ({ ...f, school: { ...f.school, [key]: e.target.value } }))}
      />
    </div>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-4 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-900">{t("title")}</h2>
        <p className="text-muted-foreground text-xs">{t("hint")}</p>
        {field("address", t("address"))}
        {field("phone", t("phone"))}
        {field("timezone", t("timezone"))}
      </section>
      <section className="space-y-4 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-900">{t("gpaScale")}</h2>
        <p className="text-muted-foreground text-xs">{t("gpaHint")}</p>
        <div ref={scope} className="space-y-2">
          {form.scale.map((row, i) => {
            const errors = said(i);
            return (
              <div key={i} className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Input
                    value={row.letter}
                    onChange={(e) => setRow(i, { letter: e.target.value })}
                    className="h-8 w-16 text-center text-sm"
                    aria-label={`${t("letter")} ${i + 1}`}
                    aria-invalid={errors.length > 0}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    value={row.points}
                    onChange={(e) => setRow(i, { points: e.target.value })}
                    className="h-8 w-24 text-sm"
                    aria-label={`${t("points")} ${i + 1}`}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    data-remove-letter
                    aria-label={`${tc("remove")} ${row.letter.trim() || `${t("letter")} ${i + 1}`}`}
                    onClick={() => {
                      setForm((f) => ({ ...f, scale: f.scale.filter((_, j) => j !== i) }));
                      focusAfterRemove(scope.current, "[data-remove-letter]", i);
                    }}
                  >
                    {tc("remove")}
                  </Button>
                </div>
                {errors.length ? (
                  <p className="text-destructive text-xs">{errors.join(" ")}</p>
                ) : null}
              </div>
            );
          })}
          {said(undefined).length ? (
            <p className="text-destructive text-xs">{said(undefined).join(" ")}</p>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setForm((f) => ({ ...f, scale: [...f.scale, { letter: "", points: "0" }] }))
            }
          >
            {t("addLetter")}
          </Button>
        </div>
      </section>
      <div className="flex items-center justify-end gap-3 lg:col-span-2">
        <StillWaiting busy={isSaving} />
        {stale ? (
          <Button variant="outline" onClick={reload}>
            {t("reload")}
          </Button>
        ) : null}
        <Button
          className="ibl-button-primary"
          disabled={!dirty || problems.length > 0 || isSaving}
          onClick={() => void submit()}
        >
          {isSaving ? <Spinner size="sm" className="size-4 text-current" /> : null}
          {tc("save")}
        </Button>
      </div>
    </div>
  );
}

function TermsTab({ meta, usedBy }: { meta: SisMetadata; usedBy: UsedBy }) {
  const t = useTranslations("setup.terms");
  const endsBeforeStart = useEndsBeforeStart();
  const { saveList } = useSisMetadata();
  // The terms as they stand, saved or not: a year they belong to can't be removed (SET-14).
  const [terms, setTerms] = useState(meta.terms);
  const yearColumns: Column<SchoolYear>[] = [
    { key: "name", label: t("yearName"), required: true },
    { key: "start", label: t("start"), type: "date", required: true },
    { key: "end", label: t("end"), type: "date", required: true },
  ];
  const termColumns: Column<Term>[] = [
    { key: "name", label: t("termName"), required: true },
    {
      key: "yearId",
      label: t("year"),
      options: meta.years.map((y) => ({ value: y.id, label: y.name })),
      noEmpty: true,
      required: true,
    },
    { key: "start", label: t("start"), type: "date", required: true },
    { key: "end", label: t("end"), type: "date", required: true },
  ];
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-900">{t("years")}</h2>
        <ListEditor
          rows={meta.years}
          columns={yearColumns}
          blank={() => ({ name: "", start: "", end: "" })}
          save={(rows, base) => saveList("years", rows, base)}
          description={t("yearsHint")}
          rowError={endsBeforeStart}
          onRemove={(y) =>
            terms.some((term) => term.yearId === y.id)
              ? { message: t("yearInUse", { name: y.name }), block: true }
              : null
          }
        />
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-900">{t("title")}</h2>
        <ListEditor
          rows={meta.terms}
          columns={termColumns}
          blank={() => ({ name: "", yearId: meta.years[0]?.id ?? "", start: "", end: "" })}
          save={(rows, base) => saveList("terms", rows, base)}
          description={t("hint")}
          rowError={endsBeforeStart}
          onRemove={(term) => usedBy(term, placedIn(meta, "termId", term.id))}
          onRowsChange={setTerms}
        />
      </section>
    </div>
  );
}

function LevelsTab({ meta }: { meta: SisMetadata }) {
  const t = useTranslations("setup.levels");
  const te = useTranslations("setup.editor");
  const { tenantKey } = useSession();
  const { saveList } = useSisMetadata();
  const dispatch = useDispatch<IblaiAppDispatch>();
  const toastError = useToastError();
  const [createGroup, createState] = useCreateUserGroupMutation();
  const [deleteGroup] = useDeleteUserGroupMutation();
  const columns: Column<GradeLevel>[] = [
    { key: "name", label: t("name"), required: true },
    { key: "order", label: t("order"), type: "number", width: "6rem" },
  ];
  // The cohort group and the list that points at it are saved in one click (D-65).
  const makeGroup = async (
    row: GradeLevel,
    save: (patch: Partial<GradeLevel>) => Promise<boolean>,
  ) => {
    const name = t("groupName", { name: row.name.trim() });
    try {
      // A name another group has is refused before anything is sent (D-114).
      const found = await dispatch(
        sisApi.endpoints.userGroups.initiate(
          { platformKey: tenantKey, name, page_size: 100 },
          { forceRefetch: true, subscribe: false },
        ),
      ).unwrap();
      if (found.results.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) {
        toast.error(t("groupTaken", { name }));
        return;
      }
      const group = await createThenLink(
        () => createGroup({ platform_key: tenantKey, name }).unwrap(),
        (made) => save({ groupId: made.id }),
        // When the undo fails too, the group is said to be left behind, unlinked (SET-19).
        (made) =>
          deleteGroup(made.id)
            .unwrap()
            .catch(() => toast.error(t("groupLeft", { name }))),
      );
      if (group) toast.success(t("groupCreated", { name: group.name, level: row.name.trim() }));
    } catch (err) {
      toastError(err, { unseen: true });
    }
  };
  return (
    <ListEditor
      rows={meta.gradeLevels}
      columns={columns}
      blank={() => ({ name: "", order: meta.gradeLevels.length + 1 })}
      save={(rows, base) => saveList("gradeLevels", rows, base)}
      description={t("hint")}
      onRemove={(l) => ({
        message: [
          l.groupId ? t("groupStays", { name: l.name }) : null,
          t("recordsKeep", { name: l.name }),
        ]
          .filter(Boolean)
          .join(" "),
      })}
      renameNote={(l) => t("recordsKeep", { name: l.name })}
      extra={(row, save, unsaved) =>
        row.groupId ? (
          <CohortLink id={row.groupId} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={!save || createState.isLoading}
            // Other unsaved changes are saved first: nothing is created until then (D-65).
            onClick={() =>
              unsaved ? toast.error(te("saveFirst")) : save && void makeGroup(row, save)
            }
          >
            {t("createGroup")}
          </Button>
        )
      }
    />
  );
}

/** A level's cohort group, linked by its name (D-69), or said to be gone once deleted (D-19). */
function CohortLink({ id }: { id: number }) {
  const t = useTranslations("setup.levels");
  const { href } = useSession();
  const group = useUserGroupQuery(id);
  if (group.isLoading) return null;
  if (!group.data) return <span className="text-muted-foreground text-xs">{t("groupGone")}</span>;
  return (
    <Link href={href(`/groups/${id}`)} className="text-xs text-gray-900 underline">
      {group.data.name}
    </Link>
  );
}

function PeriodsTab({ meta, usedBy }: { meta: SisMetadata; usedBy: UsedBy }) {
  const t = useTranslations("setup.periods");
  const endsBeforeStart = useEndsBeforeStart();
  const { saveList } = useSisMetadata();
  const columns: Column<Period>[] = [
    { key: "name", label: t("name"), required: true },
    { key: "startTime", label: t("startTime"), type: "time", required: true },
    { key: "endTime", label: t("endTime"), type: "time", required: true },
  ];
  return (
    <ListEditor
      rows={meta.periods}
      columns={columns}
      blank={() => ({ name: "", startTime: "", endTime: "" })}
      save={(rows, base) => saveList("periods", rows, base)}
      description={t("hint")}
      rowError={(p) => endsBeforeStart({ name: p.name, start: p.startTime, end: p.endTime })}
      onRemove={(p) => usedBy(p, placedIn(meta, "periodId", p.id))}
    />
  );
}

function RoomsTab({ meta, usedBy }: { meta: SisMetadata; usedBy: UsedBy }) {
  const t = useTranslations("setup.rooms");
  const { saveList } = useSisMetadata();
  const columns: Column<Room>[] = [
    { key: "name", label: t("name"), required: true },
    { key: "capacity", label: t("capacity"), type: "number", width: "8rem", range: [1, 100_000] },
  ];
  return (
    <ListEditor
      rows={meta.rooms}
      columns={columns}
      blank={() => ({ name: "" })}
      save={(rows, base) => saveList("rooms", rows, base)}
      description={t("hint")}
      onRemove={(r) => usedBy(r, placedIn(meta, "roomId", r.id))}
    />
  );
}

function SubjectsTab({ meta, usedBy }: { meta: SisMetadata; usedBy: UsedBy }) {
  const t = useTranslations("setup.subjects");
  const { saveList } = useSisMetadata();
  const columns: Column<Subject>[] = [{ key: "name", label: t("name"), required: true }];
  return (
    <ListEditor
      rows={meta.subjects}
      columns={columns}
      blank={() => ({ name: "" })}
      save={(rows, base) => saveList("subjects", rows, base)}
      description={t("hint")}
      onRemove={(s) => usedBy(s, placedIn(meta, "subjectId", s.id))}
    />
  );
}

/** A row whose end (date or time, both compared as text) comes before its start. */
function useEndsBeforeStart() {
  const t = useTranslations("setup.editor");
  return (row: { name: string; start?: string; end?: string }) =>
    row.start && row.end && row.end < row.start ? t("endsBeforeStart", { name: row.name }) : null;
}
