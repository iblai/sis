---
description: "Task list for porting the first SIS"
---

# Tasks: Port the First SIS

**Input**: Design documents from `specs/001-port-existing-sis/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R20), data-model.md, contracts/ (routes,
platform-endpoints, journey-tests, native-shell), quickstart.md; constitution 6.0.0

**Tests**: Required. FR-050 asks for exactly one automated end-to-end test per journey ID (371),
and constitution VI for ≥ 95 % line coverage on the pure modules a change touches. Each story
writes its journey file first: journeys without a `D-nn` tag should pass on the imported code
(SC-004), and D-tagged ones fail until their task lands.

**Organization**: Tasks are grouped by user story, in spec.md's order (P1 → P4), so each story can
be implemented and proven on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, `messages/en.json` included; no dependency on an
  unfinished task)
- **[Story]**: The user story the task belongs to (US1 … US16)
- `(inferred)` after a `D-nn`: the row waits on T005's confirmation (research R8)

## Conventions

- **Paths** are from the repository root. From T001 on, the tree is the first SIS (`iblai/sis` at
  `42a9317` plus `reference/first-sis-uncommitted.diff`) refactored in place, so a named file
  exists unless the task creates it; `git -C <first-sis> show 42a9317:<path>` shows the original.
- **Copy**: every new or changed string is a key in `messages/en.json` only (constitution V, R14).
  `pnpm typecheck` fails on a missing key (`global.d.ts` types the messages from `en.json`);
  `pnpm i18n:check` fails on a banned word, an empty value, an ASCII apostrophe or a label not in
  Title Case.
- **Unit tests**: a pure module a task adds or changes gets its cases in `__tests__/` and an entry
  in `vitest.config.ts` `coverage.include` (≥ 95 % lines). Pages and components are proven by their
  journeys: a D-row's journeys fail before its task and pass after, and the gate's line reach stays
  ≥ 95 % (R3, constitution VI).
- **Sample school**: a task that adds a platform read makes `lib/sis/sample/respond.ts` answer it
  (HOUSE-02); on the community platform a write opens the upgrade dialog (FR-030).
- **Journey tests**: titled `"<ID> · <short sentence>"`; pages opened with `open()` (T013); states
  the platform can't produce simulated with T014's helpers (R4, FR-053); what a test changes
  undone, in an `afterEach` when a failure would leave it changed (FR-052); a missing precondition
  skipped by name (FR-054); phone journeys tagged `{ tag: "@phone" }`, which runs them in the
  `mobile` project (T012). `[was X]` in spec.md names the first SIS's test to start from. A journey
  that fails the accessibility or alignment check is fixed in that story. A D-81 journey holds its
  read back with T014's slow answer and expects the loading indicator, never a skeleton, until it
  answers.
- **Done per task**: the six static gates pass (quickstart §3). The maintainer commits.

---

## Phase 1: Setup (the import, research R1)

**Purpose**: Bring the first SIS over file for file and prove the bare import passes the six static
gates before anything changes.

- [ ] T001 Import `iblai/sis` at `42a9317` into the repository root with `git -C <first-sis> archive 42a9317 | tar -x -C .` (any clone or the GitHub remote), then apply `specs/001-port-existing-sis/reference/first-sis-uncommitted.diff` with `git apply` before removing anything: the diff also patches `AGENTS.md`, `TODOS.md` and the three non-English catalogs. Untracked secret and generated files (`.env.local`, `iblai.env`, `e2e/.env.development`, `playwright/`, `test-results/`, `.next/`, `node_modules/`, `.vercel/`, `tsconfig.tsbuildinfo`) never leave `git archive`; the import also overwrites this repository's `README.md`, so put its "Working from the spec" section back after the first SIS's header (`git show HEAD:README.md`)
- [ ] T002 Delete what R1 leaves out — `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `TODOS.md`, `e2e/COVERAGE.md`, `e2e/coverage.json` — plus `__tests__/e2e-coverage.test.ts`, which reads the deleted ledger (T010 replaces it), and the `e2e:coverage` script in `package.json`; keep the templates `.env.example`, `iblai.env.example` and `e2e/.env.development.example`, which the imported `.gitignore` commits on purpose
- [ ] T003 Fit the import to Spec Kit: drop the `.claude/` and `.claude/skills` lines from the imported `.gitignore` (this repository tracks `.claude/skills/speckit-*`), and add `specs/**`, `.specify/**` and `.claude/**` to `ignorePatterns` in `.oxfmtrc.json` (oxfmt formats Markdown; the first SIS ignores `CHANGELOG.md` for that reason)
- [ ] T004 Run `pnpm install --frozen-lockfile`, then `pnpm typecheck && pnpm lint && pnpm format:check && pnpm i18n:check && pnpm test:coverage && pnpm build` on the bare import, and check FR-005 with `rg -n --hidden -g '!node_modules' -g '!.git' '/home/|/Users/|C:\\Users'` (no match); a gate that fails here is fixed at its root before Phase 2

**Checkpoint**: The first SIS runs from this repository and passes every static gate.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: What every story's code and tests stand on: English only, the muted-text contrast the
accessibility check needs, the journey gate, the e2e harness, the accounts and seed, the course
list, and the inferred rows confirmed.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete; a task for an
`(inferred)` row waits for T005.

- [ ] T005 [P] Confirm on a scratch build of `42a9317` plus the snapshot, in a directory of its own and against the throwaway platform, the 17 rows marked "(inferred)" — D-05, D-07, D-18, D-23, D-29, D-31, D-37, D-38, D-39, D-46, D-48, D-49, D-50, D-60, D-71, D-74, D-75 — and the two points spec.md left for planning (a group holding someone who has left the platform, under Edge Cases; whether course-report download links open without sign-in, under Waiting on the Platform); record each result under R8 in `specs/001-port-existing-sis/research.md`. A row that doesn't reproduce is removed from spec.md by editing it in place (`/speckit-specify` would start a new feature), its journeys keep their text without the tag, and its task here goes
- [ ] T006 [P] Pin the locale to English (R14, FR-022, D-80): `i18n/request.ts` always loads `messages/en.json` and stops reading `openedx-language-preference` and `NEXT_LOCALE`; `i18n/config.ts` keeps `SUPPORTED_LOCALES = ["en"]`; `components/web-containers-locale-provider.tsx` hands the SDK components `en`; delete `components/language-preference-sync.tsx` and its mount in `app/platform/[tenantKey]/layout.tsx`, `lib/locale-cookie.ts` once nothing imports it (with its `vitest.config.ts` entry), and `messages/es.json`, `messages/fr.json`, `messages/zh.json`; update `__tests__/locale.test.ts`. The coverage thresholds are global over a fixed list, so a removal alone can turn them red: read `pnpm exec vitest run --coverage --coverage.reporter=text` and cover the lowest file, never lower a threshold
- [ ] T007 [P] Rewrite `scripts/validate-i18n.mjs` for one catalog: `messages/en.json` must exist, and the check fails on "tenant", "pupil", "section" or "class period", on an empty value (kept from the first SIS), on an ASCII apostrophe and on a label not in Title Case; drop the four-locale parity and the "identical to English" check, since `pnpm typecheck` fails on a missing key (constitution V)
- [ ] T008 [P] Raise the light theme's `--muted-foreground` in `app/iblai-styles.css` (now `#717985`, about 4.4:1 on white) to at least 4.5:1 on white and on `#f5f7fb` while it still reads as secondary (D-73, R17); muted text that an SDK component colours itself is changed in the paired SDK checkout instead (constitution I)
- [ ] T009 Turn `e2e/coverage.mjs` into the journey gate `e2e/gate.mjs` with `git mv` (R3, contracts/journey-tests.md): read the journey IDs from `specs/001-port-existing-sis/spec.md` (lines `N. **ID** — …`), every `test(` title in `e2e/journeys/**/*.spec.ts` (each must start `"<ID> · "`), the `"NAT-xx · "` checks in `scripts/shell-test*.sh` and `scripts/shell-test*.ps1`, and the routes from `app/**/page.tsx` and `app/**/route.ts`; fail on a journey with no test or more than one, a test or check naming no journey, a route no journey visits (keep `routeOf`, `namesPath` and `importsOf`), and line reach under 95 %; drop the ledger but keep the floor of six journeys per 1,000 app lines (`MIN_PER_KLOC`, the maintainer's rule of 2026-10-28), now counted in journey tests; add `"e2e:gate": "node e2e/gate.mjs"` to `package.json`
- [ ] T010 Write `__tests__/journey-gate.test.ts` on temporary fixture trees — one case per failure T009 names (a missing, duplicate or unknown ID, an unvisited route, low reach, a suite under the floor) and one passing tree — and add `e2e/gate.mjs` to `vitest.config.ts` coverage. The assertion that this repository passes its own gate joins `pnpm test` in T123, once every story has its tests; until then `pnpm e2e:gate` lists what is missing
- [ ] T011 [P] Create `e2e/run-report.ts`, a Playwright reporter printing what contracts/journey-tests.md's Run report names: the build (short commit, or "snapshot" on a dirty tree), the browser, journeys passed, skipped with each reason, failed, the duration, the page-load summary from T013's annotations (share within 10 seconds, the slowest, any over 30 — SC-009, R16), and the routes of contracts/routes.md no test opened in that project (SC-003)
- [ ] T012 Reshape `e2e/playwright.config.ts` to the runs contracts/journey-tests.md names: `setup-chromium`, `chromium` (Desktop Chrome, `grepInvert: /@phone/`) and `mobile` (Pixel 7, `grep: /@phone/`), both over every `journeys/**/*.spec.ts`; drop the Firefox and WebKit projects; add T011's reporter; confirm `.gitignore` keeps `playwright/`, `test-results/` and `playwright-report/` and that no workflow in `.github/workflows/` uploads them (R18, FR-059)
- [ ] T013 Extend `e2e/helpers.ts`, keeping every existing export's signature so the imported journeys still compile: `open()` annotates the route and the time to the first complete view (the page gate opening, R16), then runs axe at WCAG 2.1 AA with nothing excluded (`@axe-core/playwright`), the alignment check of R20 on what is painted at the current width, and at phone width the no-sideways-scroll check; the test fails if the page gate (`components/sis/page-gate.tsx`) shows its indicator again after that first view (SC-008); add `expectAccessible(page)` for dialogs and `skipUnless(condition, precondition)` (FR-054), and a switch that turns the accessibility and alignment checks off for T127's run against the first SIS's build
- [ ] T014 Add the platform states of R4 to `e2e/helpers.ts`, one helper each, answered with Playwright route handlers: an expiry mid-page (401), a refusal (403), throttling (429 with a wait), a server error (500), no connection, a list or the school data changed by another admin, a newer school-data version, an unknown id, an operator setting off (gradebook, course email, announcement text, automated sign-ups), the community platform's and the preview's membership lists, a slow answer (one read held back, for D-81's journeys), an empty answer (MEM-05), and school data carrying a current and a past term that place the seeded course (GRD-02, GRD-05, STU-44, STU-45; the seed's only term is in 2099)
- [ ] T015 [P] Extend `e2e/create-accounts.mjs` with the second admin (`PLAYWRIGHT_ADMIN2_USERNAME`, `PLAYWRIGHT_ADMIN2_PASSWORD`; the target of STF-09 and STF-10), and `e2e/.env.development.example` with those keys and `PLAYWRIGHT_COMMUNITY_USERNAME`, `PLAYWRIGHT_COMMUNITY_PASSWORD` (R5); update `__tests__/e2e-accounts.test.ts`
- [ ] T016 [P] Make the community-only account once by signing up through the sign-in app — a person's step, since no platform token can make an account that holds only the community platform (R5, constitution Platform & Stack Constraints) — and keep its credentials only in the gitignored `e2e/.env.development`
- [ ] T017 Update `e2e/auth.setup.ts`: save the sign-ins of the admin, the student and the community-only account under `playwright/.auth/`, and keep the seed idempotent as contracts/journey-tests.md lists it (a 2099 year and term, a grade level with its cohort group, the default student fields, the student's required values, one enrollment), reading the cohort group's id from its link (`/groups/<id>`) rather than the "Group #id" text that D-19 and D-69 replace
- [ ] T018 [P] Build the course list FR-027 asks for in `lib/sis/sections.ts` and `hooks/use-sections.ts` (R7, D-36): the DM course search read to its last page, joined with every course the school data places (data-model.md School data.sections; Course.id `course-v1:ORG+NUMBER+RUN`); a placed course the search doesn't return takes its name, number and run from `GET /api/course_home/v1/course_metadata/<C>` in `lib/sis/lms-api.ts`, read only for rows shown; sorted newest term first, then by name, with courses outside any term last (CRS-02). Every list and picker FR-027 names reads this hook; extend `__tests__/sections.test.ts`, and let `lib/sis/sample/respond.ts` answer course metadata

**Checkpoint**: English only, the harness measures every page, the gate lists every journey still
missing a test, and the shared course list is in place. User stories can begin.

---

## Phase 3: User Story 1 - Sign in and land in the right school (Priority: P1) 🎯 MVP

**Goal**: A person signs in once, lands on their platform or the page they asked for, and every
failure says what happened and offers a way on.

**Independent Test**: From a fresh browser profile, open the SIS and a deep link, sign in as the
test admin and as the test student, sign out, and make the session and the platform's answers fail.

### Tests for User Story 1

- [ ] T019 [P] [US1] Rewrite `e2e/journeys/auth.journey.spec.ts` in place for AUTH-01 to AUTH-13: signed-out cases in a fresh context, deep links keeping query and fragment, `/platform/main` with the community-only account (AUTH-12), and the preview and community memberships simulated (AUTH-10, AUTH-11)
- [ ] T020 [US1] Add AUTH-14 to AUTH-21 to `e2e/journeys/auth.journey.spec.ts`, with the refusal, expiry and crash simulated, and AUTH-22 and AUTH-23 run up to the email — the invitation sent, the reset requested — where they pass (FR-056, R6)
- [ ] T021 [US1] Move the first SIS's E* checks from `e2e/journeys/errors.journey.spec.ts` into `e2e/journeys/auth.journey.spec.ts` as ERR-01 to ERR-06, each state simulated, then delete `e2e/journeys/errors.journey.spec.ts`
- [ ] T022 [P] [US1] Write `e2e/hand-checks.md`: under AUTH-22 and AUTH-23, the numbered steps in the email and the sign-in app that a person checks before each release and records in its hand-over, until the DM's AgentMail API lets the tests read the email (R6)

### Implementation for User Story 1

- [ ] T023 [P] [US1] Narrow the sign-in hop (D-55, AUTH-09): `app/api/auth-redirect/route.ts` and `lib/iblai/auth-redirect.ts` forward only to the sign-in app's sign-in, sign-out and join pages, and answer anything else with a readable error page, such as the existing `/error/400`, instead of JSON; extend `__tests__/auth-redirect.test.ts`
- [ ] T024 [US1] Open every `/error/<code>` page signed out, kept out of the sign-in check around it, with "Something went wrong" and "Please try again." for an unknown code (D-55, AUTH-19), and give the 403 page "No access to this platform" naming the platform, with Organizations, Go Home and Sign In Again (D-52, AUTH-14), in `app/error/[code]/page.tsx`
- [ ] T025 [US1] Add `app/error.tsx`: the SIS's own card for a page that crashes, the `NoticeCard` of `components/notice-card.tsx` with Go Home and Sign In Again, as `app/error/[code]/page.tsx` renders it (D-54, AUTH-20)
- [ ] T026 [P] [US1] Land on the page asked for after any sign-in (D-48 (inferred), R9; AUTH-02, AUTH-04, AUTH-13): `resolveSsoRedirectPath` in `lib/iblai/sso-redirect.ts` takes the page saved before sign-in first, then an explicit return path other than `/`, then `/`, each only as a plain same-origin path; `app/sso-login-complete/page.tsx` hands it to `SsoLogin` as `resolveRedirectPath`; extend `__tests__/sso-redirect.test.ts`; and the landing shows the loading indicator alone: `components/loading-screen.tsx` stops rendering its `message` as text and keeps it as the accessible name, so "Completing sign-in…" is no longer a visible caption (D-81, AUTH-01)
- [ ] T027 [US1] Create `lib/iblai/sign-in.ts`, one sign-in function with a latch (D-49 (inferred), R10, AUTH-16): concurrent "not signed in" answers share one round trip through `redirectToAuthSpa` with `forceRedirect: true`, `logout: false` and `redirectPathStorageKey: "redirect-to"`, and a second 401 straight after the round trip shows an error instead of looping; no token refresher (data-model.md Session.tokens: never minted, refreshed or stored); add `__tests__/sign-in.test.ts` and its coverage entry
- [ ] T028 [US1] Route every sign-in caller through T027's function: the 401 handler, both `redirectToAuthSpa` props and `onAuthFailure` in `providers/iblai-providers.tsx`, `redirectToAuthSpa` and `handleTenantSwitch` in `lib/iblai/auth-utils.ts`, `lib/sis/base-query.ts`, `components/tenant-redirect.tsx`, and the chat socket's 401 where the SIS wires one (R10)
- [ ] T029 [US1] Check memberships in the SIS (D-50 (inferred), R10; AUTH-10, AUTH-15): `app/platform/[tenantKey]/layout.tsx` reads the list with the data layer's `useUserPlatformsQuery`, and a failed read shows a load error with Try Again — never "no access", never a sign-out; the `TenantProvider` in `providers/iblai-providers.tsx` gets only a platform the list holds, with the custom-domain override off; `components/house/organization-preview.tsx` renders outside the provider, so nothing joins a person from a link; the decisions live in `lib/iblai/tenant.ts` with `__tests__/tenant.test.ts`
- [ ] T030 [US1] Fail reads and writes loudly (D-53; ERR-01, ERR-04; ERR-02 and ERR-03 as the first SIS has them): `lib/sis/base-query.ts` retries a 429 after the platform's wait (up to about 30 seconds) while the page keeps loading, and turns no connection into "No connection to the server."; `lib/sis/errors.ts` gives a server error the platform's words or "Something went wrong" and a refusal "You don’t have permission to do that"; `components/sis/load-error.tsx` always offers Try Again; `store/iblai-store.ts` refetches reads on reconnect (`setupListeners`); extend `__tests__/errors.test.ts`

**Checkpoint**: `pnpm test:e2e auth.journey` passes against the build that would ship.

---

## Phase 4: User Story 2 - Find your way around (Priority: P1)

**Goal**: The sidebar, top bar, breadcrumbs, ⌘K palette, menus and help tips work for admins and
members, and User mode is exactly a member's view.

**Independent Test**: Sign in as the test admin and as the test student, then walk every sidebar
row, footer action, palette action, profile-menu item and help tip at desktop and phone width.

### Tests for User Story 2

- [ ] T031 [P] [US2] Rewrite `e2e/journeys/shell.journey.spec.ts` in place for SHELL-01 to SHELL-15 (sidebar, footer, ⌘B, the phone sheet, top bar, credit badge, breadcrumbs); SHELL-07, SHELL-08, SHELL-09, SHELL-12 and SHELL-15 carry `@phone`, and SHELL-15 sets each width it names
- [ ] T032 [US2] Add SHELL-16 to SHELL-28 (the mode switch and the palette) to `e2e/journeys/shell.journey.spec.ts`; SHELL-28 carries `@phone`, and SHELL-21 sets the phone width inside the test for its phone clause
- [ ] T033 [US2] Add SHELL-29 to SHELL-37 (the avatar menu, Profile, Account, Organizations, Help, help tips) to `e2e/journeys/shell.journey.spec.ts`; SHELL-31 saves Spanish as the profile's language and expects English everywhere (D-80), then restores it

### Implementation for User Story 2

- [ ] T034 [US2] In `components/sis/app-sidebar.tsx` and `components/sis/nav-row.tsx`, name the platform when its logo can't load (D-01, SHELL-01) and make every sidebar row a link, marked as the current page and able to open in a new tab (D-02, SHELL-03)
- [ ] T035 [US2] Open the phone sheet on the first tap after a sheet row navigated, where `components/sis/app-sidebar.tsx` closes it with `setOpenMobile` (D-03, SHELL-08)
- [ ] T036 [US2] Make User mode a member's view (D-04; SHELL-19, SHELL-27): no Account in `components/sis/user-menu.tsx`, and only the admin's own courses in `components/sis/command-palette.tsx`
- [ ] T037 [US2] In `components/sis/command-palette.tsx`, open a page when its name is typed and Enter pressed, not a Create action (D-05 (inferred), SHELL-25), and give a member's palette a placeholder naming what it searches (D-06, SHELL-21)
- [ ] T038 [US2] Copy one onboarding link everywhere, built on this platform's key (`/platform/<key>/onboarding`) instead of the opener's origin and path, in `components/sis/account-sheet.tsx` (D-07 (inferred); SHELL-32, ONB-10)
- [ ] T039 [US2] Name each help tip for what it explains ("About Members") in `components/sis/info-tip.tsx`, and set each page's "Where does this come from?" tip beside its heading, not inside it, in `components/sis/where-tip.tsx` and `components/sis/page-header.tsx` (D-08; SHELL-36, A11Y-02)

**Checkpoint**: `pnpm test:e2e shell.journey` passes; US1 still passes.

---

## Phase 5: User Story 3 - See the school at a glance (Priority: P1)

**Goal**: Home shows members, courses, activity and grades for a period, and each failed read
fails on its own card or panel.

**Independent Test**: As the test admin, open home on the seeded platform, change the period, and
make each read fail in turn.

### Tests for User Story 3

- [ ] T040 [P] [US3] Write `e2e/journeys/home.journey.spec.ts` for HOME-01 to HOME-07, HOME-09 and HOME-10, starting from the first SIS's S5, S34–S36 and E1–E3 checks, each failing read simulated; HOME-10 carries `@phone`

### Implementation for User Story 3

- [ ] T041 [US3] On home, in `app/platform/[tenantKey]/page.tsx` and `components/sis/stat-card.tsx`: say when the registration count can't be read instead of "0 registered" (D-09, HOME-07), keep every other card and panel when the school data can't be read (D-10, HOME-07), and give the Learners panel empty text that names no period (D-12, HOME-09)

**Checkpoint**: `pnpm test:e2e home.journey` passes.

---

## Phase 6: User Story 4 - Keep student records (Priority: P1)

**Goal**: An admin finds, invites and imports students and keeps each record — personal details,
school record, enrollment, grades, credentials and guardians.

**Independent Test**: As the test admin, find the test student, walk every tab of their record,
change and restore a field, add and remove a guardian, and deactivate and reactivate the
membership.

### Tests for User Story 4

- [ ] T042 [P] [US4] Rewrite `e2e/journeys/students.journey.spec.ts` in place for STU-01 to STU-19 (the directory, invitations, import); STU-09 carries `@phone`
- [ ] T043 [US4] Add STU-20 to STU-30 (the record's frame, Deactivate and Reactivate, Overview) to `e2e/journeys/students.journey.spec.ts`; STU-25 carries `@phone`; STU-26 and STU-27 reactivate the test student in an `afterEach` (data-model.md Membership.active)
- [ ] T044 [US4] Add STU-31 to STU-46 (Record, Enrollment, Grades) to `e2e/journeys/students.journey.spec.ts`, with T014's current and past terms for STU-44 and STU-45, and its slow answer for STU-46 (the loading indicator, never a row placeholder, until every row's progress has answered)
- [ ] T045 [US4] Add STU-47 to STU-53 (Credentials, Guardians) to `e2e/journeys/students.journey.spec.ts`, skipping by name where the platform defines no credential

### Implementation for User Story 4

- [ ] T046 [US4] Offer every change on Students only in Admin mode (D-14, STU-07): `?invite=1` and `?import=1` open nothing in User mode, which shows no Import, Invite, invitations banner or where-tips, in `app/platform/[tenantKey]/students/page.tsx`
- [ ] T047 [P] [US4] Never claim "none" under a load error (D-20, STU-06) in `components/sis/pagination-bar.tsx`, the pager Students, Staff, Groups and Credentials share
- [ ] T048 [US4] Make the invitations banner in `app/platform/[tenantKey]/students/page.tsx` count a new invitation at once, read "50+" past 50 (D-56, STU-12; data-model.md Invitation.state: pending, never revoked) and say when the invitations can't be read (D-22, STU-13)
- [ ] T049 [US4] Describe import as it works and count only imported rows (D-57; STU-03, STU-17, STU-18) in `components/sis/students/import-dialog.tsx` and the empty state of `app/platform/[tenantKey]/students/page.tsx`; name the reason when the whole file is refused — a non-member, automated sign-ups or course-staff rights off — through `lib/sis/errors.ts` (D-24, STU-18); say when "Into Course" can't be read (D-22, STU-15)
- [ ] T050 [US4] In `app/platform/[tenantKey]/students/[username]/page.tsx`, keep the tab panels mounted so unsaved Record changes survive a tab switch (D-38 (inferred), R13, STU-20), and head another student's record "Students › <name>" in User mode instead of "Details" (D-62, STU-24)
- [ ] T051 [US4] Say which part couldn't be read instead of "—" or "0" in `components/sis/students/overview-tab.tsx` (D-22, STU-30) and `components/sis/students/enrollment-tab.tsx` (D-22, STU-43), and offer "Drop ↗" only on enrolled rows (D-58, STU-40; data-model.md Enrollment.status)
- [ ] T052 [P] [US4] Show a course enrolled through "Enroll in a Course" on the record at once, without a reload, in `components/sis/students/enroll-dialog.tsx` (D-37 (inferred), STU-42; data-model.md Course invitation)
- [ ] T053 [US4] In `components/sis/students/record-form.tsx`: name the field and the reason, in the SIS's own words, for a required value left empty or a value the platform refuses (D-66, STU-33; data-model.md Student field.required); leave Save unavailable when the definitions can't be read, and link the empty state to Setup (D-59, D-69, STU-34); retry a failed cohort move on the next Save (D-59, STU-37; data-model.md School data.gradeLevels.groupId); keep read-merge-write so untouched fields keep their values (data-model.md Student record.primary language, Student record.nationality, Student record.country_of_residence)
- [ ] T054 [US4] In `components/sis/students/grades-tab.tsx`, keep courses placed in a past term in that term with their credits, list unplaced ones under All Terms, and drop the Term select without Setup (D-36, STU-45; data-model.md Term GPA); hold the tab's loading indicator until every row's progress has answered, after a term change too, and drop the row `Skeleton` (D-81, STU-46)
- [ ] T055 [P] [US4] Add `credentialStatus` — Valid, Revoked, or Expired by its date (data-model.md Issued credential.state) — to `lib/sis/format.ts` with its cases in `__tests__/format.test.ts` (D-13)
- [ ] T056 [US4] In `components/sis/students/credentials-tab.tsx`: show Expired through `credentialStatus` (D-13, STU-47); list every credential the student holds and offer every credential of the platform, each read to the last page instead of the first 100 (D-25; STU-47, STU-48); open Issue and Revoke clean each time and report a credential the student already holds (D-30; STU-48, STU-49)
- [ ] T057 [US4] Guardians (D-60 (inferred); STU-50 to STU-52; data-model.md Guardian.watch group, Guardian.watchers): ask before Remove Guardian, say in words what each guardian receives, leave the student out of the picker, and find the student's "Guardians of <username>" group across every page before making one, in `components/sis/students/guardians-tab.tsx`, `hooks/use-guardians.ts` and `lib/sis/guardians.ts` with `__tests__/guardians.test.ts`

**Checkpoint**: `pnpm test:e2e students.journey` passes; with US1 to US3, the P1 increment is
complete.

---

## Phase 7: User Story 5 - Run the school's courses (Priority: P2)

**Goal**: An admin lists every current and placed course, places each in the school's term and
schedule, and manages its roster, teachers, gradebook and grading policy.

**Independent Test**: As the test admin, open the seeded course and walk Roster, Gradebook and
Settings, undoing every change.

### Tests for User Story 5

- [ ] T058 [P] [US5] Rewrite `e2e/journeys/courses.journey.spec.ts` in place for CRS-01 to CRS-17 (the list and a course's frame); CRS-10 carries `@phone`
- [ ] T059 [US5] Add CRS-18 to CRS-25 (Roster) to `e2e/journeys/courses.journey.spec.ts`
- [ ] T060 [US5] Add CRS-26 to CRS-36 (Gradebook) to `e2e/journeys/courses.journey.spec.ts`, with the gradebook off and frozen grades simulated, and a skip naming the precondition where the platform has no gradebook
- [ ] T061 [US5] Add CRS-37 to CRS-50 (Settings) to `e2e/journeys/courses.journey.spec.ts`; CRS-41's conflict comes from T014; CRS-49 carries `@phone`; CRS-50 opens a course run neither listed nor placed (simulated when the platform has none); every Settings test restores the stored values

### Implementation for User Story 5

- [ ] T062 [US5] Show T018's list on `app/platform/[tenantKey]/courses/page.tsx` — every current course plus every placed one, with the line saying what doesn't appear (D-36; CRS-02, CRS-03) — and drop New Course, its unavailable note and `?new=1`, deleting `components/sis/courses/section-dialog.tsx` (D-35; CRS-01, CRS-06, CRS-08)
- [ ] T063 [US5] In `app/platform/[tenantKey]/courses/[courseId]/page.tsx`: show "Course Not Found" only once every source has answered (D-39 (inferred), CRS-15); keep the tab panels mounted (D-38 (inferred), R13, CRS-14); make "Open in the Learning Platform" a link (D-02, CRS-12)
- [ ] T064 [P] [US5] In `components/sis/courses/roster-tab.tsx`, make "Email the Roster" a link (D-02, CRS-21), and show a learner enrolled from "Pick a member to enroll" without a reload (D-37 (inferred), CRS-22; data-model.md Course invitation)
- [ ] T065 [US5] In `components/sis/courses/gradebook-tab.tsx`: open an unattempted score without an error, hide the hint when grades can't change, and explain frozen grades (D-40; CRS-29 to CRS-31); report an override as sent and show it once the learning platform applies it (D-41, CRS-33; data-model.md Gradebook entry.override); name "Gradebook API not enabled" apart from other refusals (D-24, CRS-28); read "{shown} of {total} learners" (D-20, CRS-27); show History's loading indicator instead of its `Skeleton` (D-81, CRS-35)
- [ ] T066 [US5] Term and Dates in `components/sis/courses/settings-tab.tsx` (D-42, CRS-39): refuse an end before its start, or an enrollment end before the enrollment start, with the reason; send unchanged days back exactly as stored, a changed start as the start of its day and a changed end as the end of its day, in UTC (data-model.md Course details.start, Course details.end, Course details.enrollment start, Course details.enrollment end)
- [ ] T067 [US5] The Course card in `components/sis/courses/settings-tab.tsx` (D-43; CRS-40 to CRS-42, CRS-50): open on the stored placement by course id, for a course no longer listed too; with unreadable or newer school data say so and offer no Save (data-model.md School data.version); with no school data link to Setup; re-read before saving and refuse a stale save; keep 0 credits and seats and refuse negatives (data-model.md School data.sections), the rules in `lib/sis/sections.ts` with `__tests__/sections.test.ts`
- [ ] T068 [US5] The Teachers card in `components/sis/courses/settings-tab.tsx` and `components/sis/user-picker.tsx` (D-44; CRS-44, CRS-45; data-model.md Course role): pick from every member by name, keep a failed removal's dialog open with its reason, and remove a teacher without an email by username
- [ ] T069 [US5] The Grading Policy (D-45; CRS-46 to CRS-48; data-model.md Grading policy.assignment types, Grading policy.letter cutoffs): a Remove per cutoff and every input named by its row in `components/sis/courses/settings-tab.tsx`, and `gradingPolicyError` in `lib/sis/grades.ts` accepting weights that make 100 after rounding, with its cases in `__tests__/grades.test.ts`

**Checkpoint**: `pnpm test:e2e courses.journey` passes.

---

## Phase 8: User Story 6 - Set up the school (Priority: P2)

**Goal**: An admin keeps the school's own data — school, GPA scale, years, terms, grade levels,
periods, rooms, subjects and student fields — without losing an edit or another admin's change.

**Independent Test**: As the test admin, add, save, reload and remove a row on every Setup tab, and
add, toggle and delete a Student Field.

### Tests for User Story 6

- [ ] T070 [P] [US6] Rewrite `e2e/journeys/setup.journey.spec.ts` in place for SET-01 to SET-12 (tabs, School, GPA scale), with the school-data failure and the newer format simulated
- [ ] T071 [US6] Add SET-13 to SET-27 (years, terms, grade levels, periods, rooms, subjects and the save rules) to `e2e/journeys/setup.journey.spec.ts`; SET-25 takes "changed by another admin" from T014; every test removes what it added
- [ ] T072 [US6] Add SET-28 to SET-36 (Student Fields) to `e2e/journeys/setup.journey.spec.ts`; SET-36 carries `@phone`

### Implementation for User Story 6

- [ ] T073 [US6] Keep Setup's tab panels mounted and key each list on its own data, so unsaved changes survive a tab switch and a sibling list's save (D-38 (inferred), R13, SET-03), in `app/platform/[tenantKey]/setup/page.tsx` and `components/sis/setup/list-editor.tsx`
- [ ] T074 [US6] Give School the lists' changed-only Save and stale-save refusal, and keep every change on screen after a refused stale save (D-63; SET-09, SET-25; data-model.md School data.school, written whole after a re-read), and describe School's fields without promising they are shown (D-70, SET-08), in `app/platform/[tenantKey]/setup/page.tsx`, `components/sis/setup/list-editor.tsx`, `hooks/use-sis-metadata.ts` and `lib/sis/metadata.ts`
- [ ] T075 [US6] Name every problem, blank required cells included, in the SIS's own words instead of browser bubbles, and take "None" out of Terms' Year (D-66; SET-11, SET-15, SET-24): the GPA-scale rules in `lib/sis/metadata.ts` return every problem, with `__tests__/metadata.test.ts` (data-model.md School data.gpaScale), and the row rules in `app/platform/[tenantKey]/setup/page.tsx` (`useEndsBeforeStart` and blank cells) are all shown by `components/sis/setup/list-editor.tsx` (data-model.md School data.years, School data.terms, School data.periods, School data.rooms)
- [ ] T076 [US6] Before a removal or a rename is saved, name the courses a removed term, period, room or subject places, and the students holding a removed or renamed level (D-64; SET-17, SET-20; data-model.md School data.sections, School data.gradeLevels), in `app/platform/[tenantKey]/setup/page.tsx` with the lookups in `lib/sis/metadata.ts`
- [ ] T077 [US6] Grade levels in `app/platform/[tenantKey]/setup/page.tsx` (SET-18, SET-19; data-model.md School data.gradeLevels.groupId, Group.name): Create Cohort Group only with no other unsaved change, creating and linking "<level> cohort" in one step, saying so, and deleting the new group if the link fails (D-65); link each cohort group to `/groups/<id>` (D-69), and show a deleted one as gone instead of "Group #id" (D-19)
- [ ] T078 [US6] Read school data in a newer format the same way on Setup and on home — "The school data on this platform is in a newer format than this app understands.", nothing written (D-68, SET-06; data-model.md School data.version) — and give a failed read Try Again and an offline save its changes kept (D-53; SET-06, SET-27), in `app/platform/[tenantKey]/setup/page.tsx`, `app/platform/[tenantKey]/page.tsx` and `lib/sis/metadata.ts`
- [ ] T079 [US6] In `components/sis/setup/fields-tab.tsx`, ask for a Key when a Name yields none, show the platform's reason for a taken key, and let the same file be imported twice (D-67; SET-32, SET-35; data-model.md Student field.key, Student field.type, Student field.required, Student field.active)

**Checkpoint**: `pnpm test:e2e setup.journey` passes.

---

## Phase 9: User Story 7 - A student uses the SIS (Priority: P2)

**Goal**: A student, or an admin in User mode, sees their own courses, standing, credentials and
record, and nothing of anyone else's.

**Independent Test**: As the test student, walk home, Courses, the seeded course, Details and the
inbox, and try every admin address.

### Tests for User Story 7

- [ ] T080 [P] [US7] Rewrite `e2e/journeys/member.journey.spec.ts` in place for MEM-01 to MEM-12 as the test student; MEM-06 opens a course the student isn't enrolled in; MEM-12 carries `@phone`; MEM-01 and MEM-03 set the phone width inside the test for their phone clause, MEM-02 takes T014's slow answer (D-81), and MEM-05 its empty answer (D-22)

### Implementation for User Story 7

- [ ] T081 [US7] Show a student only this platform's active courses (D-46 (inferred), MEM-01), and a row's read error (D-22, MEM-02), in `components/sis/students/my-sections.tsx` and `hooks/use-sections.ts`, where `ProgressCells` drops its row `Skeleton`: the first view already waits for progress, and a later load shows the loading indicator in place of the list until every row has answered (D-81, MEM-02); greet a student without "your school" in `app/platform/[tenantKey]/page.tsx` (D-12, MEM-01)
- [ ] T082 [US7] Show Expired through T055's `credentialStatus` in `components/sis/students/my-credentials.tsx` (D-13, MEM-03), and tell a member on a course they aren't enrolled in that they aren't, in `app/platform/[tenantKey]/courses/[courseId]/page.tsx` (D-22, MEM-06), and in My Standing show the loading indicator while progress loads and "Couldn’t load this" when it answers with nothing (D-22, MEM-05); its `Skeleton` goes for T128
- [ ] T083 [US7] Show a student their own record with each field's name and stored value, enrollment status in words, or a message when nothing is stored (D-59, MEM-07), and leave Last Access and guardians out of their Overview, in `components/sis/students/record-form.tsx` and `components/sis/students/overview-tab.tsx`

**Checkpoint**: `pnpm test:e2e member.journey` passes.

---

## Phase 10: User Story 8 - Use the SIS on a phone and with assistive technology (Priority: P2)

**Goal**: Every page works at 320 and 412 px, with a keyboard alone and with a screen reader, and stays in
English whatever language the browser or profile names.

**Independent Test**: Open every page at phone width, with the browser and the test student's
profile set to another language; run the accessibility check on every page and dialog.

### Tests for User Story 8

- [ ] T084 [P] [US8] Write `e2e/journeys/devices.journey.spec.ts` for X-01, X-02, LANG-08 and A11Y-01 to A11Y-04 from the first SIS's `e2e/journeys/mobile.journey.spec.ts` and `e2e/journeys/a11y.journey.spec.ts`, then delete both: X-01 (`@phone`) opens every route of contracts/routes.md, each written out, and every dialog reachable without a write, at 412 and 320 px; X-02 carries `@phone`; LANG-08 sets the browser and the shared `openedx-language-preference` cookie to Spanish, French and Chinese in turn and the student's profile to Spanish and French (its Language list has no Chinese), expects English, no banned word, Title Case labels and typographic apostrophes on every route (SC-007), and restores the profile

### Implementation for User Story 8

- [ ] T085 [US8] Fix what T084's journeys find — sideways scrolling, an unnamed control, inputs in repeated rows named alike, a dialog that leaves the page reachable or drops focus on close, an action the keyboard can't reach (X-01, A11Y-02 to A11Y-04) — in the file under `app/` or `components/` that renders it; a fault inside an SDK component goes to the paired SDK checkout, never a fork (constitution I); a fix that changes what the first SIS did adds its row to the Deliberate Differences table in spec.md (SC-012)

**Checkpoint**: `pnpm test:e2e devices.journey` passes on both projects.

---

## Phase 11: User Story 9 - Manage staff (Priority: P3)

**Goal**: An admin lists staff, invites them, makes or removes admins, and sees the courses a person
teaches.

**Independent Test**: As the test admin, open Staff, promote the second test admin's account and
demote it again, and check the courses a teacher holds.

### Tests for User Story 9

- [ ] T086 [P] [US9] Rewrite `e2e/journeys/staff.journey.spec.ts` in place for STF-01 to STF-16; STF-09 and STF-10 act on the second admin and restore its admin flag in an `afterEach` (data-model.md Membership.is_admin); STF-06 and STF-16 carry `@phone`

### Implementation for User Story 9

- [ ] T087 [US9] Offer Invite Staff and `?invite=1` only in Admin mode (D-14, STF-05) in `app/platform/[tenantKey]/staff/page.tsx`
- [ ] T088 [US9] In `app/platform/[tenantKey]/staff/[username]/page.tsx`, say the teacher role can't be changed here (D-61, STF-08), and give Courses Taught the loading indicator in place of its `Skeleton`, "Teaches no course" and an error, across current courses and those placed in past terms (D-61, D-36, D-81, STF-11; data-model.md Course role)

**Checkpoint**: `pnpm test:e2e staff.journey` passes.

---

## Phase 12: User Story 10 - Report grades (Priority: P3)

**Goal**: An admin reads class averages per course for a term, and a term report of letters and GPA
for a grade level.

**Independent Test**: As the test admin, open Grades on the seeded term and grade level.

### Tests for User Story 10

- [ ] T089 [P] [US10] Rewrite `e2e/journeys/grades.journey.spec.ts` in place for GRD-01 to GRD-13, with T014's current and past terms for GRD-02 and GRD-05 and an empty, deleted or unreadable cohort group simulated for GRD-10; GRD-04 takes T014's slow answer after a term change (D-81); GRD-13 carries `@phone`

### Implementation for User Story 10

- [ ] T090 [US10] In `app/platform/[tenantKey]/grades/page.tsx`: students' names in the term report, a heading on the refresh column, "No courses." under All Terms, a link to Reports after "Course Grade Report", and a hint naming a level without a cohort group (D-47; GRD-03, GRD-05 to GRD-07, GRD-09); past terms keep their placed courses (D-36, GRD-05); an empty, deleted or unreadable cohort group says which (D-19, GRD-10); the GPA stays `lib/sis/grades.ts`'s (data-model.md Term GPA); after a term change, hold the loading indicator until every average has answered and drop the row `Skeleton` (D-81, GRD-04), and show the term report behind the loading indicator alone until its group and every cell have answered, dropping their `Skeleton`s (D-81, GRD-07)

**Checkpoint**: `pnpm test:e2e grades.journey` passes.

---

## Phase 13: User Story 11 - Organize groups (Priority: P3)

**Goal**: An admin keeps homerooms, cohorts and clubs as groups of members and announces to them.

**Independent Test**: As the test admin, create a group, fill it, announce to it and delete it.

### Tests for User Story 11

- [ ] T091 [P] [US11] Rewrite `e2e/journeys/groups.journey.spec.ts` in place for GRP-01 to GRP-12 (the list and New Group); each group a test creates is deleted in an `afterEach`
- [ ] T092 [US11] Add GRP-13 to GRP-25 (a group's page, members, Add Many, Edit, Announce, Delete) to `e2e/journeys/groups.journey.spec.ts`, with unreadable members simulated for GRP-17; GRP-25 carries `@phone`, and GRP-13 sets the phone width inside the test for its phone clause

### Implementation for User Story 11

- [ ] T093 [US11] On `app/platform/[tenantKey]/groups/page.tsx`, open no dialog for `?new=1` in User mode (D-14, GRP-11), and read "1 group" for one (D-20, GRP-03)
- [ ] T094 [US11] Open Edit Group on the stored name and description (D-15, GRP-21; data-model.md Group.name: 1–255 characters) in `components/sis/groups/group-dialog.tsx`
- [ ] T095 [P] [US11] Move Add Many's matching out of `app/platform/[tenantKey]/groups/[id]/page.tsx` into a new `lib/sis/groups.ts` with `__tests__/groups.test.ts` and its coverage entry (D-17, GRP-20): split on lines, spaces, commas and semicolons; match exactly by username, or by email ignoring case, at any rank; return who joins, who was already in and who wasn't found
- [ ] T096 [US11] On `app/platform/[tenantKey]/groups/[id]/page.tsx` with `components/sis/user-picker.tsx`: keep the pick after a failed Add and report someone already in (D-16, GRP-18); save Add All only when someone was found and keep the list when the change fails (D-17, GRP-20); offer no Add or Add All while the members can't be read, and never show the group as empty then (D-18 (inferred), GRP-17; data-model.md Group.members, written whole); warn before deleting a grade level's cohort group (D-19, GRP-23); and in `components/sis/user-picker.tsx` show the loading indicator, named "Searching…" for assistive technology, instead of the "Searching…" text — the credentials, roster, Teachers and guardians pickers share it (D-81, GRP-18)

**Checkpoint**: `pnpm test:e2e groups.journey` passes.

---

## Phase 14: User Story 12 - Message the school and read notifications (Priority: P3)

**Goal**: An admin emails a course now or later and announces to the platform, a group or named
people; everyone reads their notifications.

**Independent Test**: As the test admin, email a course to Myself, schedule one, and announce to
the test student; as the test student, read it in the inbox.

### Tests for User Story 12

- [ ] T097 [P] [US12] Rewrite `e2e/journeys/messages.journey.spec.ts` in place for MSG-01 to MSG-20, emailing Myself only, with course email and custom announcement text turned off simulated; MSG-20 carries `@phone`
- [ ] T098 [US12] Move the first SIS's N* checks from `e2e/journeys/notifications.journey.spec.ts` into `e2e/journeys/messages.journey.spec.ts` as NOTIF-01 to NOTIF-07, then delete `e2e/journeys/notifications.journey.spec.ts`; NOTIF-04's phone step sets the phone width inside the test

### Implementation for User Story 12

- [ ] T099 [US12] Course Email in `app/platform/[tenantKey]/messages/page.tsx` and `components/sis/section-picker.tsx`: T018's courses, a course from the address arriving picked (an unknown one showing its id), and an unreadable list saying so (D-22, D-36, MSG-03); a hint while no audience is ticked (D-28, MSG-04; data-model.md Course email.audience, Course email.subject); "course email isn't enabled" instead of a permission error (D-24, MSG-09)
- [ ] T100 [US12] Read scheduled emails in the Open edX shape — `course_email.subject` and `task_due` — for the picked course only, clearing the rows on a course change (D-23 (inferred), R11, MSG-08; data-model.md Scheduled email), in `lib/sis/lms-api.ts`, `lib/sis/types.ts` and `app/platform/[tenantKey]/messages/page.tsx`, and let `lib/sis/sample/respond.ts` answer in that shape, with `__tests__/sample.test.ts`; while a newly picked course's list loads, show the loading indicator instead of its `Skeleton` (D-81, MSG-08)
- [ ] T101 [US12] Announcement in `app/platform/[tenantKey]/messages/page.tsx`: every group of the platform, read to the last page (D-25, MSG-13); only the channels the platform offers (D-26, MSG-15; data-model.md Announcement.channels); no Send for a preview that reaches nobody (D-27, MSG-18; data-model.md Announcement.preview); custom text the platform doesn't allow named as such (D-24, MSG-16)

**Checkpoint**: `pnpm test:e2e messages.journey` passes.

---

## Phase 15: User Story 13 - Issue credentials and certificates (Priority: P3)

**Goal**: An admin issues the platform's credentials for a course, to a student or a group, and
starts certificates.

**Independent Test**: As the test admin, issue a credential to the test student for the seeded
course, then revoke it.

### Tests for User Story 13

- [ ] T102 [P] [US13] Rewrite `e2e/journeys/credentials.journey.spec.ts` in place for CRD-01 to CRD-08, skipping by name where the platform defines no credential; what CRD-05 issues stays on the throwaway platform (FR-052); CRD-08 carries `@phone`

### Implementation for User Story 13

- [ ] T103 [US13] In `app/platform/[tenantKey]/credentials/page.tsx`: the pager never claims none under an error (D-20, CRD-03); the Issue dialog offers every group, read to the last page, and says when a group or its members can't be read (D-25, D-29 (inferred), CRD-04); issuing skips and counts those who already hold the credential, names every failure in the SIS's own words, closes only when nothing failed, and issues to the group on screen (D-29 (inferred), CRD-05; data-model.md Issued credential)

**Checkpoint**: `pnpm test:e2e credentials.journey` passes.

---

## Phase 16: User Story 14 - Run reports (Priority: P3)

**Goal**: An admin runs the platform's reports for a period, downloads them, and requests a
course's roster.

**Independent Test**: As the test admin, run a report, wait for it to complete, download it, and
request the seeded course's roster.

### Tests for User Story 14

- [ ] T104 [P] [US14] Rewrite `e2e/journeys/reports.journey.spec.ts` in place for RPT-01 to RPT-10, skipping by name where no report has completed; RPT-10 carries `@phone`

### Implementation for User Story 14

- [ ] T105 [US14] Follow a running report by its own status until it ends, driving its pill and Run from that status and stopping when the page closes (D-31 (inferred), R12, RPT-03; data-model.md Report.state), in `app/platform/[tenantKey]/reports/page.tsx`
- [ ] T106 [US14] In `app/platform/[tenantKey]/reports/page.tsx`: say why a download failed and offer none for an expired report (D-32, RPT-04; data-model.md Report.download); label From and To visibly and refuse From after To (D-33; RPT-01, RPT-03); name course tasks in words, and bring in new downloads and task states on Refresh (D-34; RPT-07, RPT-08; data-model.md Course report); show the loading indicator in place of the downloads' and tasks' `Skeleton`s while a picked course loads (D-81, RPT-07)

**Checkpoint**: `pnpm test:e2e reports.journey` passes.

---

## Phase 17: User Story 15 - Try the SIS, start a school, visit another (Priority: P3)

**Goal**: A community-only person tries the sample school, a new admin walks the first setup, a
member answers onboarding, and a visitor sees another platform's preview.

**Independent Test**: As a community-only account, browse the sample school and try a write; as
the admin of a fresh platform, walk the setup flow; as a member, walk the member form; open a
platform neither test account holds.

### Tests for User Story 15

- [ ] T107 [P] [US15] Rewrite `e2e/journeys/house.journey.spec.ts` in place for HOUSE-01 to HOUSE-12 as the community-only account on `/platform/main` (R5), writing nothing there; HOUSE-03 tries an invitation (Invite Student and `?invite=1`) and the invitations banner, and expects the upgrade dialog, nothing sent; HOUSE-09 simulates the return from the $0 checkout instead of completing one, so no platform is made per run; HOUSE-10 and HOUSE-11 use the preview membership; HOUSE-12 carries `@phone`
- [ ] T108 [US15] Add ONB-01 to ONB-10 to `e2e/journeys/house.journey.spec.ts`, with the admin onboarding record, the member form and agent-only onboarding simulated; ONB-10 checks the link T038 copies

### Implementation for User Story 15

- [ ] T109 [US15] On the community platform (D-21; HOUSE-03 to HOUSE-05; data-model.md Sample school): a write opens only the upgrade dialog — no "Something went wrong", nothing sent, changes kept on screen; a sample record that doesn't exist shows its not-found state; footer Notifications opens the visitor's inbox — in `lib/sis/sample/respond.ts` with `__tests__/sample.test.ts`, `lib/sis/base-query.ts` and `components/sis/app-sidebar.tsx`; and `?invite=1` on Students and Staff, where Invite, Invite Staff and the palette's Invite Student and Invite Staff lead, opens the upgrade dialog instead of the SDK's `InviteUserDialog`, on the trial flag `onFooterAction` uses, in `app/platform/[tenantKey]/students/page.tsx` and `app/platform/[tenantKey]/staff/page.tsx`; the pending-invitations banner opens the upgrade dialog too, since the SDK's `InvitedUsersDialog` would read the real `main`
- [ ] T110 [US15] Open one plan choice from every entry — the notice, the footer, a write, the credit badge — through `components/house/upgrade-modal.tsx` (D-21, HOUSE-06); until T114 lands, the credit badge's Upgrade keeps the SDK's plan list (R10)
- [ ] T111 [P] [US15] Name a previewed platform by its public name (D-51, HOUSE-10): `components/house/organization-preview.tsx` reads `useGetTenantMetadataQuery([{ org: key }])`, shows the key until the name arrives, and never holds the preview back for it (R10)
- [ ] T112 [P] [US15] Never send a member back after agent-only onboarding (D-71 (inferred), ONB-07; data-model.md Member onboarding form, Admin onboarding record.completed): `onboardingFlow` and `firstRunTarget` in `lib/iblai/house-journeys.ts` with `__tests__/house-journeys.test.ts`, and `components/house/first-run-gate.tsx`
- [ ] T113 [P] [US15] In the paired SDK checkout named for this feature (`sdk/001-port-existing-sis` in the workspace), add an optional `checkoutUrl` to `CreditBalance`, forwarded for a trial's Upgrade only, and to the navbar's credit-badge settings (R10 cites `web-containers/src/components/credit-balance.tsx`), with the SDK's own tests and coverage gate
- [ ] T114 [US15] Once an `@iblai/iblai-js` release carries T113, take it as a change of its own (constitution VI, R2): pin it exactly in `package.json` and `pnpm-lock.yaml`, pass the upgrade's `checkoutUrl` from `components/house/credit-badge.tsx` so HOUSE-06's badge step opens the same plan choice, and re-run every journey

**Checkpoint**: `pnpm test:e2e house.journey` passes, HOUSE-06's credit-badge step once T114 lands.

---

## Phase 18: User Story 16 - Use the SIS as a native app (Priority: P4)

**Goal**: The Tauri apps load the live SIS, sign in inside the app, and hand outside links,
downloads and checkout to the system.

**Independent Test**: Install each app on its system, sign in with a password and with Google,
follow an outside link, export a CSV, sign out; run the shell smoke check on Linux, macOS and
Windows.

### Implementation for User Story 16

- [ ] T115 [US16] In `src-tauri/src/lib.rs`: open new-window requests in the system browser (D-74 (inferred), NAT-11); send sites the desktop window refuses to the system browser and never load a host-less address (D-76, NAT-10); land the `/mobile-sso-login` return, like every return the shell accepts on either scheme, on `/sso-login-complete` with its payload (D-78, NAT-07); extend the `cargo test` cases at the end of the file (contracts/native-shell.md Navigation and Sign-in)
- [ ] T116 [US16] Save downloads in every app — the user's downloads folder on desktop, the system save or share sheet on iOS and Android — in `src-tauri/src/lib.rs`, and in `lib/sis/download.ts` if blob exports need it (D-75 (inferred), NAT-12)
- [ ] T117 [US16] Bundle an offline page with Retry, shown when the live host can't be reached at launch (D-77, NAT-05), embedded in the shell under `src-tauri/` because `build.frontendDist` is the live host
- [ ] T118 [US16] Open checkout and "Create Your Own Platform" the same way on every app, in the system browser (D-78, NAT-13), from `components/house/upgrade-modal.tsx` and `components/house/organization-preview.tsx`
- [ ] T119 [P] [US16] Ship releases without the inspector by dropping the `devtools` feature from `src-tauri/Cargo.toml` (D-79, NAT-15), and give the MSIX package its wide-tile logo in `src-tauri/AppxManifest.xml` and `src-tauri/build-msix.ps1` (D-79, NAT-02)
- [ ] T120 [P] [US16] Name every native check `"NAT-xx · …"` in `scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh` and `scripts/shell-test-android.sh`, so each of NAT-01 to NAT-15 and NAT-17 has exactly one: `shell:smoke` asserts unattended what it can (launch on the live host, the navigation table, both sign-in returns, deep links, downloads, the offline page — R19), and the touch scripts print the steps of NAT-01, NAT-02, NAT-04 and NAT-08 as a numbered checklist carrying their IDs (FR-050); a step needing a person that FR-050's list doesn't name goes back to the spec, not into the checklist
- [ ] T121 [US16] Add NAT-16 to `e2e/journeys/devices.journey.spec.ts`: the web app's manifest from `app/manifest.ts` names "SIS", starts at `/` and opens standalone, and `/` lands on the person's platform
- [ ] T122 [US16] On macOS, regenerate `src-tauri/gen/apple` with `scripts/mobile-init.sh`; run `pnpm shell:smoke` on Linux, macOS and Windows and the touch scripts per platform; prove the desktop app in a macOS VM (constitution VI); record the checklist's results in the native release's hand-over (FR-058)

**Checkpoint**: `pnpm shell:smoke` passes on Linux, macOS and Windows; `cargo test` passes in
`src-tauri/`.

---

## Phase 19: Polish & Cross-Cutting Concerns

**Purpose**: Hold every future change to the gate, bring the docs in line, and prove the whole
port.

- [ ] T123 Add the assertion that this repository passes its own gate to `__tests__/journey-gate.test.ts`, so `pnpm test` holds every change to one test per journey from now on (R3); `pnpm e2e:gate` reports nothing missing and no first-SIS journey file is left in `e2e/journeys/`
- [ ] T124 [P] Update `README.md` (keeping its "Working from the spec" section), `docs/development.md` and `CONTRIBUTING.md`: gaps live under Waiting on the Platform in `specs/001-port-existing-sis/spec.md` (no `TODOS.md`), agent guidance in the constitution (no `AGENTS.md`), the journey gate and `pnpm e2e:gate` instead of the coverage ledger, English only, the accounts (the second admin; the community-only account made once through sign-up), `e2e/hand-checks.md`, and journeys run on a developer's machine, never in CI
- [ ] T125 Check SC-011 against Waiting on the Platform in `specs/001-port-existing-sis/spec.md`: nothing it lists as removed, off or never built appears in the app, and each workaround it keeps has a passing journey
- [ ] T126 Run the full suite against the build that would ship on the throwaway platform (quickstart §4–§5: `pnpm e2e:accounts`, the seed project of `e2e/playwright.config.ts`, `pnpm build && pnpm start`, `pnpm test:e2e`) and name the run — build, browser, passed, skipped with reasons, failed, the page-load summary — in the hand-over, with AUTH-22 and AUTH-23's hand checks from `e2e/hand-checks.md` before a release (FR-057, R6)
- [ ] T127 Run the journeys without a `D-nn` tag against the first SIS's build of `42a9317` plus the snapshot and against this build, on the same throwaway platform, with T013's accessibility and alignment checks off for the first SIS's build, and compare the results (`specs/001-port-existing-sis/quickstart.md` §7; SC-004, SC-012); any difference the Deliberate Differences table doesn't hold is a defect, fixed in the story it belongs to
- [ ] T128 Delete `components/ui/skeleton.tsx` once nothing imports it (D-81, constitution I), so `pnpm typecheck` fails on any new skeleton

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 → T002 → T003 → T004, in order.
- **Foundational (Phase 2)**: after T004; blocks every story. Inside it: T009 → T010; T011 → T012;
  T013 → T014 (one file); T013, T015 and T016 → T017; T005, T006, T007, T008 and T018 stand alone.
- **User stories (Phases 3–18)**: after Phase 2, in priority order or in parallel. Each story writes
  its journey file before its implementation tasks.
- **Polish (Phase 19)**: after every story; T123 needs every journey's test, and T128 every D-81 task (T054, T065, T081, T082, T088, T090, T100, T106).

### User Story Dependencies

- **US1 (P1)**: none. Its sign-in function (T027) and loud failures (T030) serve every later story.
- **US2 (P1)**: none. ONB-10 (US15) checks the link T038 copies.
- **US3 (P1)**: none.
- **US4 (P1)**: none. Its pager fix (T047) serves CRS-27, GRP-05 and CRD-03; T055's
  `credentialStatus` serves US7.
- **US5 (P2)**: none beyond T018.
- **US6 (P2)**: none. T078 also edits home's `app/platform/[tenantKey]/page.tsx` (US3, US7).
- **US7 (P2)**: T082 needs T055 (US4).
- **US8 (P2)**: X-01 and LANG-08 walk every route, so they find the most after the other stories land.
- **US9 (P3)**: none beyond T018.
- **US10 (P3)**: none beyond T014 and T018.
- **US11 (P3)**: GRP-05 relies on T047 (US4).
- **US12 (P3)**: none beyond T018.
- **US13 (P3)**: CRD-03 relies on T047 (US4).
- **US14 (P3)**: none beyond T018.
- **US15 (P3)**: T109 edits `components/sis/app-sidebar.tsx` after US2's T034 and T035, and the Students and
  Staff pages after T046 and T087; T114 waits on an SDK release carrying T113.
- **US16 (P4)**: T118 edits files T110 and T111 touch (US15); T121 edits US8's journey file.
- **Inferred rows**: every task carrying `(inferred)` waits on T005.

### Within Each User Story

- The journey file first: journeys without a `D-nn` tag pass on the imported code, D-tagged ones fail.
- Then the D-row tasks, pure modules (with their unit tests) before the components that use them.
- The story is done when its journey file passes against the build that would ship and the six static
  gates pass.

### Parallel Opportunities

- Phase 2: T005, T006, T007, T008, T011, T015, T016 and T018 at once.
- After Phase 2, every story's first test task (T019, T031, T040, T042, T058, T070, T080, T084, T086,
  T089, T091, T097, T102, T104, T107) at once: each writes its own journey file.
- Inside stories, the [P] tasks touch no file another task of that story touches; most D-row tasks
  add copy to `messages/en.json`, so they run in order.
- T113 runs in the SDK repository, beside anything here.

---

## Parallel Example: Phase 2

```bash
Task: "T005 Confirm the 17 inferred rows on a scratch build; record under R8 in research.md"
Task: "T006 Pin the locale to English in i18n/request.ts, i18n/config.ts, …"
Task: "T008 Raise --muted-foreground in app/iblai-styles.css to 4.5:1"
Task: "T011 Create e2e/run-report.ts"
Task: "T018 Build the FR-027 course list in lib/sis/sections.ts and hooks/use-sections.ts"
```

## Parallel Example: User Story 4

```bash
# The journey file first, beside the tasks that share no file:
Task: "T042 Rewrite e2e/journeys/students.journey.spec.ts for STU-01 to STU-19"
Task: "T047 Never claim none under a load error in components/sis/pagination-bar.tsx"
Task: "T052 Show a new enrollment at once in components/sis/students/enroll-dialog.tsx"
Task: "T055 Add credentialStatus to lib/sis/format.ts"
```

## Parallel Example: User Story 15

```bash
Task: "T107 Rewrite e2e/journeys/house.journey.spec.ts for HOUSE-01 to HOUSE-12"
Task: "T111 Name a previewed platform in components/house/organization-preview.tsx"
Task: "T112 Agent-only onboarding in lib/iblai/house-journeys.ts"
Task: "T113 checkoutUrl on CreditBalance in the paired SDK checkout"
```

## Parallel Example: User Story 16

```bash
Task: "T119 Drop devtools from src-tauri/Cargo.toml; MSIX wide-tile logo"
Task: "T120 Name the NAT checks in scripts/shell-test*.sh and scripts/shell-test*.ps1"
# T115 → T116 → T117 share src-tauri/src/lib.rs and run in order.
```

The other stories have one [P] task, their journey file; their D-row tasks share a page or
`messages/en.json` and run in order.

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1: the import, passing the six static gates unchanged.
2. Phase 2: English only, the harness, the gate, the accounts and seed, the course list, R8.
3. Phase 3: User Story 1.
4. **Stop and validate**: `pnpm test:e2e auth.journey` passes against the build that would ship on
   the throwaway platform. Everything else already runs as the first SIS did.

### Incremental Delivery

1. US1 to US4 (P1): sign-in, the shell, home and the student record. This is the first increment
   worth handing over.
2. US5 to US8 (P2): courses, Setup, the student's view, phones and assistive technology.
3. US9 to US15 (P3): staff, grades, groups, messages, credentials, reports, the sample school and
   onboarding.
4. US16 (P4): the native apps.
5. Phase 19: the gate joins `pnpm test`, then the named full run and the side-by-side walk.

Each story adds its fixes without breaking the ones before it; every journey file written so far is
re-run when a story lands.

### Parallel Team Strategy

After Phase 2, the P1 stories split cleanly: US1 (auth, providers, error pages), US2 (shell
components), US3 (home), US4 (student pages and tabs). Stories that edit the same file — home's
page (US3, US6, US7), the sidebar (US2, US15), the house components (US15, US16) — take turns on it.

---

## Notes

- [P] tasks touch different files, `messages/en.json` counted, and depend on no unfinished task.
- The [Story] label maps each task to its user story; every `D-nn` row and every journey ID appears
  in at least one task.
- `/speckit-implement` checks the feature's checklists first: 51 items are open in
  `checklists/consistency-and-tests.md`, `failure-and-privacy.md` and `ux-and-clarity.md`. These
  tasks take a position on the ones that shape them: CHK011 (T005), CHK013
  (HOUSE-09 simulated, T107), CHK015 (restores in `afterEach`), CHK017 (terms simulated, T014),
  CHK019 (one home per NAT ID, T120 and T121), CHK006 (D-21's badge step waits on T114).
- Leave each task with the tree green; the maintainer commits.
