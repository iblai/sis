"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { StillWaiting } from "@/components/sis/still-waiting";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/sis/page-header";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { LoadError } from "@/components/sis/load-error";
import { NotFoundState, isNotFound } from "@/components/sis/not-found-state";
import { FieldRow } from "@/components/sis/inline-field";
import { StatusPill } from "@/components/sis/status-pill";
import { useBreadcrumbs } from "@/components/sis/breadcrumbs";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { WhereTip } from "@/components/sis/where-tip";
import { PageGate } from "@/components/sis/page-gate";
import { useSections } from "@/hooks/use-sections";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import { usePlatformUsersQuery, useSetUserLinkMutation, useUserLinksQuery } from "@/lib/sis/api";
import { useCoursesTaughtQuery } from "@/lib/sis/lms-api";
import { displayName, formatDate } from "@/lib/sis/format";

/** One staff member: the platform link (admin / staff flags) and the sections they teach. */
export default function StaffMemberPage() {
  const t = useTranslations("staff.member");
  const tn = useTranslations("nav");
  const locale = useLocale();
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username);
  const { tenantKey, username: me, href } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const links = useUserLinksQuery({ platformKey: tenantKey, username });
  const link = links.data?.find((l) => l.key === tenantKey);
  // The link carries no name; the directory row does.
  const directory = usePlatformUsersQuery({
    platformKey: tenantKey,
    query: username,
    page_size: 5,
  });
  const member = directory.data?.results.find((u) => u.username === username);
  const [setLink, linkState] = useSetUserLinkMutation();
  const [showSections, setShowSections] = useState(false);
  const [confirmAdmin, setConfirmAdmin] = useState(false);
  const sections = useSections({ skip: !showSections });
  const taught = useCoursesTaughtQuery(
    { courseIds: sections.rows.map((r) => r.course.id), username },
    { skip: !showSections || sections.isLoading || !!sections.error },
  );
  const name = displayName(member ?? link ?? { username });
  const base = href(`/staff/${encodeURIComponent(username)}`);
  useBreadcrumbs([
    { label: tn("staff"), href: href("/staff") },
    { label: name, href: base },
  ]);

  const toggleAdmin = async () => {
    if (!link) return;
    try {
      await setLink({
        user_id: link.user_id,
        platform_key: tenantKey,
        is_admin: !link.is_admin,
      }).unwrap();
      toast.success(link.is_admin ? t("adminRemoved") : t("adminGranted"));
    } catch (err) {
      toastError(err);
    }
  };

  if (isNotFound(links.error) || (links.data && !link)) {
    return (
      <NotFoundState
        icon={<UserCog />}
        title={t("notFound")}
        list={{ href: href("/staff"), label: tn("staff") }}
      />
    );
  }
  if (links.error) {
    return (
      <>
        <PageHeader icon={<UserCog />} title={username} />
        <LoadError error={links.error} className="m-4 md:m-6" />
      </>
    );
  }

  return (
    <PageGate loading={links.isLoading || directory.isLoading}>
      <PageHeader
        where="staffMember"
        icon={<UserCog />}
        title={name}
        tabTitle={links.isLoading || directory.isLoading ? tn("staff") : undefined}
        description={link?.email ?? username}
        actions={
          isLiveAdmin && link && username !== me ? (
            <>
              <StillWaiting busy={linkState.isLoading} />
              <Button
                variant="outline"
                size="sm"
                disabled={linkState.isLoading}
                onClick={() => setConfirmAdmin(true)}
              >
                {linkState.isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
                {link.is_admin ? t("removeAdmin") : t("makeAdmin")}
              </Button>
            </>
          ) : null
        }
      />
      {link ? (
        <ConfirmDialog
          open={confirmAdmin}
          onOpenChange={setConfirmAdmin}
          title={t(link.is_admin ? "confirmRemoveAdmin" : "confirmMakeAdmin", { name })}
          description={link.is_admin ? t("roleRemoveBody") : t("adminHint")}
          confirmLabel={t(link.is_admin ? "removeAdmin" : "makeAdmin")}
          destructive={!!link.is_admin}
          loading={linkState.isLoading}
          onConfirm={() => {
            setConfirmAdmin(false);
            void toggleAdmin();
          }}
        />
      ) : null}
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
            <h2 className="text-sm font-semibold text-gray-900">{t("roles")}</h2>
            <dl className="mt-2">
              <FieldRow label={t("admin")} hint={t("adminHint")}>
                <StatusPill
                  label={link?.is_admin ? t("yes") : t("no")}
                  tone={link?.is_admin ? "ok" : "muted"}
                />
              </FieldRow>
              <FieldRow label={t("teacher")} hint={t("teacherHint")}>
                <StatusPill
                  label={link?.is_staff ? t("yes") : t("no")}
                  tone={link?.is_staff ? "ok" : "muted"}
                />
              </FieldRow>
              <FieldRow label={t("active")}>
                <StatusPill
                  label={link?.active === false ? t("no") : t("yes")}
                  tone={link?.active === false ? "muted" : "ok"}
                />
              </FieldRow>
              <FieldRow label={t("joined")}>{formatDate(link?.added_on, locale)}</FieldRow>
            </dl>
            {isLiveAdmin ? (
              <>
                <p className="text-muted-foreground mt-3 text-xs">{t("v1Note")}</p>
                <p className="text-muted-foreground mt-1 text-xs">{t("teacherUnavailable")}</p>
              </>
            ) : null}
          </section>
          <section className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
            <h2 className="flex items-center gap-1 text-sm font-semibold text-gray-900">
              <span>{t("sectionsTaught")}</span>
              <WhereTip k="taught" />
            </h2>
            <p className="text-muted-foreground mt-1 text-xs">{t("sectionsHint")}</p>
            {!showSections ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setShowSections(true)}
              >
                <BookOpen data-icon="inline-start" /> {t("checkSections")}
              </Button>
            ) : (
              <PageGate inline loading={sections.isLoading || taught.isLoading}>
                {sections.error || taught.error ? (
                  <LoadError error={sections.error ?? taught.error} className="mt-2" />
                ) : !taught.data?.length ? (
                  <p className="text-muted-foreground mt-2 text-sm">{t("noCoursesTaught")}</p>
                ) : (
                  <ul className="mt-2 divide-y divide-gray-100 text-sm">
                    {taught.data.map(({ courseId, role }) => (
                      <li key={courseId} className="flex items-center justify-between gap-2 py-2">
                        <Link
                          href={href(`/courses/${encodeURIComponent(courseId)}`)}
                          className="font-medium text-gray-900 hover:underline"
                        >
                          {sections.byCourseId.get(courseId)?.course.name ?? courseId}
                        </Link>
                        <span className="text-muted-foreground text-xs">
                          {role === "instructor" ? t("courseInstructor") : t("courseStaff")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </PageGate>
            )}
          </section>
        </div>
      </div>
    </PageGate>
  );
}
