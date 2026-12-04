"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { StillWaiting } from "@/components/sis/still-waiting";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChanges } from "@/components/sis/unsaved-changes";
import { useSession } from "@/hooks/use-session";
import { useToastError } from "@/hooks/use-toast-error";
import { sisApi, useCreateUserGroupMutation, useUpdateUserGroupMutation } from "@/lib/sis/api";
import { nameTaken } from "@/lib/sis/groups";
import type { IblaiAppDispatch } from "@/store/iblai-store";
import type { UserGroup } from "@/lib/sis/types";

/** Create a group, or rename one when `group` is given. */
export function GroupDialog({
  open,
  onOpenChange,
  onCreated,
  group,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the new group, closing the dialog. */
  onCreated?: (id: number) => void;
  group?: UserGroup;
}) {
  const t = useTranslations("groups.dialog");
  const tc = useTranslations("common");
  const { tenantKey } = useSession();
  const toastError = useToastError();
  const dispatch = useDispatch<IblaiAppDispatch>();
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  // Edit opens on the stored values each time; New keeps what was typed (D-15, GRP-09).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && group) {
      setName(group.name);
      setDescription(group.description ?? "");
    }
  }
  useUnsavedChanges(
    open && (name !== (group?.name ?? "") || description !== (group?.description ?? "")),
  );
  const [create, createState] = useCreateUserGroupMutation();
  const [update, updateState] = useUpdateUserGroupMutation();
  const [checking, setChecking] = useState(false);
  const busy = checking || createState.isLoading || updateState.isLoading;

  const submit = async () => {
    if (!name.trim() || busy) return;
    setChecking(true);
    try {
      // A name another group has is refused before anything is sent (D-114).
      const found = await dispatch(
        sisApi.endpoints.userGroups.initiate(
          { platformKey: tenantKey, name: name.trim(), page_size: 100 },
          { forceRefetch: true, subscribe: false },
        ),
      ).unwrap();
      if (nameTaken(found.results, name, group?.id)) {
        toast.error(t("taken", { name: name.trim() }));
        return;
      }
      if (group) {
        await update({
          id: group.id,
          body: { name: name.trim(), description: description.trim() },
        }).unwrap();
        toast.success(t("updated"));
        onOpenChange(false);
      } else {
        const created = await create({
          platform_key: tenantKey,
          name: name.trim(),
          description: description.trim(),
        }).unwrap();
        toast.success(t("created", { name: created.name }));
        onCreated?.(created.id);
      }
    } catch (err) {
      // Only a new group may have been made unseen; a rename shows on the page (ERR-04).
      toastError(err, { unseen: !group });
    } finally {
      setChecking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{group ? t("editTitle") : t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="group-name">{tc("name")}</Label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
              maxLength={255}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="group-description">{tc("description")}</Label>
            <Input
              id="group-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <StillWaiting busy={busy} />
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" className="ibl-button-primary" disabled={!name.trim() || busy}>
              {busy ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {group ? tc("save") : tc("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
