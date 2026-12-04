"use client";

import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { UpgradePackageModal } from "@iblai/iblai-js/web-containers";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import config from "@/lib/iblai/config";
import {
  createOrganizationUrl,
  loginReturnUrl,
  mainOrg,
  readUserEmail,
} from "@/lib/iblai/house-journeys";

type State = { subscription?: { openPricingModal?: boolean } };

/**
 * The SDK's "Upgrade for free" dialog — the $0 checkout that gives a user on
 * the community organization one of their own. Opened by any trial-gated
 * click (`setOpenPricingModal(true)`) and by a 402 that carries a pricing
 * table; the platform returns them into this app on the new organization.
 * Mount once in the platform layout.
 */
export function UpgradeModal({ org, app = "mentor" }: { org: string; app?: string }) {
  const dispatch = useDispatch();
  const open = useSelector((state: State) => !!state.subscription?.openPricingModal);
  if (!open) return null;
  return (
    <UpgradePackageModal
      open
      onClose={() => dispatch(setOpenPricingModal(false))}
      redirectUrl={loginReturnUrl(config.appUrl(), app)}
      checkoutUrl={createOrganizationUrl(config.appUrl(), readUserEmail(), app)}
      sourcePlatformKey={org}
      mainPlatformKey={mainOrg()}
      currentUserEmail={readUserEmail()}
    />
  );
}

/** Opens the upgrade dialog: what an invitation is on the sample school (D-21). */
export function useOpenUpgrade() {
  const dispatch = useDispatch();
  return () => dispatch(setOpenPricingModal(true));
}

/** While `asked`, opens the upgrade dialog instead and clears what asked (an address flag). */
export function useUpgradeInstead(asked: boolean, clear: () => void) {
  const upgrade = useOpenUpgrade();
  useEffect(() => {
    if (!asked) return;
    upgrade();
    clear();
  });
}
