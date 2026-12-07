"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadError } from "@/components/sis/load-error";
import { SimpleSelect, type SelectOption } from "@/components/sis/simple-select";
import { WhereTip } from "@/components/sis/where-tip";
import { useGateLoading } from "@/components/sis/page-gate";
import { useAdminMode } from "@/components/sis/admin-mode";
import { useUnsavedChanges } from "@/components/sis/unsaved-changes";
import { useSession } from "@/hooks/use-session";
import { useSisMetadata } from "@/hooks/use-sis-metadata";
import { useToastError } from "@/hooks/use-toast-error";
import {
  useCreateFieldMutation,
  useDemographicsQuery,
  useFieldDefinitionsQuery,
  usePutDemographicsMutation,
  useUpdateFieldMutation,
  useAddGroupLinkMutation,
  useRemoveGroupLinkMutation,
  sisApi,
} from "@/lib/sis/api";
import { fieldErrors } from "@/lib/sis/errors";
import { countryOptions, languageOptions } from "@/lib/sis/iso";
import { missingRequired, ownChanges, trimmedText, withEveryField } from "@/lib/sis/demographics";
import { RESIDENCE, RESIDENCE_FIELD, isEnrollmentStatus, isSeedSlug } from "@/lib/sis/seed";
import { useDispatch } from "react-redux";
import type { IblaiAppDispatch } from "@/store/iblai-store";
import type { Demographics, FieldDefinition, UserPlatformLink } from "@/lib/sis/types";
import { StillWaiting } from "@/components/sis/still-waiting";

type BaseField = "date_of_birth" | "gender" | "primary_language" | "nationality";

/**
 * The student record: the DM demographics (base fields + the platform's
 * custom field definitions). PUT resets what it does not receive, so the
 * save sends the whole record. A new grade level also moves the student
 * between the grade-level cohort groups.
 */
export function RecordForm({
  username,
  link,
  readOnly = false,
}: {
  username: string;
  link?: UserPlatformLink;
  /** Every control inert and no Save: a student reading their own record, an admin outside Admin mode. */
  readOnly?: boolean;
}) {
  const t = useTranslations("students.record");
  const { tenantKey } = useSession();
  const { isAdmin } = useAdminMode();
  const record = useDemographicsQuery({ platformKey: tenantKey, username });
  // The field list is an admin read; a student sees the values their own record holds.
  const fields = useFieldDefinitionsQuery(tenantKey, { skip: !isAdmin });
  // A cohort move that failed waits here for the next Save, across the reload a save brings (D-59).
  const [unmovedFrom, setUnmovedFrom] = useState<string | null>(null);
  useGateLoading(record.isLoading || fields.isLoading);
  // A refetch that fails keeps the form, so what was typed stays to copy (AUTH-16, AUTH-18).
  // A deactivated student's record is refused until Reactivate: say so, not "no permission" (D-128).
  if (!record.data)
    return record.error ? (
      <LoadError
        error={record.error}
        forbidden={link?.active === false ? t("unreadableDeactivated") : undefined}
      />
    ) : null;
  return (
    <RecordFormFields
      // A save, or a switch of mode, starts over from the stored values (STU-20).
      key={`${record.data.updated_at}:${readOnly}`}
      username={username}
      link={link}
      record={record.data}
      definitions={isAdmin ? fields.data : null}
      fieldsError={fields.data ? undefined : fields.error}
      readOnly={readOnly}
      unmovedFrom={unmovedFrom}
      onUnmoved={setUnmovedFrom}
    />
  );
}

function RecordFormFields({
  username,
  link,
  record: previous,
  definitions: allDefinitions,
  fieldsError,
  readOnly,
  unmovedFrom,
  onUnmoved,
}: {
  username: string;
  link?: UserPlatformLink;
  record: Demographics;
  /** Undefined while the list is unknown, so no field gets created on a guess; null when the caller may not read it. */
  definitions?: FieldDefinition[] | null;
  fieldsError: unknown;
  readOnly: boolean;
  /** The level a failed cohort move left the student in ("" for none), retried by the next Save. */
  unmovedFrom: string | null;
  onUnmoved: (from: string | null) => void;
}) {
  const t = useTranslations("students.record");
  const tf = useTranslations("students.fields");
  const ts = useTranslations("students.enrollmentStatus");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { tenantKey, href } = useSession();
  const toastError = useToastError();
  const dispatch = useDispatch<IblaiAppDispatch>();
  const { meta, isLoading: metaLoading } = useSisMetadata();
  useGateLoading(metaLoading);
  const [save] = usePutDemographicsMutation();
  const [createField] = useCreateFieldMutation();
  const [updateField] = useUpdateFieldMutation();
  const [addLink] = useAddGroupLinkMutation();
  const [removeLink] = useRemoveGroupLinkMutation();
  const [base, setBase] = useState<Record<BaseField, string>>({
    date_of_birth: previous.date_of_birth ?? "",
    gender: previous.gender ?? "",
    primary_language: previous.primary_language ?? "",
    nationality: previous.nationality ?? "",
  });
  const [custom, setCustom] = useState<Record<string, unknown>>(previous.custom_fields ?? {});
  // Leaving or reloading with changes asks first (SHELL-38).
  useUnsavedChanges(
    !readOnly &&
      ((Object.keys(base) as BaseField[]).some((k) => base[k] !== (previous[k] ?? "")) ||
        Object.entries(custom).some(([k, v]) => v !== previous.custom_fields?.[k])),
  );
  const setBaseField = (key: BaseField) => (value: string) =>
    setBase((b) => ({ ...b, [key]: value }));
  const residence = custom[RESIDENCE];
  // The whole save — the fresh read and the cohort move too — so a second click sends nothing.
  const [busy, setBusy] = useState(false);

  const lists = useMemo(
    () => ({
      sex: [
        { value: "male", label: t("male") },
        { value: "female", label: t("female") },
      ],
      languages: languageOptions(locale),
      countries: countryOptions(locale),
    }),
    [locale, t],
  );
  const definitions = useMemo(
    () =>
      (allDefinitions ?? [])
        .filter((f) => f.active !== false && f.slug !== RESIDENCE)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
    [allDefinitions],
  );
  // Without the field list (a student), the record's own values with the seeded labels.
  const own =
    allDefinitions === null ? Object.entries(custom).filter(([slug]) => slug !== RESIDENCE) : null;

  // Setup's levels, plus a level Setup no longer lists that the record holds, so it still saves (D-127).
  const levelNames = (held: unknown) => {
    const names = (meta?.gradeLevels ?? []).map((g) => g.name);
    return typeof held === "string" && held && !names.includes(held) ? [...names, held] : names;
  };
  // `grade_level` lists the school's levels; `enrollment_status` shows its values translated.
  const optionsFor = (f: FieldDefinition): SelectOption[] => {
    const choices =
      f.slug === "grade_level" && meta?.gradeLevels.length
        ? levelNames(previous.custom_fields?.grade_level)
        : (f.choices ?? []);
    return choices.map((c) => ({
      value: c,
      label: f.slug === "enrollment_status" && isEnrollmentStatus(c) ? ts(c) : c,
    }));
  };

  // Only the student's own membership changes, so another admin's change to either group stays (D-109).
  const moveCohort = async (from: string | undefined, next: string | undefined) => {
    if (!meta || !link || from === next) return;
    const levelOf = (name?: string) => meta.gradeLevels.find((g) => g.name === name);
    const oldGroup = levelOf(from)?.groupId;
    const newGroup = levelOf(next)?.groupId;
    if (oldGroup) {
      const links = await dispatch(
        sisApi.endpoints.groupLinks.initiate(
          { groupId: oldGroup, platformKey: tenantKey, query: username },
          { forceRefetch: true, subscribe: false },
        ),
      ).unwrap();
      const own = links.results.find((l) => l.user_id === link.user_id);
      if (own)
        await removeLink({ linkId: own.id, groupId: oldGroup, platformKey: tenantKey }).unwrap();
    }
    if (newGroup) {
      await addLink({ groupId: newGroup, platformKey: tenantKey, userId: link.user_id }).unwrap();
    }
  };

  const labelOf = (slug: string) =>
    isSeedSlug(slug) ? tf(slug) : (definitions.find((f) => f.slug === slug)?.name ?? slug);

  const submit = async () => {
    // A required field left empty, or holding only spaces, is named in the SIS's words, and nothing is sent (D-66).
    const [missing] = missingRequired(definitions, custom);
    if (missing) {
      toast.error(t("required", { field: labelOf(missing.slug) }));
      return;
    }
    // The DM refuses a slug it has no definition for; the first value picked creates the field.
    const noResidenceField = allDefinitions && !allDefinitions.some((f) => f.slug === RESIDENCE);
    try {
      // The record as it stands now, so another admin's change to a field left alone stays (D-119).
      const current = await dispatch(
        sisApi.endpoints.demographics.initiate(
          { platformKey: tenantKey, username },
          { forceRefetch: true, subscribe: false },
        ),
      ).unwrap();
      const opened = (r: Demographics) => ({
        date_of_birth: r.date_of_birth ?? "",
        gender: r.gender ?? "",
        primary_language: r.primary_language ?? "",
        nationality: r.nationality ?? "",
      });
      const baseNow = ownChanges(opened(current), opened(previous), base);
      // Text is saved trimmed at both ends (D-93).
      const customNow = trimmedText(
        ownChanges(current.custom_fields ?? {}, previous.custom_fields ?? {}, custom),
        definitions,
      );
      const customFields =
        noResidenceField && !residence
          ? Object.fromEntries(Object.entries(customNow).filter(([slug]) => slug !== RESIDENCE))
          : customNow;
      // The DM's text fields refuse null; only the date takes it.
      const body: Partial<Demographics> = {
        gender: baseNow.gender,
        ethnicity: current.ethnicity ?? "",
        date_of_birth: baseNow.date_of_birth || null,
        primary_language: baseNow.primary_language,
        country_of_birth: current.country_of_birth ?? "",
        nationality: baseNow.nationality,
        disability_status: current.disability_status ?? "",
        custom_fields: withEveryField(customFields, definitions),
      };
      if (noResidenceField && residence) {
        await createField({ platformKey: tenantKey, body: RESIDENCE_FIELD }).unwrap();
      }
      // The DM checks a select against its definition's choices; Setup's levels are the choices.
      const levelField = definitions.find((f) => f.slug === "grade_level");
      const level = custom.grade_level;
      if (levelField && typeof level === "string" && level && meta?.gradeLevels.length) {
        if (!(levelField.choices ?? []).includes(level)) {
          await updateField({
            platformKey: tenantKey,
            slug: levelField.slug,
            body: { choices: levelNames(level) },
          }).unwrap();
        }
      }
      await save({ platformKey: tenantKey, username, body }).unwrap();
    } catch (err) {
      // A value the platform refuses is named by its field (D-66).
      const [named] = fieldErrors(err);
      if (!named) toastError(err);
      else if (/required/i.test(named[1])) toast.error(t("required", { field: labelOf(named[0]) }));
      else toast.error(t("refused", { field: labelOf(named[0]), reason: named[1] }));
      return;
    }
    const from = unmovedFrom ?? (previous.custom_fields?.grade_level as string | undefined) ?? "";
    try {
      await moveCohort(from, custom.grade_level as string | undefined);
      onUnmoved(null);
      toast.success(t("saved"));
    } catch {
      onUnmoved(from);
      toast.error(t("moveFailed"));
    }
  };

  return (
    <form
      // The SIS names a missing required field itself, never a browser bubble (D-66).
      noValidate
      className="space-y-6 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4 md:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (readOnly || busy) return;
        setBusy(true);
        void submit().finally(() => setBusy(false));
      }}
    >
      {readOnly ? null : (
        <p className="text-muted-foreground text-xs">
          {t("visibleToStudent")} <WhereTip k="record" />
        </p>
      )}
      <fieldset disabled={readOnly} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-gray-900">{t("baseFields")}</legend>
        <Field id="base-date_of_birth" label={tf("date_of_birth")}>
          <Input
            id="base-date_of_birth"
            type="date"
            value={base.date_of_birth}
            onChange={(e) => setBaseField("date_of_birth")(e.target.value)}
          />
        </Field>
        <Field id="base-gender" label={tf("gender")}>
          <SimpleSelect
            id="base-gender"
            value={base.gender}
            onChange={setBaseField("gender")}
            options={lists.sex}
            allowEmpty
          />
        </Field>
        <Field id="base-primary_language" label={tf("primary_language")}>
          <SimpleSelect
            id="base-primary_language"
            value={base.primary_language}
            onChange={setBaseField("primary_language")}
            options={lists.languages}
            allowEmpty
          />
        </Field>
        <Field id="base-nationality" label={tf("nationality")}>
          <SimpleSelect
            id="base-nationality"
            value={base.nationality}
            onChange={setBaseField("nationality")}
            options={lists.countries}
            allowEmpty
          />
        </Field>
        <Field id={`custom-${RESIDENCE}`} label={tf("country_of_residence")}>
          <SimpleSelect
            id={`custom-${RESIDENCE}`}
            value={typeof residence === "string" ? residence : ""}
            onChange={(v) => setCustom((c) => ({ ...c, [RESIDENCE]: v }))}
            options={lists.countries}
            allowEmpty
          />
        </Field>
      </fieldset>
      <fieldset disabled={readOnly} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-gray-900">{t("customFields")}</legend>
        {own && own.length === 0 ? (
          <p className="text-muted-foreground text-sm sm:col-span-2">{t("nothingStored")}</p>
        ) : own ? (
          own.map(([slug, value]) => (
            <Field
              key={slug}
              id={`custom-${slug}`}
              // Each field by its name, never its key (D-59).
              label={isSeedSlug(slug) ? tf(slug) : (previous.field_names?.[slug] ?? slug)}
            >
              <Input
                id={`custom-${slug}`}
                readOnly
                value={
                  slug === "enrollment_status" &&
                  typeof value === "string" &&
                  isEnrollmentStatus(value)
                    ? ts(value)
                    : String(value ?? "")
                }
              />
            </Field>
          ))
        ) : fieldsError ? (
          <LoadError error={fieldsError} className="sm:col-span-2" />
        ) : definitions.length === 0 ? (
          <p className="text-muted-foreground text-sm sm:col-span-2">
            {t.rich("noFields", {
              setup: (chunks) => (
                <Link href={href("/setup?tab=fields")} className="underline">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : (
          definitions.map((f) => (
            <CustomField
              key={f.slug}
              definition={f}
              label={isSeedSlug(f.slug) ? tf(f.slug) : f.name}
              options={optionsFor(f)}
              value={custom[f.slug]}
              onChange={(v) => setCustom((c) => ({ ...c, [f.slug]: v }))}
            />
          ))
        )}
      </fieldset>
      {readOnly ? null : (
        <div className="flex justify-end gap-3">
          <StillWaiting busy={busy} />
          {/* No Save over definitions that couldn't be read (D-59). */}
          <Button type="submit" className="ibl-button-primary" disabled={busy || !!fieldsError}>
            {busy ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {tc("save")}
          </Button>
        </div>
      )}
    </form>
  );
}

/** A labelled control; the id ties the label to the input or to the select's button. */
function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

/** One custom field as the input its type asks for; a seeded slug is labelled from the catalog. */
function CustomField({
  definition: f,
  label: text,
  options,
  value,
  onChange,
}: {
  definition: FieldDefinition;
  label: string;
  options: SelectOption[];
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = `custom-${f.slug}`;
  const label = (
    <Label htmlFor={id}>
      {text}
      {f.required ? <span className="text-rose-600"> *</span> : null}
    </Label>
  );
  if (f.field_type === "boolean") {
    return (
      <div className="flex items-center gap-2 pt-6">
        <Checkbox id={id} checked={Boolean(value)} onCheckedChange={(v) => onChange(Boolean(v))} />
        {label}
      </div>
    );
  }
  if (f.field_type === "select" || options.length) {
    return (
      <div className="space-y-1.5">
        {label}
        <SimpleSelect
          id={id}
          value={typeof value === "string" ? value : ""}
          onChange={onChange}
          options={options}
          allowEmpty={!f.required}
        />
        {f.description ? <p className="text-muted-foreground text-xs">{f.description}</p> : null}
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {label}
      <Input
        id={id}
        type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : "text"}
        value={value === undefined || value === null ? "" : String(value)}
        required={f.required}
        onChange={(e) =>
          onChange(
            f.field_type === "number" && e.target.value !== ""
              ? Number(e.target.value)
              : e.target.value,
          )
        }
      />
      {f.description ? <p className="text-muted-foreground text-xs">{f.description}</p> : null}
    </div>
  );
}
