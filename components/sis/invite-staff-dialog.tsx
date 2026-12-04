"use client";

import { useTranslations } from "next-intl";
import { InviteUserContent } from "@iblai/iblai-js/web-containers";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** The SDK's invitation, saying the invitee joins as a member and becomes an admin on their staff page (D-105). */
export function InviteStaffDialog({
  open,
  onClose,
  tenant,
}: {
  open: boolean;
  onClose: () => void;
  tenant: string;
}) {
  const t = useTranslations("staff");
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] w-[95vw] overflow-y-auto sm:max-w-3xl">
        <InviteUserContent
          tenant={tenant}
          renderHeader={({ title, description }) => (
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {description} {t("inviteNote")}
              </DialogDescription>
            </DialogHeader>
          )}
        />
      </DialogContent>
    </Dialog>
  );
}
