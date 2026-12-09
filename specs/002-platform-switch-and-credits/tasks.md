---
description: "Task list for the platform switch and the credits refusal"
---

# Tasks: Platform Switch and Credits

**Input**: Design documents from `specs/002-platform-switch-and-credits/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R13), data-model.md,
contracts/credits-and-switch.md, quickstart.md; constitution 7.1.0

**Tests**: Required. One journey test per ID (21), written before its implementation and failing
first; ≥ 95 % lines on the pure modules a task touches (constitution VI).

**Open question**: FR-020 (SDK 4.2.1 here or apart). Phase 8 runs only on "in this feature".
**For the maintainer to confirm**: the constitution IV reading behind FR-012 (spec); T016 changes
if it is overturned.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 … US5 of spec.md

## Conventions

As spec 001's tasks: paths from the repository root; every new string an `en` key; a pure module
gets `__tests__/` cases and a `vitest.config.ts` `coverage.include` entry; journeys titled
`"<ID> · …"`, opened with `open()` and checked with `expectAccessible` and
`expectNoSidewaysScroll` (`e2e/helpers.ts`); a refusal is a `page.route` answer of the platform's
402 shape and a busy tab a `holdBack` request (research R10), never a direct call. The maintainer
commits.

---

## Phase 1: Setup

- [ ] T001 Read `specs/002-platform-switch-and-credits/` and spec 001's SHELL-29, SHELL-30, SHELL-33, SHELL-38, AUTH-16, AUTH-18 and HOUSE-03 to HOUSE-06 before starting

---

## Phase 2: Foundational (Blocking Prerequisites)

- [ ] T002 Make `e2e/gate.mjs` read journeys from every `specs/*/spec.md` (each spec's `qa/` beside it), fail on an ID used by two specs, and name the spec in each error; extend its unit test in `__tests__/` and keep `e2e/gate.mjs` at ≥ 95 % lines, per FR-021, research R9
- [ ] T003 [P] Create `lib/iblai/credits.ts` — `creditsBody` (spread or `{ body }`), `isCreditsRefusal` (not `has_access`, `item_type`, `pricing`, `fee_required`), `isRepeat(now, last, 1000)`, `currentPlanKey(billing, main)` (null on a failed read) — with `__tests__/credits.test.ts` and a coverage entry, per data-model.md, FR-015, FR-017
- [ ] T004 [P] Create `lib/iblai/follow-switch.ts` — `switchTarget(key, newValue, storedTenant, routeTenant)` and `requestsInFlight(state)` over the `sisApi`, `lmsApi` and `studioApi` slices' pending queries and mutations — with `__tests__/follow-switch.test.ts` and a coverage entry, per data-model.md, FR-005 to FR-007
- [ ] T005 [P] Create `store/upgrade-reason.ts` — the `upgradeReason` slice (`"sample" | "credits" | "admin" | null`, cleared with the flag) and `openUpgrade(dispatch, reason)` — and add it to `store/iblai-store.ts`, per FR-016, research R6, data-model.md

**Checkpoint**: `pnpm e2e:gate` accepts an ID from this spec; the pure rules are covered.

---

## Phase 3: User Story 1 - Switch to another platform (Priority: P1) 🎯 MVP

**Goal**: Organizations for everyone, asking first; every tab lands on the chosen platform, a busy one once idle; stale writes refused loudly; a member's row opens nothing.

**Independent Test**: quickstart.md SWITCH rows.

### Tests for User Story 1

- [ ] T006 [US1] Write `e2e/journeys/switch.journey.spec.ts` with SWITCH-01 to SWITCH-08: SWITCH-03 to SWITCH-07 open a second page in the same context; SWITCH-04 expects the idle tab on the new home within 2 s and picks the current platform once to see nothing move; SWITCH-05 holds a read back (`holdBack`) and, separately, types in a Record, expects the bar, then releases the read (or clears the change) and expects the tab to go; SWITCH-06 tries a Save in the held tab and expects nothing sent and the switched words; SWITCH-02, SWITCH-04 to SWITCH-06 and SWITCH-08 fail on the current code

### Implementation for User Story 1

- [ ] T007 [P] [US1] Add `openOrganizationChooser(tenantKey)` to `lib/iblai/auth-utils.ts` (`openTenantSwitcher({ authUrl, tenant, popup: true })`), per research R3
- [ ] T008 [US1] In `components/sis/user-menu.tsx`, leave `showOrganizationsLink` at its default (everyone), pass `onOrganizationsClick={() => guard(() => openOrganizationChooser(tenantKey))}`, `enableRbac` and `rbacPermissions={{}}`, per FR-001, FR-002, FR-004, research R3, R4 (SWITCH-01, SWITCH-02, SWITCH-08)
- [ ] T009 [US1] Create `hooks/use-follow-tenant-switch.ts` — a `storage` listener that, when `switchTarget` names a platform, leaves through `forcedLeave({ kind: "platform", platform: <its name or key> }, …)` to `tenantHref(platform)` — and call it in `providers/iblai-providers.tsx` beside `useTenantSwitchSync`, per FR-005, FR-006 (SWITCH-04, SWITCH-07)
- [ ] T010 [US1] In `components/sis/unsaved-changes.tsx`, make the forced-leave hold also hold while `requestsInFlight` is above 0, re-check when a request settles or the unsaved set changes, and run `go` once idle; split `shell.leave.switched` in `messages/en.json` so the bar reads "You switched to {platform} in another tab." and adds the unsaved-changes sentence only when there are some; keep "Go to {platform}" and T179's read-only page, per FR-007, research R2 (SWITCH-05)
- [ ] T011 [US1] In `lib/sis/base-query.ts`, compare the URL's platform with `readStoredTenantKey()` instead of `readCurrentTenantKey()` and return `{ status: "SWITCHED", platform }` without sending; add the switched words ("You switched to {platform} in another tab. This wasn't saved." for a write) to `failureText` in `lib/sis/errors.ts` and `messages/en.json`; extend `__tests__/` for `errors.ts` and `tenant.ts`, per FR-008, research R13 (SWITCH-06)

**Checkpoint**: SWITCH-01 to SWITCH-08 pass; AUTH-16, AUTH-18 and SHELL-38 still pass.

---

## Phase 4: User Story 2 - An administrator's platform runs out of credits (Priority: P1)

**Goal**: every credits refusal reaches one handler; an administrator, in either mode, gets the change-mode dialog on the page.

**Independent Test**: quickstart.md CREDIT-01 to CREDIT-05.

### Tests for User Story 2

- [ ] T012 [US2] Write `e2e/journeys/credits.journey.spec.ts` with CREDIT-01 to CREDIT-05 (the admin account; CREDIT-05 in User mode via `setAdminMode`; billing info real on a plan or simulated as SHELL-13's journey does, and failed for CREDIT-03's second case); all fail on the current code

### Implementation for User Story 2

- [ ] T013 [US2] In `providers/iblai-providers.tsx`, add `402` to `initializeDataLayer`'s handler map, dispatching `creditsexhausted` for a credits refusal (`creditsBody`, `isCreditsRefusal`), and wrap the tree in `SubscriptionConfigProvider` with `stripeEnabled: true`, `supportEmail: config.supportEmail()` and `openBillingTab: () => openUpgrade(dispatch, "admin")` (no `mainTenantKey`), per FR-010, research R5–R7, contracts
- [ ] T014 [US2] In `lib/sis/base-query.ts`, dispatch `creditsexhausted` for a credits 402 and still return it as the call's error; send the sample school's write through `openUpgrade(dispatch, "sample")`, per FR-010, FR-014, FR-016, contracts
- [ ] T015 [US2] Create `components/house/credits-dialogs.tsx`: the `creditsexhausted` listener (sets `"credits"`, calls `handle402Error` unless `isRepeat`); for reason `"admin"` the change-mode `UpgradePackageModal` (`currentPlanKey` from `useGetAccountBillingInfoQuery`, `onPlanChanged` refetching it, `onAddCredits` closing and calling `useAccountSheet().openTab("billing")`); for `"credits"` or no reason the four-card picker; `mainPlatformKey` from `useSubscriptionConfig()`; mount it once inside `AccountSheetProvider` and `AdminModeProvider` in `app/platform/[tenantKey]/layout.tsx`, per FR-011, FR-016, research R6
- [ ] T016 [US2] In `components/house/credits-dialogs.tsx`, keep User mode when the dialog opens and make Add One-Time Credits call `setAdminMode(true)` before `openTab("billing")` when Admin mode is off, per FR-012, research R12 (CREDIT-05)
- [ ] T017 [P] [US2] Add the credits words to `failureText` in `lib/sis/errors.ts` (status 402 with a credits body → `words.credits`), the `en` key "Your platform has run out of credits." in `messages/en.json`, pass it from every `failureText` caller, and hide Try Again for it in `components/sis/load-error.tsx`; extend `__tests__/` for `errors.ts`, per FR-014, research R8 (CREDIT-04)

**Checkpoint**: CREDIT-01 to CREDIT-05 pass.

---

## Phase 5: User Story 3 - A member's platform runs out of credits (Priority: P2)

- [ ] T018 [US3] Add CREDIT-06 and CREDIT-07 to `e2e/journeys/credits.journey.spec.ts` (the member account; CREDIT-07 with a `pricing_table` body, and an advertising platform simulated by `is_advertising: true` on the session's current platform, which the shared rule reads through `useCurrentTenant`; first confirm which answer `TenantProvider` copies that flag from, and simulate that one); they fail before T019
- [ ] T019 [US3] Render `ContactAdminModal` from `openContactAdminModal` in `components/house/credits-dialogs.tsx`, closed by `setOpenContactAdminModal(false)`, per FR-013

---

## Phase 6: User Story 4 - A free-trial person runs out (Priority: P2)

- [ ] T020 [US4] Add CREDIT-08 and CREDIT-09 to `e2e/journeys/credits.journey.spec.ts` (the community-only account on `main`; CREDIT-08 refuses the bell's read, a shared component's, since the sample school sends nothing, and expects the four-card picker; CREDIT-09 makes a sample-school write and expects the sample school's dialog; both count exactly one dialog); CREDIT-09 fails until T021
- [ ] T021 [US4] Make `components/house/upgrade-modal.tsx` render only for reason `"sample"`, route `useOpenUpgrade` and `useUpgradeInstead` through `openUpgrade(dispatch, "sample")`, and replace the direct `setOpenPricingModal(true)` in `components/sis/app-sidebar.tsx` and `components/house/sample-notice.tsx` with it; its importers (`app/platform/[tenantKey]/students/page.tsx`, `app/platform/[tenantKey]/staff/page.tsx`) keep their imports; HOUSE-03 to HOUSE-06 still pass, per FR-016, research R6

---

## Phase 7: User Story 5 - One refusal, one answer (Priority: P3)

- [ ] T022 [US5] Add CREDIT-10 to CREDIT-13 to `e2e/journeys/credits.journey.spec.ts` (every read of home refused at once; an item paywall's and an application fee's 402; a refusal while the AUTH-16 bar shows, expecting the bar above the dialog and its button working; 320 px with axe on the picker, the change-mode dialog and the contact notice), per FR-015, FR-017 to FR-019
- [ ] T023 [US5] If CREDIT-12 fails, raise the forced-leave bar above the shared dialogs' layer in `components/sis/unsaved-changes.tsx`, per FR-018

---

## Phase 8: SDK 4.2.1 (only if FR-020 is answered "in this feature")

- [ ] T024 Move `@iblai/iblai-js` to 4.2.1 exactly in `package.json` and `pnpm-lock.yaml` (one copy of each `@iblai/*`), per FR-020, research R11
- [ ] T025 Change "Free" to "Starter" where HOUSE-06's and SHELL-13's tests and spec 001's journey text name the $0 plan (`e2e/journeys/house.journey.spec.ts`, `e2e/journeys/shell.journey.spec.ts`, `specs/001-port-existing-sis/spec.md`)
- [ ] T026 Re-run every journey of both specs against the release build (constitution VI)

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T027 [P] In `specs/001-port-existing-sis/spec.md`, point SHELL-30, SHELL-33, SHELL-38 and AUTH-18 at this feature's journeys (AUTH-18: a tab now follows at once, SWITCH-04 and SWITCH-05), and in `specs/001-port-existing-sis/tasks.md` note under T137 that Organizations' question lands in T008
- [ ] T028 [P] Update the comments that describe the old behaviour (`lib/sis/base-query.ts`'s header, `components/house/upgrade-modal.tsx`'s "a 402 that carries a pricing table", `components/house/credit-badge.tsx`'s "Manage Billing"), one line each
- [ ] T029 Run the six gates and `pnpm e2e:gate`, then both specs' journeys against the release build on the throwaway platform, and name the run (build, browser, counts) in the hand-over, per constitution VI

---

## Dependencies & Execution Order

- T002 before any journey test runs through the gate; T003, T004 and T005 in parallel with it.
- US1 (T006–T011) needs T002, T004. T010 before SWITCH-05 can pass; T011 shares `lib/sis/base-query.ts` with T014 (run in that order).
- US2 (T012–T017) needs T002, T003, T005; T013 and T015 before T016.
- US3 (T018–T019) and US4 (T020–T021) need T015. US5 (T022–T023) needs T013–T015.
- `lib/sis/errors.ts` and `messages/en.json`: T011 before T017.
- Phase 8 only on FR-020's answer, after Phase 7 and before T029.
- T027–T029 last.

## Parallel Example

```text
T002, T003, T004, T005 together; then T007 beside T012.
```

## Implementation Strategy

MVP is US1 (Phases 1–3): the switch is visible to everyone, fixes two spec-001 gaps and closes
the stale-tab write. US2 next, since administrators are the only people who can fix a refusal;
US3–US5 then prove the other roles, the reason marker and the de-duplication on the same handler.
