"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { Plus, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { EmptyState } from "@/components/sis/empty-state";
import { LoadError } from "@/components/sis/load-error";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { UserPicker } from "@/components/sis/user-picker";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { WhereTip } from "@/components/sis/where-tip";
import { useGateLoading } from "@/components/sis/page-gate";
import { useGuardians } from "@/hooks/use-guardians";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import {
  sisApi,
  useAddWatcherMutation,
  useCreateWatchedGroupMutation,
  useRemoveWatcherMutation,
  useUpdateWatcherMutation,
  useWatcherEventsQuery,
} from "@/lib/sis/api";
import { displayName } from "@/lib/sis/format";
import { allEvents, eventNames, namesStudent } from "@/lib/sis/guardians";
import type { IblaiAppDispatch } from "@/store/iblai-store";
import type { PlatformUser, WatchedUser } from "@/lib/sis/types";
import { StillWaiting } from "@/components/sis/still-waiting";

/**
 * Guardians are watchers of a DM watched group that holds the student: they
 * receive copies of the learner's notifications for the events they are
 * subscribed to — every event the platform offers (D-60). A guardian must
 * already be a platform user (invite them first).
 */
export function GuardiansTab({ username, userId }: { username: string; userId?: number }) {
  const t = useTranslations("guardians");
  const { tenantKey } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const toastError = useToastError();
  const guardians = useGuardians(username);
  // The DM copies a notification only for a subscribed event: an empty list receives nothing.
  const choices = useWatcherEventsQuery(tenantKey, { skip: !isLiveAdmin });
  useGateLoading(guardians.isLoading || choices.isLoading);
  const events = allEvents(choices.data);
  const [picked, setPicked] = useState<PlatformUser | null>(null);
  const [removing, setRemoving] = useState<WatchedUser | null>(null);
  const [createGroup, createState] = useCreateWatchedGroupMutation();
  const [addWatcher, addState] = useAddWatcherMutation();
  const [updateWatcher, updateState] = useUpdateWatcherMutation();
  const [removeWatcher, removeState] = useRemoveWatcherMutation();
  const group = guardians.group;
  const watchers = group?.watchers ?? [];
  const dispatch = useDispatch<IblaiAppDispatch>();
  // The whole Add, the second look below included, so a second click sends nothing (FR-063).
  const [adding, setAdding] = useState(false);
  const busy = adding || createState.isLoading || addState.isLoading || updateState.isLoading;

  // The groups page in no fixed order, so one a first read missed is looked for again before
  // a second is made (STU-52, D-60).
  const findGroup = async () => {
    const all = await dispatch(
      sisApi.endpoints.allWatchedGroups.initiate(tenantKey, {
        forceRefetch: true,
        subscribe: false,
      }),
    ).unwrap();
    for (const row of all.filter((g) => namesStudent(g.name, username))) {
      const found = await dispatch(
        sisApi.endpoints.watchedGroup.initiate(
          { platformKey: tenantKey, id: row.id },
          { forceRefetch: true, subscribe: false },
        ),
      ).unwrap();
      if (found.watched_users.some((u) => u.username === username)) return found;
    }
    return undefined;
  };

  const add = async () => {
    if (!picked) return;
    setAdding(true);
    try {
      const target = group ?? (await findGroup());
      const existing = (target?.watchers ?? watchers).find((w) => w.id === picked.user_id);
      if (existing?.events?.length) {
        toast.error(t("already", { name: displayName(picked) }));
        return;
      }
      if (target && existing) {
        // A guardian who receives nothing is subscribed instead of added twice.
        await updateWatcher({
          platformKey: tenantKey,
          groupId: target.id,
          id: existing.id,
          events,
        }).unwrap();
      } else if (target) {
        await addWatcher({
          platformKey: tenantKey,
          groupId: target.id,
          watcher_id: picked.user_id,
          events,
        }).unwrap();
      } else {
        if (!userId) return;
        await createGroup({
          platformKey: tenantKey,
          name: t("groupName", { username }),
          watched_users: [userId],
          watchers: [{ watcher_id: picked.user_id, events }],
        }).unwrap();
      }
      toast.success(t("added"));
      setPicked(null);
    } catch (err) {
      toastError(err);
    } finally {
      setAdding(false);
    }
  };

  const remove = async () => {
    if (!group || !removing) return;
    try {
      await removeWatcher({ platformKey: tenantKey, groupId: group.id, id: removing.id }).unwrap();
      toast.success(t("removed"));
      setRemoving(null);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-xs">
        {t("hint")} <WhereTip k="guardians" />
      </p>
      {/* Without the guardians read, an add cannot know whether to join or create the group. */}
      {isLiveAdmin && !guardians.error ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
          <div className="min-w-64 flex-1">
            <UserPicker
              value={picked}
              onChange={setPicked}
              placeholder={t("pickUser")}
              exclude={[username]}
            />
          </div>
          <Button
            className="ibl-button-primary"
            disabled={!picked || busy || !userId || !events.length}
            onClick={() => void add()}
          >
            {busy ? (
              <Spinner size="sm" className="size-4 text-current" />
            ) : (
              <Plus data-icon="inline-start" />
            )}
            {t("add")}
          </Button>
          <StillWaiting busy={busy} />
          {choices.error ? (
            <p className="text-destructive w-full text-xs">{t("eventsFailed")}</p>
          ) : null}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
        {guardians.error ? (
          <LoadError error={guardians.error} />
        ) : watchers.length === 0 ? (
          <EmptyState
            icon={<UsersRound strokeWidth={1.75} />}
            title={t("none")}
            className="border-0"
          />
        ) : (
          <ul className="divide-y divide-gray-100">
            {watchers.map((w) => (
              <li key={w.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <EntityAvatar name={displayName(w)} seed={w.username} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <span className="font-medium text-gray-900">{displayName(w)}</span>
                    <span className="text-muted-foreground ml-2 text-xs">{w.email}</span>
                  </span>
                  {/* What they receive, in the platform's words (D-60). */}
                  <span className="text-muted-foreground block text-xs">
                    {w.events?.length
                      ? eventNames(w.events, choices.data).join(", ")
                      : t("noEvents")}
                  </span>
                </span>
                {isLiveAdmin ? (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={removeState.isLoading}
                    onClick={() => setRemoving(w)}
                    aria-label={t("remove")}
                  >
                    <X />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Removing asks first (D-60). */}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => (o ? null : setRemoving(null))}
        title={t("removeTitle", { name: removing ? displayName(removing) : "" })}
        description={t("removeBody")}
        confirmLabel={t("remove")}
        destructive
        loading={removeState.isLoading}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
