# Research: Platform Switch and Credits

Each section: what was read, the decision, the alternatives. Versions are the SIS's pin unless
named: `@iblai/iblai-js` 4.0.2 (web-utils 3.2.0, web-containers 3.0.2, data-layer 2.4.0), the
SIS at `4cf1239`, the SDK tags `web-utils-v3.3.0` and `web-containers-v3.2.1` (iblai-js 4.2.1),
the CRM revamp at `67e2da9`, `iblai-dm-pro` v2 at `6f83450c0`.

## R1. What the SIS has today

- **Organizations**: `components/sis/user-menu.tsx` passes `UserProfileDropdown` no
  `onOrganizationsClick`, so the dropdown runs its default, `openTenantSwitcher({ authUrl, tenant,
  popup: true })` (SHELL-33's journey reads `action=switch-tenant` and `tenant=<platform>` from the
  chooser's address). No leave guard: `useLeaveGuard` wraps only Log Out.
- **The landing**: `app/sso-login-complete/page.tsx` → `SsoLogin` → `resolveSsoRedirectPath`
  (`lib/iblai/sso-redirect.ts`), which resets a saved `/platform/<old>` path to `/` when the session
  is for another platform; `/` is `TenantRedirect`, which sends the session to its platform. The tab
  the chooser hands a session therefore already lands on the new platform's home (SWITCH-03 holds;
  its journey is new).
- **Other tabs**: `lib/sis/base-query.ts` compares the URL's platform with `current_tenant` before
  every SIS call and, through `forcedLeave({ kind: "platform" })`, shows AUTH-18's bar and goes to
  `/`. Nothing moves an idle tab, and shared components' calls don't pass through that check.
  `useTenantSwitchSync` (web-utils) only refreshes the switch lock on a `BroadcastChannel` message.
- **Credits**: no 402 handling anywhere (`rg 402` over `lib`, `components`, `app`, `providers`
  finds none; `429` in the same files is the positive control). `initializeDataLayer` gets
  `{ 401: () => signIn() }`; no `SubscriptionConfigProvider`; the store has `subscription` and
  `topBanner` but no `appleRestriction`.
- **The house dialog**: `components/house/upgrade-modal.tsx` renders `UpgradePackageModal` from
  `state.subscription.openPricingModal` with no `currentPlanKey` (first-plan mode), no
  `checkoutUrl` (every plan, HOUSE-06), `mainPlatformKey={mainOrg()}`, `redirectUrl` the login page
  with the SIS nested. Opened by the sample school's writes (`base-query.ts`), the footer
  (`app-sidebar.tsx`), the notice (`sample-notice.tsx`) and `?invite=1`. Mounted once in
  `app/platform/[tenantKey]/layout.tsx`, outside `AccountSheetProvider`.

## R2. The chooser and the session it hands over

`openTenantSwitcher` (web-utils 3.2.0, unchanged in 3.3.0) opens `<auth>/me?action=switch-tenant
&redirect-to=<origin>&tenant=<key>&popup=1` in a named tab on the web, navigates in place in Tauri,
and posts `{ tenantSwitch: true, chooserUrl }` to the host inside an iframe. The chooser's
completion page sets `window.opener.location.href` to the SIS's `/sso-login-complete`. `SsoLogin`
(web-containers 3.0.2 `sso-login.tsx`) removes `current_tenant`, `tenants` and `visiting_tenant`,
writes every key of the payload, then `tenant` from `data.tenant`, all synchronously before its
100 ms wait; `current_tenant` is set later by `TenantProvider`.

**Decision (FR-005, FR-007; answered 2026-12-09)**: follow at once, the CRM's way
(`hooks/use-follow-tenant-switch.ts`, commits `e40b200`, `fa41be5`), held while the tab is busy:

- A `storage` event for a new `dm_token` marks a finished sign-in; this tab then reads `tenant`
  (written in the same task, so already there). When it names another platform than the URL's,
  the tab leaves through `forcedLeave({ kind: "platform", platform })`. `tenant` alone changing
  (a switch that has only started) moves nothing (SWITCH-07), nor does the platform already in use.
- `forcedLeave`'s hold (`components/sis/unsaved-changes.tsx`) holds when the page has unsaved
  changes **or** an SIS request is in flight (`requestsInFlight` over the three slices' RTK Query
  state: a query or mutation `pending`). While held, AUTH-18's bar shows "You switched to
  {platform} in another tab." — its existing key `shell.leave.switched` is split so the unsaved-changes
  sentence shows only when there are some — with "Go to {platform}", the page read-only (T179's
  behaviour). The hold re-checks whenever a request settles or the unsaved set changes and runs
  `go` once both are empty; Go runs it at once.

*Alternatives*: keep AUTH-18 lazy (rejected by the answer); follow even when busy (a running write
would land on the old platform's page, then vanish); listen on the `BroadcastChannel` (it fires
when a switch starts, not when it finishes — fa41be5's lesson).

The base query's mismatch check reads `current_tenant`, which `SsoLogin` removes and only the
landing tab's `TenantProvider` writes back: in between, a stale tab's write would go out with the
new session to the old platform's URL. R13 closes that.

## R3. Asking before Organizations (FR-002)

Web-containers 3.0.2's `handleOrganizationsClick` calls `onOrganizationsClick()` when given and
otherwise `openTenantSwitcher`. **Decision**: pass `onOrganizationsClick={() => guard(() =>
openOrganizationChooser(tenantKey))}`, where `openOrganizationChooser` in `lib/iblai/auth-utils.ts`
calls `openTenantSwitcher({ authUrl, tenant, popup: true })` — the CRM's helper without its
`SWITCH_FROM` record, which the SIS has no use for. *Alternative*: intercept the menu item's
click in the DOM (fragile, and the prop exists for this).

**Who sees it (answered 2026-12-09)**: everyone. `showOrganizationsLink` defaults to true when
`authURL` is set (web-containers 3.0.2 `user-profile-dropdown/index.tsx`), and the SIS sets
`authURL`, so the SIS passes nothing for it.

## R4. The platform row (FR-004)

`canOpenOrganizationSettings` (web-containers 3.0.2 `tenant-switch/index.tsx:13`): false on `main`;
true when the current platform's entry has `is_admin`; else `checkRbacPermission(…, enableRbac)`,
which returns **true** when `enableRbac` is false (web-utils `hoc/with-permissions.tsx:181`). The
SIS passes neither prop, so a member's row opens Account › Organization. **Decision**: pass
`enableRbac` and `rbacPermissions={{}}` — members never, administrators by `is_admin`. An
administrator in User mode still gets the row (the rule reads `is_admin` only): listed under
Follow-ups. *Alternative*: hide the row in User mode (`showTenantSwitcher` false) — loses the
platform's name, which SHELL-30 wants as a label.

## R5. How the shared components route a 402

`use402ErrorCheck().handle402Error(body)` (web-utils 3.2.0; 3.3.0 identical — `git diff
web-utils-v3.2.0 web-utils-v3.3.0 -- packages/web-utils/src/hooks/subscription-v2` is empty):
toast; framed by a host that asked → park it; Apple build without in-app purchase →
`setOpenAppleRestrictionModal`; `useIsAdmin()` (the `current_tenant` entry's `is_admin`) →
`openAdminBilling()` (`navigateToAdminBilling ?? SubscriptionConfig.openBillingTab`); a pricing
table or `useUserIsOnTrial()` (main only, one platform, not admin, billing on) or
`useUserIsOnAdvertisingTenant()` → `setOpenPricingModal(true)`; else
`setOpenContactAdminModal(true)`. `useOS().isAppleDevice` is false outside Tauri, so the SIS (web
only) never reaches the Apple branch: no `AppleRestrictionModal`, no `appleRestriction` slice.

Toasts come from `sonner`; the SIS has one `sonner@2.0.8` in its lockfile and its own `<Toaster>`,
so the SDK's toasts show.

## R6. The plan dialogs and why each opens (FR-011, FR-013, FR-016)

Following vibe-starter's decision of 2026-12-09: `openBillingTab` opens the plan dialog on the page
in change mode. `UpgradePackageModal` (web-containers 3.0.2 and 3.2.1 alike) takes
`currentPlanKey`, `onPlanChanged` and `onAddCredits`.

The sample school's entries (writes in `base-query.ts`, the footer in `app-sidebar.tsx`, the
notice in `sample-notice.tsx`, `?invite=1` through `useOpenUpgrade`/`useUpgradeInstead`) and the
shared components' `handle402Error` all set the same flag, `state.subscription.openPricingModal`.
Answered 2026-12-09: each path renders its own dialog. **Decision**:

- A **reason marker**: a small SIS slice `upgradeReason` (`"sample" | "credits" | "admin" | null`)
  in `store/iblai-store.ts`, set before the flag opens and cleared when the dialog closes. The SIS
  sets `"sample"` through one helper, `openUpgrade(dispatch, "sample")`, used by every sample-school
  entry; the credits listener sets `"credits"` before it calls `handle402Error`; `openBillingTab`
  sets `"admin"`. A flag opened with no reason (a shared component's own dispatch) counts as
  `"credits"`.
- **The sample school's dialog stays** `components/house/upgrade-modal.tsx`, the house asset name
  the sibling apps share; it renders only for `"sample"`, unchanged (HOUSE-06).
- **The refusal's dialogs** are a new `components/house/credits-dialogs.tsx`: for `"credits"`, the
  four-card "Choose Your Plan" picker (`UpgradePackageModal` without `checkoutUrl` or
  `currentPlanKey`); for `"admin"`, the same component in change mode, `currentPlanKey =
  billing.free_trial && billing.platform_key === mainTenantKey ? null : billing.plan_key ?? null`
  from `useGetAccountBillingInfoQuery({ platform_key })` (null on a failed read); `onPlanChanged`
  refetches it (the badge reads the same query); `onAddCredits` closes the dialog, turns Admin mode
  on when it is off (R12), and calls `useAccountSheet().openTab("billing")` — the SDK exports no
  `AddCreditsModal`. It also renders `ContactAdminModal` from `openContactAdminModal`, and holds
  the `creditsexhausted` listener. It mounts inside `AccountSheetProvider` and `AdminModeProvider`.
- `SubscriptionConfigProvider` in the platform shell with `stripeEnabled: true` (the badge already
  assumes billing on), `supportEmail: config.supportEmail()` and `openBillingTab` as above; no
  `mainTenantKey` (the SDK's `main`). `mainPlatformKey` is `useSubscriptionConfig().mainTenantKey`;
  `redirectUrl` stays `loginReturnUrl(config.appUrl(), config.iblPlatform())`.

*Alternatives*: one dialog for every entry (the earlier draft; the answer asks for one per path);
mount vibe-starter's handler beside `UpgradeModal` with no marker (two dialogs on one flag);
navigate the administrator to Account › Billing (the rule the decision replaces).

## R7. Where refusals come from (FR-010, FR-015, Waiting on the Platform)

`iblai-dm-pro` v2 `6f83450c0`: the billing decorators (`consume_credits`,
`consume_credits_post_response`) are used only by `ibl_ai_mentor/mentors/claw_llm_runner.py` and
`services/sandbox/billing.py`; other 402s are in agent chat, workflows, hosting, HeyGen, the
OpenAI-compatible relay, the item paywall (`billing/services/payment_access.py`) and the
application fee (`catalog_invitations/views/application/platform.py`, `"fee_required": 402`). None
is an endpoint the SIS calls (`lib/sis/api.ts` and the LMS and Studio slices). **Decision**: route
both paths anyway — the data layer's handler map (`initializeDataLayer(…, { 401, 402 })`) for the
shared components, and `makeBaseQuery` for the SIS's own — through one `creditsexhausted` DOM event
to the one handler (vibe-starter's contract), filtered by `lib/iblai/credits.ts`
(`isCreditsRefusal`: not `has_access`/`item_type`/`pricing`/`fee_required`) and de-duplicated within
1 s (one REST 402 reaches the data layer's handler twice). *Alternative*: data layer only — the
SIS's own calls would then show a 402 as a generic failure.

## R8. The failed action's own error (FR-014)

`failureText` (`lib/sis/errors.ts`) gives 403 its words and otherwise the platform's reason.
**Decision**: a `credits` word for a credits 402, `"Your platform has run out of credits."`, a new
`en` key passed by every caller of `failureText` through the shared `words` object, beside R13's
`switched` word; a failed read shows no Try Again for it (`load-error.tsx` hides the retry), a
failed write leaves its Save as it was (CREDIT-04).

## R9. The journey gate (FR-021)

`e2e/gate.mjs` hard-codes `SPEC = "specs/001-port-existing-sis/spec.md"` for journeys, QA files and
QA tags; a test named `SWITCH-01 · …` fails as "not a journey". **Decision**: read journeys from
every `specs/*/spec.md`, each spec's QA under its own `qa/`, an ID unique across specs (the gate
fails on a duplicate). `e2e/gate.mjs` is in the coverage include list: its unit test grows with it.
`e2e/run-report.ts` keeps spec 001's route contract (this feature adds no route).

## R10. Simulating a refusal (FR-022)

A journey answers one real request with a 402 of the platform's shape through `page.route`: a
shared component's read (the bell's notifications count) for the data-layer path, and a SIS read
(the school metadata) for the base-query path; the pricing-table case adds a `pricing_table`. The
administrator's change mode needs `/api/service/platforms/<key>/stripe/…` billing info; on the
throwaway platform it is real when an operator has put it on a plan, else simulated as SHELL-13's
journey does (`plan_key`, `has_payment_method`).

## R11. The SDK version (FR-020)

Between 4.0.2 and 4.2.1: web-utils 3.2.0 → 3.3.0 changes only `STRIPE_PLAN_FALLBACK_NAMES.free`
("Free" → "Starter"); web-containers 3.0.2 → 3.2.1 renames the $0 plan "Starter" in the badge,
the plan dialog and Billing (`planDisplayName`), adds `WorkspaceLoader` and Your Activity fixes, and
changes Cowork (unused here). Nothing this feature uses is new. **Default**: stay on 4.0.2 here;
the upgrade is its own change (constitution VI), whose journeys change "Free" to "Starter" in
HOUSE-06 and SHELL-13. FR-020 stays open; if the answer is "in this feature", Phase 8 (T024–T026) runs before the final journey run.

## R12. Administrator in User mode (FR-012; answered 2026-12-09)

The shared rule is `is_admin`; constitution IV makes every write and admin-only tool need Admin
mode, and D-04 gives User mode no Account. **Decision**: the same change-mode dialog as in Admin
mode, User mode kept; Add One-Time Credits turns Admin mode on (`useAdminMode().setAdminMode`),
then opens Account › Billing. The reading of IV — the dialog is a shared component's prompt, not
an SIS admin surface, and Admin mode is entered only on the explicit click — is listed in the spec
under "For the Maintainer to Confirm"; the constitution is not amended.

## R13. A stale tab's writes (FR-008)

`makeBaseQuery` (`lib/sis/base-query.ts`) compares the URL's platform with `readCurrentTenantKey()`
(`current_tenant`), empty between `SsoLogin` and the landing tab's `TenantProvider`, and on a
mismatch returns `{ status: "CUSTOM_ERROR", detail: "" }`, which callers show as their generic
fallback. **Decision**: compare with `readStoredTenantKey()` (`tenant`, written with the session,
else `current_tenant`), and return a `SWITCHED` error the callers' `failureText` words as "You
switched to {platform} in another tab. This wasn't saved." for a write and its read wording for a
read; nothing is sent. *Alternative*: rely on the follow hook alone (a write started in the gap
before the hook's event would still go out).
