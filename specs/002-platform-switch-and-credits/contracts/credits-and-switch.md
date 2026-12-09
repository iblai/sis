# Contract: Credits Refusal and Platform Switch

The SIS exposes no API. These are the in-page contracts its parts keep with each other and with the
shared components, so each side can be tested alone.

## `creditsexhausted` DOM event

- **Dispatched on** `document` by: the data layer's `402` handler (`providers/iblai-providers.tsx`)
  and the SIS base query (`lib/sis/base-query.ts`), only for a credits refusal (`isCreditsRefusal`).
- **`detail`**: `{ type: "credits.exhausted", error?, message?, pricing_table? }` — vibe-starter's
  frame, so an `<agent-ai>` embed could feed the same listener later.
- **Listened to** once, by `components/house/credits-dialogs.tsx`, which sets
  `upgradeReason = "credits"` and calls `handle402Error({ error, message, pricing_table })` unless
  `isRepeat` (within 1 000 ms of the last).

## `handle402Error` outcomes the SIS renders

| Who (shared rule) | What the rule calls | Reason | SIS renders |
| ----------------- | ------------------- | ------ | ----------- |
| `is_admin` on the current platform (Admin or User mode) | `openBillingTab()` → `upgradeReason = "admin"`, `setOpenPricingModal(true)` | `admin` | `UpgradePackageModal`, change mode when `currentPlanKey` is set |
| Trial on `main`, advertising member, or `pricing_table` | `setOpenPricingModal(true)` | `credits` | `UpgradePackageModal`, four-card "Choose Your Plan" |
| Everyone else | `setOpenContactAdminModal(true)` | — | `ContactAdminModal` |

Refusal dialog props: `open`, `onClose` (clears the flag and the reason), `redirectUrl =
loginReturnUrl(config.appUrl(), config.iblPlatform())`, `sourcePlatformKey = tenantKey`,
`mainPlatformKey = useSubscriptionConfig().mainTenantKey`, `currentUserEmail`; for `admin` also
`currentPlanKey`, `onPlanChanged` (refetch billing info) and `onAddCredits` (close; Admin mode on
if off; `openTab("billing")`). No `checkoutUrl`.

## Sample-school dialog

`components/house/upgrade-modal.tsx` renders only for `upgradeReason === "sample"`, with its props
of spec 001 (HOUSE-06). Every sample entry opens it through `openUpgrade(dispatch, "sample")`;
none dispatches `setOpenPricingModal` directly.

## The failed call's own result

- A credits refusal is still returned as the call's error (`status: 402`, `data` the body), so the
  caller's `failureText` gives the credits words (FR-014).
- A call from a tab whose URL names another platform than `readStoredTenantKey()` is not sent and
  returns `{ status: "SWITCHED", platform }`; `failureText` gives the switched words (FR-008).

## Switch signal

- **Organizations**: shown by the shared menu's default; `onOrganizationsClick = () => guard(() =>
  openOrganizationChooser(tenantKey))`; `openOrganizationChooser` = `openTenantSwitcher({ authUrl:
  config.authUrl(), tenant, popup: true })`.
- **Follow**: a `storage` event where `switchTarget(…)` returns a platform → `forcedLeave({ kind:
  "platform", platform: <its name or key> }, () => location.assign(tenantHref(platform)))`; the
  hold keeps the tab while it is not idle and runs `go` when it becomes idle.
