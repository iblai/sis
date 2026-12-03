"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/sis/simple-select";
import { StillWaiting } from "@/components/sis/still-waiting";
import { useLeaveGuard, useUnsavedChanges } from "@/components/sis/unsaved-changes";
import { focusAfterRemove } from "@/components/sis/row-focus";
import { MetadataConflictError } from "@/hooks/use-sis-metadata";
import { useToastError } from "@/hooks/use-toast-error";
import { nameProblems, newId, trimmed } from "@/lib/sis/metadata";

export interface Column<T> {
  key: keyof T & string;
  label: string;
  type?: "text" | "date" | "time" | "number";
  /** A select instead of an input. */
  options?: { value: string; label: string }[];
  /** A select with no "None" (Terms' Year, D-66). */
  noEmpty?: boolean;
  required?: boolean;
  width?: string;
  /** A number column's smallest and largest whole number. */
  range?: [number, number];
}

/**
 * A table of metadata rows with inline inputs: add, remove, save the list whole. Every problem is
 * named beside its row (D-66); a stale save keeps what was typed, and Reload shows the other
 * change (D-63); a newer list replaces the form only while it holds no changes.
 */
export function ListEditor<T extends { id: string; name?: string }>({
  rows: initial,
  columns,
  blank,
  save,
  description,
  extra,
  rowError,
  onRemove,
  renameNote,
  onRowsChange,
}: {
  rows: T[];
  columns: Column<T>[];
  blank: () => Omit<T, "id">;
  save: (rows: T[], base: T[]) => Promise<void>;
  description?: string;
  /** Extra cells per row; `save` stores the list with `patch` on the row, absent while it cannot;
   * `unsaved` while the list holds other changes. */
  extra?: (
    row: T,
    save: ((patch: Partial<T>) => Promise<boolean>) | undefined,
    unsaved: boolean,
  ) => React.ReactNode;
  /** Why a row cannot be saved, or null. */
  rowError?: (row: T) => string | null;
  /** What removing a row affects: `block` refuses the removal, otherwise the note shows until Save (D-64). */
  onRemove?: (row: T) => { message: string; block?: boolean } | null;
  /** What renaming a row affects, shown until Save (SET-20). */
  renameNote?: (row: T) => string | null;
  /** The rows as they stand, saved or not, for a sibling list's checks (SET-14). */
  onRowsChange?: (rows: T[]) => void;
}) {
  const t = useTranslations("setup.editor");
  const tc = useTranslations("common");
  const toastError = useToastError();
  const scope = useRef<HTMLDivElement>(null);
  const [base, setBase] = useState<T[]>(initial);
  const [rows, setRows] = useState<T[]>(initial);
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(rows) !== JSON.stringify(base);
  // A newer list from the platform (this list's own save, another admin's) replaces an unchanged form.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    if (!dirty && !stale) {
      setBase(initial);
      setRows(initial);
    }
  }
  useUnsavedChanges(dirty);
  const guard = useLeaveGuard();
  useEffect(() => onRowsChange?.(rows), [rows, onRowsChange]);

  const update = (id: string, patch: Partial<T>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const names = nameProblems(rows);
  const problemsOf = (r: T) => {
    const out: string[] = [];
    for (const c of columns) {
      const v = r[c.key];
      if (c.required && String(v ?? "").trim() === "") out.push(t("required", { label: c.label }));
      else if (
        c.range &&
        v !== undefined &&
        v !== null &&
        !(Number.isInteger(v) && (v as number) >= c.range[0] && (v as number) <= c.range[1])
      )
        out.push(t("outOfRange", { label: c.label, min: c.range[0], max: c.range[1] }));
    }
    for (const n of names.get(r.id) ?? []) out.push(t(n, { name: (r.name ?? "").trim() }));
    const own = rowError?.(r);
    if (own) out.push(own);
    return out;
  };
  const problems = new Map(rows.map((r) => [r.id, problemsOf(r)]));
  const valid = [...problems.values()].every((p) => !p.length);
  // Notes for what Save will change: removed rows (D-64) and renamed ones (SET-20).
  const notes = [
    ...base.filter((b) => !rows.some((r) => r.id === b.id)).map((b) => onRemove?.(b)?.message),
    ...rows.map((r) => {
      const before = base.find((b) => b.id === r.id);
      return before && renameNote && before.name !== r.name ? renameNote(before) : null;
    }),
  ].filter((n): n is string => !!n);

  const remove = (row: T, index: number) => {
    const note = onRemove?.(row);
    if (note?.block) return void toast.error(note.message);
    setRows((rs) => rs.filter((x) => x.id !== row.id));
    focusAfterRemove(scope.current, "[data-remove-row]", index);
  };

  /** Saves `next` whole, each text trimmed; a failure is said and leaves the form as it was. */
  const persist = async (next: T[]) => {
    setSaving(true);
    const sent = next.map((r) => trimmed(r));
    try {
      await save(sent, base);
      setBase(sent);
      setRows(sent);
      setStale(false);
      return true;
    } catch (err) {
      if (err instanceof MetadataConflictError) {
        setStale(true);
        toast.error(t("conflict"));
      } else toastError(err);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const submit = async () => {
    if (await persist(rows)) toast.success(t("saved"));
  };
  // A row's own save (a cohort group's link) asks for the list's other changes to be saved first (D-65).
  const saveRow = (id: string) => async (patch: Partial<T>) => {
    if (dirty) {
      toast.error(t("saveFirst"));
      return false;
    }
    return persist(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };
  const reload = () => {
    setBase(initial);
    setRows(initial);
    setStale(false);
  };
  // One actions column, headed once (D-112).
  const width = columns.length + 1;

  return (
    <div ref={scope} className="space-y-3">
      {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      <div className="overflow-auto rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
        <table className="min-w-full text-sm">
          <thead className="text-muted-foreground text-left text-[11px] font-semibold tracking-wide uppercase">
            <tr className="border-b border-gray-100">
              {columns.map((c) => (
                <th key={c.key} className="px-3 py-2" style={{ width: c.width }}>
                  {c.label}
                  {c.required ? <span className="text-rose-600"> *</span> : null}
                </th>
              ))}
              <th aria-label={tc("actions")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={width} className="text-muted-foreground px-3 py-6 text-center text-sm">
                  {t("empty")}
                </td>
              </tr>
            ) : (
              rows.map((r, index) => {
                const said = problems.get(r.id) ?? [];
                return (
                  <Fragment key={r.id}>
                    <tr>
                      {columns.map((c) => (
                        <td key={c.key} className="px-2 py-1">
                          {c.options ? (
                            <SimpleSelect
                              value={String(r[c.key] ?? "")}
                              onChange={(v) => update(r.id, { [c.key]: v } as Partial<T>)}
                              options={c.options}
                              allowEmpty={!c.noEmpty}
                              size="sm"
                              className="min-w-32"
                              aria-label={`${c.label} ${index + 1}`}
                            />
                          ) : (
                            <Input
                              type={c.type ?? "text"}
                              value={
                                r[c.key] === undefined || r[c.key] === null ? "" : String(r[c.key])
                              }
                              onChange={(e) =>
                                update(r.id, {
                                  [c.key]:
                                    c.type === "number"
                                      ? e.target.value === ""
                                        ? undefined
                                        : Number(e.target.value)
                                      : e.target.value,
                                } as Partial<T>)
                              }
                              className="h-8 min-w-32 text-sm"
                              aria-label={`${c.label} ${index + 1}`}
                              aria-invalid={said.length > 0}
                              {...(c.range ? { min: c.range[0], max: c.range[1], step: 1 } : {})}
                            />
                          )}
                        </td>
                      ))}
                      <td className="px-2 py-1">
                        <div className="flex items-center justify-end gap-1">
                          {extra
                            ? extra(r, valid && !saving ? saveRow(r.id) : undefined, dirty)
                            : null}
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            data-remove-row
                            onClick={() => remove(r, index)}
                            aria-label={`${tc("remove")} ${(r.name ?? "").trim() || index + 1}`}
                          >
                            <X />
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {said.length ? (
                      <tr>
                        <td colSpan={width} className="text-destructive px-3 pb-2 text-xs">
                          {said.join(" ")}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {notes.length ? (
        <ul className="text-muted-foreground space-y-0.5 text-xs">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRows((rs) => [...rs, { id: newId(), ...blank() } as T])}
        >
          <Plus data-icon="inline-start" /> {t("add")}
        </Button>
        <div className="flex items-center gap-3">
          <StillWaiting busy={saving} />
          {stale ? (
            <Button variant="outline" size="sm" onClick={() => guard(reload, { discard: true })}>
              {t("reload")}
            </Button>
          ) : null}
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={!dirty || !valid || saving}
            onClick={() => void submit()}
          >
            {saving ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {tc("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
