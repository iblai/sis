"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/sis/simple-select";
import { MetadataConflictError } from "@/hooks/use-sis-metadata";
import { useToastError } from "@/hooks/use-toast-error";
import { newId } from "@/lib/sis/metadata";

export interface Column<T> {
  key: keyof T & string;
  label: string;
  type?: "text" | "date" | "time" | "number";
  /** A select instead of an input. */
  options?: { value: string; label: string }[];
  required?: boolean;
  width?: string;
  /** A number column's smallest and largest whole number. */
  range?: [number, number];
}

/**
 * A table of metadata rows with inline inputs: add, remove, save the list
 * whole. `save` throws `MetadataConflictError` when the list changed under
 * the form; the toast says so and the page's refetch brings the new rows.
 */
export function ListEditor<T extends { id: string }>({
  rows: initial,
  columns,
  blank,
  save,
  description,
  extra,
  rowError,
  onRemove,
}: {
  rows: T[];
  columns: Column<T>[];
  blank: () => Omit<T, "id">;
  save: (rows: T[], base: T[]) => Promise<void>;
  description?: string;
  /** Extra cells per row; `save` stores the list with `patch` on the row, absent while it cannot. */
  extra?: (row: T, save?: (patch: Partial<T>) => Promise<boolean>) => React.ReactNode;
  /** Why a row cannot be saved, or null. */
  rowError?: (row: T) => string | null;
  /** What removing a row affects: `block` refuses the removal, otherwise the note goes with it. */
  onRemove?: (row: T) => { message: string; block?: boolean } | null;
}) {
  const t = useTranslations("setup.editor");
  const tc = useTranslations("common");
  const toastError = useToastError();
  const [rows, setRows] = useState<T[]>(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const update = (id: string, patch: Partial<T>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const outOfRange = (c: Column<T>, v: unknown) =>
    !!c.range &&
    v !== undefined &&
    v !== null &&
    !(Number.isInteger(v) && (v as number) >= c.range[0] && (v as number) <= c.range[1]);
  const problem =
    rows
      .map((r) => {
        const c = columns.find((col) => outOfRange(col, r[col.key]));
        return c?.range
          ? t("outOfRange", { label: c.label, min: c.range[0], max: c.range[1] })
          : (rowError?.(r) ?? null);
      })
      .find(Boolean) ?? null;
  const valid =
    !problem &&
    rows.every((r) => columns.every((c) => !c.required || String(r[c.key] ?? "").trim() !== ""));
  const remove = (row: T) => {
    const note = onRemove?.(row);
    if (note?.block) return void toast.error(note.message);
    setRows((rs) => rs.filter((x) => x.id !== row.id));
    if (note) toast.message(note.message);
  };

  /** Saves `next` whole; a failure is toasted and leaves the form as it was. */
  const persist = async (next: T[]) => {
    setSaving(true);
    try {
      await save(next, initial);
      setRows(next);
      return true;
    } catch (err) {
      if (err instanceof MetadataConflictError) toast.error(t("conflict"));
      else toastError(err);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const submit = async () => {
    if (await persist(rows)) toast.success(t("saved"));
  };
  const saveRow = (id: string) => (patch: Partial<T>) =>
    persist(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-3">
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
              {extra ? <th aria-label={tc("actions")} /> : null}
              <th className="w-10" aria-label={tc("actions")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="text-muted-foreground px-3 py-6 text-center text-sm"
                >
                  {t("empty")}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  {columns.map((c) => (
                    <td key={c.key} className="px-2 py-1">
                      {c.options ? (
                        <SimpleSelect
                          value={String(r[c.key] ?? "")}
                          onChange={(v) => update(r.id, { [c.key]: v } as Partial<T>)}
                          options={c.options}
                          allowEmpty
                          size="sm"
                          className="min-w-32"
                          aria-label={c.label}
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
                          aria-label={c.label}
                          {...(c.range ? { min: c.range[0], max: c.range[1], step: 1 } : {})}
                        />
                      )}
                    </td>
                  ))}
                  {extra ? (
                    <td className="px-2 py-1">
                      {extra(r, valid && !saving ? saveRow(r.id) : undefined)}
                    </td>
                  ) : null}
                  <td className="px-2 py-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => remove(r)}
                      aria-label={tc("remove")}
                    >
                      <X />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {problem ? <p className="text-destructive text-xs">{problem}</p> : null}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRows((rs) => [...rs, { id: newId(), ...blank() } as T])}
        >
          <Plus data-icon="inline-start" /> {t("add")}
        </Button>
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
  );
}
