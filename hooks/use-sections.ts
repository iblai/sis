"use client";

import { useMemo } from "react";
import { useAdminMode } from "@/components/sis/admin-mode";
import { useSession } from "@/hooks/use-session";
import { useSisMetadata } from "@/hooks/use-sis-metadata";
import { useCatalogCoursesQuery } from "@/lib/sis/api";
import { usePlacedCoursesQuery, useUserEnrollmentsQuery } from "@/lib/sis/lms-api";
import {
  fromCourseMetadata,
  fromEnrollment,
  fromSearchCourse,
  joinSections,
  placedUnlisted,
  sortSections,
  type SectionRow,
} from "@/lib/sis/sections";

/**
 * The caller's course runs joined with the school's section data (FR-027): for an admin, every
 * course the DM course search lists plus every course the school placed in a term (named by the
 * learning platform when the search leaves it out); for a student, or with `own`, their own
 * enrollments on this platform.
 */
export function useSections(options?: { skip?: boolean; own?: boolean }) {
  const { tenantKey, org, username } = useSession();
  const { isAdmin: admin } = useAdminMode();
  const isAdmin = admin && !options?.own;
  const skip = options?.skip;
  const courses = useCatalogCoursesQuery(tenantKey, { skip: skip || !tenantKey || !isAdmin });
  const enrollments = useUserEnrollmentsQuery(
    { username, org },
    { skip: skip || isAdmin || !username },
  );
  const metadata = useSisMetadata();
  const listed = useMemo(() => (courses.data ?? []).map(fromSearchCourse), [courses.data]);
  const unlisted = useMemo(
    () => (isAdmin && courses.data ? placedUnlisted(listed, metadata.meta) : []),
    [isAdmin, courses.data, listed, metadata.meta],
  );
  const placed = usePlacedCoursesQuery(unlisted, { skip: skip || !unlisted.length });
  const runs = useMemo(
    () =>
      isAdmin
        ? [...listed, ...unlisted.map((id) => fromCourseMetadata(id, placed.data?.[id]))]
        : (enrollments.data ?? []).filter((e) => e.is_active).map(fromEnrollment),
    [isAdmin, listed, unlisted, placed.data, enrollments.data],
  );
  const rows = useMemo<SectionRow[]>(
    () => sortSections(joinSections(runs, metadata.meta)),
    [runs, metadata.meta],
  );
  const byCourseId = useMemo(() => new Map(rows.map((r) => [r.course.id, r])), [rows]);
  // The placed courses' names arrive before the first view, so no row changes after it.
  const placedPending = unlisted.length > 0 && !placed.data && !placed.error;
  return {
    rows,
    byCourseId,
    meta: metadata.meta,
    isLoading: courses.isLoading || enrollments.isLoading || metadata.isLoading || placedPending,
    error: courses.error ?? enrollments.error ?? metadata.error ?? placed.error,
    refetch: isAdmin ? courses.refetch : enrollments.refetch,
  };
}
