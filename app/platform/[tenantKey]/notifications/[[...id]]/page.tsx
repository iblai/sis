"use client";

import { useParams } from "next/navigation";
import { useSelector } from "react-redux";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { NotificationDisplay } from "@iblai/iblai-js/web-containers";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/sis/admin-mode";
import { isSampleOrg } from "@/lib/iblai/house-journeys";
import { PageHeader } from "@/components/sis/page-header";
import { useSession } from "@/hooks/use-session";

export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const params = useParams<{ id?: string[] }>();
  const notificationId = params?.id?.[0];
  const { tenantKey, username } = useSession();
  const { isAdmin, adminMode } = useAdminMode();
  const permissions = useSelector(selectRbacPermissions);
  // The sample school is the visitor's inbox alone: its alerts are the community platform's (HOUSE-05).
  const sample = isSampleOrg(tenantKey);

  return (
    <>
      <PageHeader icon={<Bell />} title={t("title")} description={t("description")} />
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Alerts and sending follow the platform's RBAC; an admin in User mode gets neither. */}
        <NotificationDisplay
          key={String(adminMode)}
          org={tenantKey}
          userId={username}
          isAdmin={adminMode && !sample}
          enableRbac
          rbacPermissions={sample || (isAdmin && !adminMode) ? {} : permissions}
          selectedNotificationId={notificationId}
          className="min-h-0 flex-1"
        />
      </div>
    </>
  );
}
