"use client";

import { useCallback, useMemo } from "react";
import { useSession } from "@/hooks/use-session";
import {
  useLazyPlatformMetadataQuery,
  usePlatformMetadataQuery,
  useUpdatePlatformMetadataMutation,
} from "@/lib/sis/api";
import {
  EMPTY_SIS_METADATA,
  SIS_METADATA_VERSION,
  parseSisMetadata,
  sameRows,
  type Section,
  type SisList,
  type SisMetadata,
} from "@/lib/sis/metadata";
import { samePlacement, upsertSection } from "@/lib/sis/sections";

/** Thrown by `saveList` when another admin changed the same list meanwhile. */
export class MetadataConflictError extends Error {
  constructor() {
    super("conflict");
    this.name = "MetadataConflictError";
  }
}

/**
 * The school's `sis` metadata block and the one way to write it: a list at a
 * time, written whole, after re-reading the platform metadata and refusing
 * when the list no longer matches what the form started from.
 */
// ponytail: last-writer-wins per array, compare-on-save only; move sections to a DM model when two admins edit setup at once.
export function useSisMetadata() {
  const { tenantKey } = useSession();
  const query = usePlatformMetadataQuery(tenantKey, { skip: !tenantKey });
  const [fetchLatest] = useLazyPlatformMetadataQuery();
  const [update, updateState] = useUpdatePlatformMetadataMutation();

  const parsed = useMemo(() => {
    if (!query.data) return { meta: null as SisMetadata | null, invalid: false };
    try {
      return { meta: parseSisMetadata(query.data.metadata?.sis), invalid: false };
    } catch {
      return { meta: null as SisMetadata | null, invalid: true };
    }
  }, [query.data]);

  const saveList = useCallback(
    async <K extends SisList>(list: K, rows: SisMetadata[K], base: SisMetadata[K]) => {
      const latest = await fetchLatest(tenantKey, false).unwrap();
      const current = parseSisMetadata(latest.metadata?.sis)?.[list] ?? EMPTY_SIS_METADATA[list];
      if (!sameRows(current, base)) throw new MetadataConflictError();
      await update({
        platformKey: tenantKey,
        metadata: { sis: { version: SIS_METADATA_VERSION, [list]: rows } },
      }).unwrap();
    },
    [fetchLatest, tenantKey, update],
  );

  /** One course's placement (D-124): refused only when that course's row changed since `base`,
   * then written alone into the list as re-read, so another course saved meanwhile stays. */
  const saveSection = useCallback(
    async (next: Section, base: Section | undefined) => {
      const latest = await fetchLatest(tenantKey, false).unwrap();
      const sections = parseSisMetadata(latest.metadata?.sis)?.sections ?? [];
      const now = sections.find((s) => s.courseId === next.courseId);
      if (!samePlacement(now, base)) throw new MetadataConflictError();
      await update({
        platformKey: tenantKey,
        metadata: {
          sis: { version: SIS_METADATA_VERSION, sections: upsertSection(sections, next) },
        },
      }).unwrap();
    },
    [fetchLatest, tenantKey, update],
  );

  /** School and the GPA scale, refused when either changed since `base`, what the form opened on (D-63). */
  const saveSchool = useCallback(
    async (
      school: SisMetadata["school"],
      gpaScale: Record<string, number | null> | undefined,
      base: Pick<SisMetadata, "school" | "gpaScale">,
    ) => {
      const latest = await fetchLatest(tenantKey, false).unwrap();
      const now = parseSisMetadata(latest.metadata?.sis) ?? EMPTY_SIS_METADATA;
      const same = (a: Pick<SisMetadata, "school" | "gpaScale">) =>
        JSON.stringify([a.school ?? {}, a.gpaScale ?? {}]);
      if (same(now) !== same(base)) throw new MetadataConflictError();
      await update({
        platformKey: tenantKey,
        metadata: {
          sis: { version: SIS_METADATA_VERSION, school, ...(gpaScale ? { gpaScale } : {}) },
        },
      }).unwrap();
    },
    [fetchLatest, tenantKey, update],
  );

  return {
    meta: parsed.meta,
    /** The block exists but its version is unknown. */
    invalid: parsed.invalid,
    isLoading: query.isLoading,
    error: query.error,
    /** Data has arrived: a later refetch that fails keeps the page and what was typed (AUTH-16). */
    loaded: !!query.data,
    refetch: query.refetch,
    saveList,
    saveSection,
    saveSchool,
    isSaving: updateState.isLoading,
  };
}
