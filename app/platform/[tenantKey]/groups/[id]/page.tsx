"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Megaphone, Pencil, Plus, Trash2, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { StillWaiting } from "@/components/sis/still-waiting";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/sis/page-header";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { EmptyState } from "@/components/sis/empty-state";
import { LoadError } from "@/components/sis/load-error";
import { NotFoundState, isNotFound } from "@/components/sis/not-found-state";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { UserPicker } from "@/components/sis/user-picker";
import { useBreadcrumbs } from "@/components/sis/breadcrumbs";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { GroupDialog } from "@/components/sis/groups/group-dialog";
import { PageGate } from "@/components/sis/page-gate";
import { useSession } from "@/hooks/use-session";
import { useSisMetadata } from "@/hooks/use-sis-metadata";
import { useToastError } from "@/hooks/use-toast-error";
import {
  sisApi,
  useDeleteUserGroupMutation,
  useLazyPlatformUsersQuery,
  useUpdateUserGroupMutation,
  useUserGroupQuery,
} from "@/lib/sis/api";
import { blockingUserId } from "@/lib/sis/errors";
import { displayName } from "@/lib/sis/format";
import { parseNames, planAddMany } from "@/lib/sis/groups";
import type { GroupUser, PlatformUser } from "@/lib/sis/types";
import type { IblaiAppDispatch } from "@/store/iblai-store";

/** One group: its members (`users_to_set` replaces the whole list, read again before each change), Add Many, announce, delete. */
export default function GroupPage() {
  const t = useTranslations("groups.detail");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const router = useRouter();
  const { tenantKey, href } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const group = useUserGroupQuery(id, { skip: !valid });
  const missing = !valid || isNotFound(group.error);
  const [update] = useUpdateUserGroupMutation();
  const [remove, removeState] = useDeleteUserGroupMutation();
  const [search] = useLazyPlatformUsersQuery();
  const dispatch = useDispatch<IblaiAppDispatch>();
  const { meta } = useSisMetadata();
  const [picked, setPicked] = useState<PlatformUser | null>(null);
  const [bulk, setBulk] = useState("");
  // One change at a time: Add, Add All and ✕ each wait for the one in flight (D-119).
  const [busy, setBusy] = useState<"add" | "bulk" | "remove" | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // No member list means none can be written: the page offers no change (D-18).
  const membersRead = Array.isArray(group.data?.users);
  const users = group.data?.users ?? [];
  const cohortOf = meta?.gradeLevels.find((l) => l.groupId === id);
  useBreadcrumbs(
    missing
      ? [{ label: tn("groups"), href: href("/groups") }]
      : [
          { label: tn("groups"), href: href("/groups") },
          { label: group.data?.name ?? String(id), href: href(`/groups/${id}`) },
        ],
  );

  /** Reads the members again, then writes them with this admin's change only; false when it failed. */
  const change = async (
    kind: "add" | "bulk" | "remove",
    edit: (members: GroupUser[]) => number[] | null,
    message: () => string,
  ): Promise<boolean> => {
    setBusy(kind);
    let members: GroupUser[] = [];
    try {
      const fresh = await dispatch(
        sisApi.endpoints.userGroup.initiate(id, { forceRefetch: true, subscribe: false }),
      ).unwrap();
      if (!Array.isArray(fresh.users)) throw new Error(t("membersFailed"));
      members = fresh.users;
      const ids = edit(members);
      if (!ids) return true;
      await update({ id, body: { users_to_set: ids } }).unwrap();
      toast.success(message());
      return true;
    } catch (err) {
      // A member who has left the platform blocks every change: name them (D-82).
      const left = members.find((u) => u.id === blockingUserId(err));
      if (left) toast.error(t("memberLeft", { name: displayName(left) }));
      else if (err instanceof Error) toast.error(err.message);
      else toastError(err);
      return false;
    } finally {
      setBusy(null);
    }
  };
  const add = async () => {
    if (!picked) return;
    const name = displayName(picked);
    const done = await change(
      "add",
      (members) => {
        if (members.some((u) => u.id === picked.user_id)) {
          toast.message(t("alreadyAdded", { name }));
          return null;
        }
        return [...members.map((u) => u.id), picked.user_id];
      },
      () => t("added", { name }),
    );
    // The pick stays after a failure (D-16).
    if (done) setPicked(null);
  };
  const removeMember = (member: GroupUser) =>
    void change(
      "remove",
      (members) =>
        members.some((u) => u.id === member.id)
          ? members.filter((u) => u.id !== member.id).map((u) => u.id)
          : null,
      () => t("removed"),
    );
  const addBulk = async () => {
    const names = parseNames(bulk);
    if (!names.length) return;
    setBusy("bulk");
    const found: Record<string, PlatformUser[]> = {};
    try {
      for (const name of names) {
        found[name] = (
          await search({ platformKey: tenantKey, query: name, page_size: 100 }).unwrap()
        ).results;
      }
    } catch (err) {
      toastError(err);
      setBusy(null);
      return;
    }
    let plan = planAddMany(names, found, []);
    const done = await change(
      "bulk",
      (members) => {
        plan = planAddMany(
          names,
          found,
          members.map((u) => u.id),
        );
        // Nothing is saved when nobody joins (D-17).
        return plan.joins.length
          ? [...members.map((u) => u.id), ...plan.joins.map((u) => u.user_id)]
          : null;
      },
      () => t("bulkAdded", { count: plan.joins.length }),
    );
    if (!done) return;
    if (plan.already.length)
      toast.message(t("bulkAlreadyAdded", { names: plan.already.map(displayName).join(", ") }));
    if (plan.missing.length) toast.message(t("bulkMissing", { names: plan.missing.join(", ") }));
    // Only the names nobody matched stay in the box (D-98).
    setBulk(plan.missing.join("\n"));
  };
  const confirmDelete = async () => {
    try {
      await remove(id).unwrap();
      toast.success(t("deleted"));
      router.push(href("/groups"));
    } catch (err) {
      toastError(err);
    }
  };

  if (missing) {
    return (
      <NotFoundState
        icon={<UsersRound />}
        title={t("notFound")}
        list={{ href: href("/groups"), label: tn("groups") }}
      />
    );
  }

  return (
    <PageGate loading={group.isLoading}>
      <PageHeader
        where="group"
        icon={<UsersRound />}
        title={group.data?.name ?? "…"}
        tabTitle={group.data ? undefined : tn("groups")}
        count={group.data ? users.length : undefined}
        description={group.data?.description || t("description")}
        actions={
          isLiveAdmin && group.data ? (
            <>
              <Button
                variant="outline"
                size="sm"
                render={<Link href={href(`/messages?group=${id}`)} />}
              >
                <Megaphone data-icon="inline-start" /> {t("announce")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil data-icon="inline-start" /> {tc("edit")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDeleteOpen(true)}>
                <Trash2 data-icon="inline-start" /> {tc("delete")}
              </Button>
            </>
          ) : null
        }
      />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
            {group.error ? (
              <LoadError error={group.error} />
            ) : group.data && !membersRead ? (
              <LoadError
                error={null}
                title={t("membersFailed")}
                retry={() => void group.refetch()}
              />
            ) : users.length === 0 ? (
              <EmptyState
                icon={<UsersRound strokeWidth={1.75} />}
                title={t("noMembers")}
                className="border-0"
              />
            ) : (
              <ul className="divide-y divide-gray-100">
                {users.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <EntityAvatar name={displayName(u)} seed={u.username} size="sm" />
                    <Link
                      href={href(`/students/${encodeURIComponent(u.username)}`)}
                      className="min-w-0 flex-1 truncate font-medium text-gray-900 hover:underline"
                    >
                      {displayName(u)}
                    </Link>
                    <span className="text-muted-foreground hidden max-w-[50%] truncate text-xs sm:inline">
                      {u.email}
                    </span>
                    {isLiveAdmin ? (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={!!busy}
                        onClick={() => removeMember(u)}
                        aria-label={tc("remove")}
                      >
                        <X />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {/* Writes replace the whole member list: none without the list they start from. */}
          {isLiveAdmin && membersRead ? (
            <div className="space-y-4">
              <section className="space-y-2 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
                <h2 className="text-sm font-semibold text-gray-900">{t("addMember")}</h2>
                <UserPicker
                  value={picked}
                  onChange={setPicked}
                  placeholder={t("pickUser")}
                  size="sm"
                />
                <Button
                  size="sm"
                  className="ibl-button-primary"
                  disabled={!picked || !!busy}
                  onClick={() => void add()}
                >
                  <Plus data-icon="inline-start" /> {t("add")}
                </Button>
                <StillWaiting busy={busy === "add" || busy === "remove"} />
              </section>
              <section className="space-y-2 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
                <h2 className="text-sm font-semibold text-gray-900">{t("bulkTitle")}</h2>
                <p className="text-muted-foreground text-xs">{t("bulkHint")}</p>
                <Textarea
                  value={bulk}
                  onChange={(e) => setBulk(e.target.value)}
                  rows={4}
                  aria-label={t("bulkTitle")}
                  className="font-mono text-xs"
                  placeholder={"ada\ngrace@example.org"}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!bulk.trim() || !!busy}
                  onClick={() => void addBulk()}
                >
                  {busy === "bulk" ? <Spinner size="sm" className="size-4 text-current" /> : null}
                  {t("bulkAdd")}
                </Button>
                <StillWaiting busy={busy === "bulk"} />
              </section>
            </div>
          ) : null}
        </div>
      </div>
      {group.data ? (
        <GroupDialog
          key={group.data.name + (group.data.description ?? "")}
          open={editOpen}
          onOpenChange={setEditOpen}
          group={group.data}
        />
      ) : null}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("deleteTitle", { name: group.data?.name ?? "" })}
        description={
          cohortOf
            ? `${t("deleteBody")} ${t("cohortWarning", { name: cohortOf.name })}`
            : t("deleteBody")
        }
        confirmLabel={tc("delete")}
        destructive
        loading={removeState.isLoading}
        onConfirm={confirmDelete}
      />
    </PageGate>
  );
}
