# Implementation Plan: Platform Switch and Credits

**Branch**: `002-platform-switch-and-credits` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-platform-switch-and-credits/spec.md`

## Summary

Make the SIS follow a platform switch made from the avatar menu's Organizations (shown to
everyone): the tab the chooser hands a session lands on the new platform, and every other SIS tab
follows as soon as the sign-in finishes — at once when idle, after the AUTH-18 bar while it holds
unsaved changes or a running request, with any write on the old platform refused loudly. Route
every "credits exhausted" refusal (402) to the shared components' next step: the change-mode plan
dialog on the page for an administrator (in User mode too; Add One-Time Credits enters Admin mode),
the four-card "Choose Your Plan" picker for a free-trial person or a pricing-table refusal, the
contact-your-administrator notice for a member. A reason marker keeps the sample school's dialog
and the refusal's dialogs apart on the one shared store flag. Three corrections to spec 001 ride
along: Organizations asks first, a member's platform row opens nothing, and the journey gate reads
every spec. No new endpoint, no new dependency, no SDK change; the SDK upgrade to 4.2.1 stays an
open question (FR-020), planned as a conditional phase.

## Technical Context

**Language/Version**: TypeScript on Node.js with pnpm, as spec 001

**Primary Dependencies**: `@iblai/iblai-js` 4.0.2 exact (web-utils 3.2.0: `openTenantSwitcher`,
`use402ErrorCheck`, `SubscriptionConfigProvider`, `useSubscriptionConfig`, `setOpenPricingModal`,
`setOpenContactAdminModal`; web-containers 3.0.2: `UserProfileDropdown`, `UpgradePackageModal`,
`ContactAdminModal`, `CreditBalance`; data-layer 2.4.0: `initializeDataLayer`,
`useGetAccountBillingInfoQuery`), Redux Toolkit, next-intl, sonner

**Storage**: none of its own; reads the session keys the sign-in writes (`dm_token`, `tenant`)

**Testing**: Vitest on the pure modules (`lib/iblai/credits.ts`, `lib/iblai/follow-switch.ts`,
`lib/sis/errors.ts`, `lib/iblai/tenant.ts`, `e2e/gate.mjs`), Playwright journeys with axe for
SWITCH-01–08 and CREDIT-01–13, the 402 simulated on real requests (research R10)

**Target Platform**: current desktop and phone browsers; web only

**Project Type**: web application with no backend of its own

**Performance Goals**: an idle tab follows a finished switch within 2 s, a busy one within 2 s of
becoming idle (SC-001)

**Constraints**: constitution 7.1.0; English only; one dialog per reason, never two at once;
refusals within 1 s count once

**Scale/Scope**: 3 user-facing surfaces (avatar menu, the switch bar, credits dialogs), 21
journeys, about 15 files changed and 6 added

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Rule | How the plan holds it | Before research | After design |
| ---- | --------------------- | --------------- | ------------ |
| I. Looks and Behaves Like the OS | The chooser, the plan dialog and the contact notice are the SDK's, as shipped; the SIS only decides when they open and with which props (R3, R6); the dialogs' straight apostrophes, emoji and brand-blue icon go under Follow-ups; axe on every dialog (CREDIT-13) | Pass | Pass |
| II. Existing Endpoints Only | Endpoints used: the billing info (`useGetAccountBillingInfoQuery`, the badge already calls it), the pricing session and plan change inside the SDK dialog, the sign-in app's chooser; nothing new. No SIS endpoint refuses for credits today (R7): Waiting on the Platform says so | Pass | Pass |
| III. Fail Loudly, Never Fake | A refusal is shown three ways at once: the shared toast, the dialog, and the failed control's own words (FR-014, R8); a non-credits 402 keeps failing as itself (FR-015); a stale tab's write fails naming the switch, not a generic error (FR-008, R13) | Pass | Pass |
| IV. Student Records Stay Private | The UI gate mirrors the platform: the row opens organization settings only for `is_admin` (R4); an administrator in User mode gets the change-mode dialog (FR-012, answered): read as a shared component's prompt, not an SIS admin surface, with Admin mode entered only on Add One-Time Credits — listed in the spec under "For the Maintainer to Confirm", constitution not amended (R12); a stale tab's writes never reach the old platform (FR-008, R13); nothing stored by the SIS | Pass, maintainer to confirm the FR-012 reading | Pass, same |
| V. English for Now, One Vocabulary | New strings (the credits failure) are `en` keys; "platform", never "tenant"; the SDK's "organization" in its toasts and notice is a follow-up | Pass | Pass |
| VI. Done Means Proven End to End | Every journey has one test, the gate extended to count them (R9); pure modules ≥ 95 %; journeys run against the release build on the throwaway platform; the SDK upgrade, if taken, is its own phase re-running every journey (R11) | Pass | Pass |
| VII. Saves Are Exact | Unsaved changes: asked about before Organizations (FR-002), the AUTH-18 bar holds a busy tab and says before it goes (FR-007), kept on screen after a refusal (FR-014); a write in flight finishes before a followed switch | Pass | Pass |
| Platform & Stack Constraints | No dependency added; `@iblai/iblai-js` stays exact; throwaway platform for every journey but the sample school's on `main` | Pass | Pass |
| Development Workflow | Spec Kit flow; each task names its files; reuse first — vibe-starter's handler contract and the CRM's follow hook, adapted, not copied wholesale | Pass | Pass |

No violation; Complexity Tracking stays empty. Re-checked after Phase 1 (data-model.md,
contracts/, quickstart.md): unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/002-platform-switch-and-credits/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R12
├── data-model.md        # Phase 1: the refusal, the billing information, the switch signal
├── quickstart.md        # Phase 1: how to see each journey by hand and run the suite
├── contracts/
│   └── credits-and-switch.md   # the creditsexhausted event, the 402 shapes, the switch signal
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2
```

### Source Code (repository root)

```text
lib/iblai/
├── credits.ts             # NEW pure: creditsBody, isCreditsRefusal, isRepeat, currentPlanKey
├── follow-switch.ts       # NEW pure: switchTarget, requestsInFlight
├── tenant.ts              # tenantMismatch fed readStoredTenantKey (R13)
└── auth-utils.ts          # + openOrganizationChooser
lib/sis/
├── base-query.ts          # credits 402 → creditsexhausted; stale tab → SWITCHED, nothing sent; sample entry via openUpgrade
└── errors.ts              # + failureText's credits and switched words
store/
├── iblai-store.ts         # + upgradeReason slice
└── upgrade-reason.ts      # NEW: the slice and openUpgrade(dispatch, reason)
hooks/
└── use-follow-tenant-switch.ts   # NEW: storage listener → forcedLeave({ kind: "platform" })
providers/
└── iblai-providers.tsx    # + 402 in initializeDataLayer's map; SubscriptionConfigProvider; the follow hook
components/house/
├── upgrade-modal.tsx      # renders only for reason "sample"; its hooks go through openUpgrade
├── credits-dialogs.tsx    # NEW: picker / change mode by reason, ContactAdminModal, the event listener
└── sample-notice.tsx      # openUpgrade
components/sis/
├── user-menu.tsx          # onOrganizationsClick through the leave guard; enableRbac + rbacPermissions
├── unsaved-changes.tsx    # the hold also holds while a request is in flight; goes once idle; bar wording
├── app-sidebar.tsx        # footer's trial entry via openUpgrade
└── load-error.tsx         # no Try Again on a credits failure
app/platform/[tenantKey]/layout.tsx   # mount CreditsDialogs inside AccountSheetProvider
messages/en.json           # credits and switched words; shell.leave.switched split
e2e/gate.mjs               # journeys from every spec
e2e/journeys/switch.journey.spec.ts, credits.journey.spec.ts   # NEW
__tests__/credits.test.ts, follow-switch.test.ts               # NEW; errors, tenant and gate tests grow
vitest.config.ts           # coverage include + the two new modules
```

**Structure Decision**: the existing single Next.js app; new logic sits in pure `lib/iblai/`
modules (unit-tested to 95 %) with thin React wiring around them, as spec 001 does.

## Phases

1. **Gate first** (FR-021): the gate reads every spec, so the new journeys can be written failing.
2. **Platform switch** (US1): FR-001–FR-008.
3. **Credits routing and the administrator** (US2): FR-010–FR-012, FR-014–FR-016.
4. **Member, free-trial, one answer** (US3–US5): FR-013, FR-016–FR-019.
5. **SDK 4.2.1** (only if FR-020 is answered "in this feature"): bump, "Free" → "Starter" in
   HOUSE-06 and SHELL-13's tests, every journey re-run.
6. **Polish**: spec 001 cross-references (SHELL-30, SHELL-38, AUTH-18), the six gates, the named
   journey run.

## Complexity Tracking

None.
