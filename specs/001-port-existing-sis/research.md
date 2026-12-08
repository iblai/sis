# Research: Port the First SIS

Each decision resolves an open point of the plan's Technical Context or a requirement whose method
the spec leaves open. Format: Decision · Rationale · Alternatives considered.

## R1. How the code comes over

- **Decision**: Import `iblai/sis` at `42a9317` with `git archive` from the repository (its GitHub
  remote or any clone), then apply `reference/first-sis-uncommitted.diff` with `git apply`. Leave
  out what is secret, generated or superseded: `.env*`, `iblai.env`, `e2e/.env.development`,
  `playwright/`, `test-results/`, `.next/`, `node_modules/`, `.vercel/`, `.mcp.json`,
  `tsconfig.tsbuildinfo`, `TODOS.md` (now the spec's Waiting on the Platform), `e2e/COVERAGE.md`
  and `e2e/coverage.json` (replaced by the spec's journey IDs, R3), and `AGENTS.md` with its
  `CLAUDE.md` link (agent guidance comes from the constitution; lines worth keeping are proposed
  to the maintainer, never written). Prove the import passes the six static gates unchanged,
  then refactor in place, story by story.
- **Rationale**: FR-005 (copy what is needed, no machine paths); SC-004 needs a side-by-side
  walk, which a file-for-file starting point keeps readable; the diff was taken against
  `42a9317`, so it applies cleanly.
- **Alternatives**: rewriting from scratch (760 KB of working code; parity would be guesswork);
  a submodule of the first SIS (two trees for one app).

## R2. Versions

- **Decision**: Keep the first SIS's exact dependency set and lockfile — Next.js 16.4.6, React
  19.3.0, `@iblai/iblai-js` 3.1.0 (exact; 4.0.2 from 2026-12-07, a change of its own),
  next-intl 4.14, Vitest 5, Playwright 1.63, Tauri 2.12 — on Node.js 26 and pnpm 12, with its
  `pnpm-workspace.yaml` (one hoisted copy of each
  `@iblai/*` package). Any upgrade is a change of its own that re-runs every journey; the
  security floors of R22 move only the packages an advisory names.
- **Rationale**: constitution VI and Platform & Stack Constraints; the lockfile passed the first
  SIS's gates.
- **Alternatives**: the base repo starter's versions (`@iblai/iblai-js` ^2.85.1, older than what
  the first SIS runs).

## R3. One test per journey (FR-050)

- **Decision**: A gate script reads the journey IDs from `spec.md` (lines `N. **ID** — …`), the
  test titles from `e2e/journeys/**/*.spec.ts` (`"ID · …"`), and the routes from
  `app/**/page.tsx` and `app/**/route.ts`, and fails on a journey without a test, a test
  without a journey, a duplicate, or a route no journey visits. It replaces the first SIS's
  `coverage.json` ledger and keeps its line-reach measure, which constitution VI holds at ≥ 95 %; `pnpm test`
  runs it, as the first SIS ran its own, once every story has its tests (tasks T123); until then
  `pnpm e2e:gate` lists what is missing.
- **Rationale**: one source of truth — the spec — instead of a second ledger that drifts.
- **Alternatives**: keeping `coverage.json` (old IDs, a duplicate list).

## R4. Platform states on demand (FR-053)

- **Decision**: Tests answer the platform's responses at the network boundary with Playwright
  route handlers — 401 mid-page, 403, 429 with a wait, 500, no connection, a list changed by
  another admin, a newer school-data version, an unknown id, an operator setting off — one helper
  per state, as the first SIS's house journey already did for platform-wide states.
- **Rationale**: the throwaway platform can't produce these on demand, and every error journey
  needs its test.
- **Alternatives**: a mock platform server (a second implementation of the platform to keep true).

## R5. Test accounts (FR-051)

- **Decision**: Extend the first SIS's `e2e:accounts` script, which creates accounts with the
  throwaway platform's token, to an admin, a second admin (the target of Make Admin and Remove
  Admin) and a student. The community-only account is a real account created once by signing up
  through the sign-in app, the one exception constitution 6.0.0's Platform & Stack Constraints
  allow for the sample school's journeys, so it holds only the community platform; its
  credentials join the others in the gitignored e2e environment file. Other platform-wide states (a platform the
  person doesn't hold; the community platform plus one other) are simulated per R4.
- **Rationale**: a platform token can't make an account that belongs only to the community
  platform; a real one exercises the sample school as visitors see it.
- **Alternatives**: simulating the community-only state for every House journey, which would
  never touch the real sample path.

## R6. Journeys that pass through email (FR-056)

- **Decision**: As clarified on 2026-12-01: AUTH-22 (an invited person signs up) and AUTH-23 (a
  password reset) run automatically up to the email — the invitation sent, the reset requested —
  and pass there. The steps in the email and the sign-in app are a numbered list under each ID in
  `e2e/hand-checks.md`, checked by hand before each release and recorded in its hand-over. Once the DM's AgentMail API lets a test read the email, both
  run end to end and their lists go.
- **Rationale**: FR-056 and the clarification of 2026-12-01.
- **Alternatives**: a catch-all mailbox read over IMAP or a hosted test-mail service (the first
  version of this plan), set aside by the clarification until AgentMail is available; stopping at
  the request with no hand check, as the first SIS did.

## R7. The course list (FR-027, D-36)

- **Decision**: The list is the DM course search, read to its last page, joined with every course
  the school has placed in a term (`sections` in the school data). A placed course the search
  doesn't return takes its name, number and run from the learning platform's course metadata —
  one read per such course, all before the first view, since no course list is paged; the edX proxy's limit of 600 reads a minute bounds them: past it the reads are throttled, ERR-03 waits, and the list fails when they keep failing, a risk accepted for a school with that many placed courses the search doesn't list until a course-run list per platform exists (Waiting on the Platform) — and its dates from Studio when a page
  shows them. The Course card always reads the stored placement by course id (D-43).
- **Rationale**: no new endpoint; past terms and courses with closed enrollment stay reachable;
  the uncommitted work's fix for Studio's timeout stays.
- **Alternatives**: storing course names in the school data — the first SIS's parser keeps only
  known fields, so it would drop them on its next save while both apps share the platform;
  Studio's own list — it outlasts the DM proxy's 20-second timeout for edX global staff.

## R8. Confirming the inferred differences

- **Decision**: Before implementing a difference marked "(inferred)" — D-05, D-07, D-18, D-23,
  D-29, D-31, D-37, D-38, D-39, D-46, D-48, D-49, D-50, D-60, D-71, D-74, D-75 — reproduce the
  first SIS's behaviour on a scratch build of `42a9317` plus the snapshot against the throwaway
  platform (never the `sis` checkout's own working tree), and record the result here. A row that
  doesn't reproduce is removed from spec.md in place, and its journeys keep their text.
- **Rationale**: the spec's assumption; a fix for a behaviour that doesn't happen is scope without
  value.
- **Results** (T005, 2026-12-01; "simulated" is a Playwright route answer, writes answered locally):
  - D-05 reproduces: "staff" in ⌘K highlights Invite Staff (the Create group renders before Go To
    in `components/sis/command-palette.tsx`); Enter opens `/staff?invite=1`.
  - D-07 reproduces: the top bar's Account › Onboarding copies `<origin>/onboarding/<agent>`, with
    no platform; only the SIS's `PlatformAccountSheet` passes the SDK a base path.
  - D-18 reproduces (simulated): after a successful Add, a failed refetch shows "Couldn’t load
    this" but keeps Add and Add All, and the next Add writes `users_to_set` from the stale list.
  - D-23 not confirmed: course email is off on the throwaway platform (403 "Email is not enabled
    for this course."), so no schedule exists; the row stays on the code reading (R11).
  - D-29 reproduces: with the second group's read held, the dialog keeps the first group's count
    and Issue goes to its member (`useUserGroupQuery(...).data` keeps the previous result).
  - D-31 reproduces (simulated): with the list running and the detail completed, the pill says
    Completed, Run stays disabled and spinning, and the detail is polled every 5 s without end.
  - D-37 reproduces: an enrollment made from the record shows only after a reload
    (`createCourseInvitation` invalidates the DM slice; the tab and the roster read the LMS one).
  - D-38 reproduces: Setup's School address and the Record's Student ID revert on a tab switch.
  - D-39 does not reproduce: with the course list held 10 s, a real course page sampled 31 times
    over 16 s never showed "Course Not Found" (the page gate waits for both sources). Removed.
  - D-03 does not reproduce (2026-12-02, US2): on the imported build, a Pixel 7 tap, and a click,
    on the menu button right after a sheet row navigated opens the sheet. Removed; SHELL-08 keeps
    its text.
  - D-46 reproduces (simulated): a member's home lists an active enrollment on another org
    (`components/sis/students/my-sections.tsx` filters on `is_active` only).
  - D-48 reproduces: a password sign-in from a deep link lands on home. The sign-in app returns
    `redirect-path=%2F`, which `resolveSsoRedirectPath` prefers to the saved page; a silent return
    carries none, and the saved page wins without its fragment. The storage keys already match
    (`redirect-to`), so R10's key mismatch is not the cause here.
  - D-49 reproduces, its ignore half: after one round trip `ibl_login_timestamp` is past
    `ibl_logout_timestamp`, so web-utils' `redirectToAuthSpa` skips the next 401 (no caller passes
    `forceRedirect`); the first 401 returns to `/`, not the page. No endless spin was seen.
  - D-50 reproduces (simulated): a membership read answering 500 makes the SDK post `self-link` for
    the address's platform four times, then sign the person out; after the next sign-in, about 30 s
    of loading, then "No access to this platform". A list without the platform posts the join too.
  - D-60 reproduces (simulated 100+ groups): the tab lists no guardians and Add Guardian makes a
    second "Guardians of <student>" group (`hooks/use-guardians.ts` reads one page of 100).
  - D-71 reproduces (simulated agent-only form): Continue lands on home and straight back on
    onboarding; nothing is ever submitted.
  - D-74 and D-75 not confirmed: native, with no Tauri build and webview automation here; they stay
    on the code reading (`src-tauri/src/lib.rs`: no new-window handler; `allowed_nav` refuses a URL
    without a host, `blob:` included, and nothing handles downloads).
  - A group holding someone who has left the platform takes no change: the DM answers 400
    "non_field_errors: User with ID <id> does not exist or does not belong to platform <key>.",
    shown raw; removing the departed member works. The spec's Edge Cases line says so now.
  - Course report downloads open without sign-in: a file on the learning platform's media path
    answered a request with no cookie or token, 200 `text/csv`. RPT-07's links are absolute
    (`instructorReports` in `lib/sis/lms-api.ts` prefixes the learning platform's host to a
    host-relative URL): rechecked live 2026-12-02, after T005 had read `reports/page.tsx` alone and
    reported them relative.
  - Left on the platform: the test student's enrollment in one extra course and its invitation,
    which the proxy can't undo (the Drop gap; FR-052).

## R9. Sign-in landing and expired sessions (D-48, D-49)

- **Decision**: The landing takes the page saved before sign-in first, then an explicit return
  path from the sign-in app other than `/`, then `/` — each accepted only as a plain same-origin
  path — and the page is saved under the key the landing reads (R10). Every "not signed in"
  answer triggers one sign-in round trip, shared by concurrent failures and forced past the SDK's
  login guard (R10).
- **Rationale**: the first SIS's resolver lets the sign-in app's default `/` beat the saved deep
  link (`lib/iblai/sso-redirect.ts:20-21` at `42a9317`), and the SDK's default keys for saving and
  reading that page don't match.

## R10. What the SDK allows for the SDK-touching differences

Read at web-utils 3.0.2, web-containers 2.1.0 and data-layer 2.1.0; on 2026-12-07 every claim
below still held at 3.2.0, 3.0.2 and 2.4.0 (`@iblai/iblai-js` 4.0.2), line numbers aside.

- **Membership outage (D-50) — the SIS alone.** The SDK's platform provider has no switch that
  stops it joining a person to the platform in the address, and it reads a failed membership
  lookup as "member of nothing" (`web-utils/src/providers/tenant-provider.tsx:202-216, 487-545`).
  Decision: the SIS reads the membership list itself (the data layer's `useUserPlatformsQuery`)
  and shows the error with Try Again when that read fails; it hands the provider only a platform
  the list holds, with the custom-domain override off; it renders the "not a member" preview
  outside the provider; and it gives the provider its own sign-in function, which turns the
  provider's log-out redirect and its `onAuthFailure` into that same error. A root fix in the SDK
  (report the failed read; a switch for joining) is a follow-up, not a dependency.
- **Expired sessions (D-49) — the SIS alone.** `redirectToAuthSpa` silently skips the redirect
  when a sign-in is newer than the last sign-out and the access token hasn't expired; its
  `hasNonExpiredAuthToken` option is ignored; `forceRedirect: true` skips the check
  (`web-utils/src/utils/auth.ts:332, 416, 456-487`). Decision: one SIS sign-in function with a
  latch, shared by every caller — the data layer's 401 handler, both providers' redirect props,
  the chat socket's 401, the platform switch — calling `redirectToAuthSpa` with
  `forceRedirect: true`, `logout: false` and `redirectPathStorageKey: "redirect-to"`. A 401
  within a minute of the sign-in landing receiving a session, before any request has succeeded
  since (`signInReturned`, `LOOP_WINDOW_MS`, `signInWorked` in `lib/iblai/sign-in.ts`), shows an
  error instead of looping; someone who came back without a session starts a new trip (Q2/ENTRY-1),
  and so does a sign-out and in. No token refresher is passed.
- **Upgrade dialogs (D-21) — the SIS alone.** `UpgradePackageModal` given a checkout link
  (`checkoutUrl`) draws one Free card and loads no plans; `CreditBalance` takes no link, so its
  Upgrade opens the plan list (`web-containers/src/components/credit-balance.tsx:50-58, 389-404`).
  Decision (rei, 2026-12-08, replacing a paired SDK change that would have given `CreditBalance` the
  link): the SIS's dialog takes no link either, so every entry opens the plan list. The platform
  returns a plan's checkout to the `redirect_url` stored with its attempt, as it returns the direct
  join to its own (`_build_redirect_url` in the DM's `services/stripe/main.py`), so the way back
  through the sign-in app is unchanged.
- **A previewed platform's name (D-51) — the SIS alone.** `useTenantMetadata` reads only the
  person's own platforms; the data layer's `useGetTenantMetadataQuery([{ org: key }])` reads the
  public `GET /api/core/orgs/<key>/metadata/`, open to anyone, and returns `platform_name`
  (`data-layer/src/features/tenant/api-slice.ts:19-22, 71-77`). Decision: use it, show the key
  until the name arrives, and never hold the preview back for it — an unknown key keeps it loading
  for about 31 seconds while the data layer retries.
- **The sign-in landing (D-48) — the SIS alone.** `SsoLogin` accepts a `resolveRedirectPath`, and
  its own order already puts the saved page first (`web-containers/src/components/sso-login.tsx:179, 203`).
  But `redirectToAuthSpa` saves the page under `redirect_to` by default, while `SsoLogin` reads
  `redirect-to` (`web-utils/src/utils/auth.ts:403, 552`), so with both defaults the saved page is
  never found. Decision: every sign-in redirect passes `redirectPathStorageKey: "redirect-to"`, and
  `SsoLogin` gets the SIS's resolver (R9).
- **User mode's Account and the onboarding link (D-04, D-07) — the SIS alone.**
  `UserProfileDropdown` takes `showAccountTab` and `onboardingBasePath`
  (`web-containers/src/components/user-profile-dropdown`); without the base path its account
  window copies `<origin>/onboarding/<agent>`. Decision: `showAccountTab` follows Admin mode, and
  the dropdown gets the base path the footer's `PlatformAccountSheet` already passes.
- **Asking before the avatar menu's exits (D-85) — the SIS alone.** `UserProfileDropdown`'s Log Out
  only calls `onLogout`, and Organizations calls `onOrganizationsClick` instead of opening the
  platform chooser when one is passed (web-containers 2.1.0). Decision: with unsaved changes both ask
  "Leave without saving?" first, then sign out or open the chooser as SHELL-33 says; Leave turns off
  the page's browser prompt first.
- **Chinese in the Profile dialog — needs an SDK change, outside this port.** The dialog's Language
  list is fixed to English, Spanish and French (`web-containers/src/components/profile/index.tsx:937-941`),
  though the SDK's own strings already ship in Chinese. While the SIS is English only it doesn't
  matter; the spec's Out of Scope keeps it for the languages' return.

Paired SDK changes follow from this research and the review of 2026-12-02: the shared-component fixes Follow-ups Outside This Feature marks "this feature" (D-90's avatar initials, D-120 to D-123).

## R11. Scheduled emails (D-23)

- **Decision**: Read each scheduled email's subject and send time from the Open edX schedule
  shape (`course_email.subject`, `task_due`), and let the sample school answer in that same shape;
  confirm on the throwaway platform before the change (R8).
- **Rationale**: the first SIS read `courseEmail.subject` and `schedule`, a shape only its own
  sample answered.

## R12. A running report (D-31)

- **Decision**: Poll the running report's own status until it ends, and drive both its pill and
  its Run button from that status; stop polling when the page closes.
- **Rationale**: the first SIS drove the button from the list while polling the report, so the
  button could spin after the report finished.

## R13. Unsaved changes across tabs (D-38)

- **Decision**: Keep tab panels mounted on course Settings, a student's Record tab and Setup, and
  key each Setup list on its own data, so saving one list doesn't reset its sibling; a student's
  other tabs still remount, so Grades returns to the current term (STU-46).
- **Rationale**: the tab component unmounts inactive panels by default, which drops edits.

## R14. English only (FR-022, D-80)

- **Decision**: Pin the locale to `en`. `i18n/request.ts` stops reading the shared
  `openedx-language-preference` cookie and `NEXT_LOCALE` and always loads `messages/en.json`;
  `SUPPORTED_LOCALES` keeps `en` alone; `components/language-preference-sync.tsx` and its mount in
  `app/platform/[tenantKey]/layout.tsx` go, so nothing writes language cookies or refreshes for a
  profile language; `messages/es.json`, `fr.json` and `zh.json` are deleted. Every string stays a
  key in `en.json` (714 at `42a9317`); `pnpm typecheck` fails on a missing one (`global.d.ts`
  types the messages from `en.json`), and `scripts/validate-i18n.mjs` on a banned word, an empty
  value, an ASCII apostrophe or a label not in Title Case (constitution V). The shared ibl.ai components take the same `en` locale, so no page mixes
  languages; LANG-08 sets the browser, the shared cookie and the profile to Spanish and expects
  English everywhere. If an SDK component turns out to read the shared cookie itself, the fix
  goes to the SDK (constitution I).
- **Rationale**: at `42a9317` the locale comes from the shared cross-subdomain cookie before the
  app's own (`i18n/request.ts`), so a language chosen in any ibl.ai app switched the SIS even
  without the sync; removing the sync alone would leave that path. Keeping the keys makes the
  languages' return a catalog change, not a rewrite (constitution V).
- **Alternatives**: inlining the strings (a rewrite now and again later); keeping the three
  catalogs unused (they drift, and `i18n:check` would hold them to keys nothing reads).

## R15. The native shells (D-74 to D-79)

- **Decision**: In the Tauri shell, open new-window requests in the system browser; save
  downloads; send navigations the desktop window refuses to the system browser; bundle an offline
  page with Retry; route the `/mobile-sso-login` return to the sign-in landing; build releases
  without the inspector; add the MSIX wide-tile logo.
- **Rationale**: the shell sets no new-window handler (`git grep on_new_window 42a9317 --
src-tauri` finds nothing) and treats blob downloads as navigations.
- **Status**: withdrawn 2026-12-05 — the SIS is web only; the native apps, their journeys and D-74 to D-79 left the spec.

## R16. Page-load measure (SC-009)

- **Decision**: The journeys record, per page, the time from navigation to the first complete
  view (the moment the page's loading gate opens) and print a summary with each named run; it is
  a reported measure, not a merge gate.

## R17. Muted text contrast (D-73)

- **Decision**: Raise the muted text colour to at least 4.5:1 on white and on `#f5f7fb` while it
  still reads as secondary; the accessibility check then excludes nothing. If the colour comes
  from a shared SDK component, the change goes to the SDK through a paired checkout.

## R18. Test evidence (FR-059)

- **Decision**: Traces, videos and saved sign-ins stay in gitignored folders on the machine that
  ran the journeys; nothing uploads them; a failure report names files, not their contents.

## R19. Native journeys and FR-050

- **Decision**: The shell scripts assert, unattended, every native check they can: launch on the
  live host, the navigation table, both sign-in returns, deep links, downloads, the offline page.
  The steps that need a person at the device — a system security prompt on install, a Google or
  Apple sign-in sheet, a phone install — are printed as numbered checklist items carrying their
  journey ID, and recorded in each native release's hand-over.
- **Rationale**: no tool drives operating-system prompts and sign-in sheets reliably; the first
  SIS's touch scripts already work this way.
- **Alternatives**: device automation frameworks per platform, heavy for a handful of steps.
- **Status**: settled — FR-050 names these steps: the device prompts and sheets (NAT-01, NAT-02,
  NAT-04, NAT-08), a signed-in session inside the app (NAT-06, NAT-07, NAT-09, NAT-13), and on iOS
  and Android new-tab links, the save or share sheet, the notch, bounce and back key (NAT-11,
  NAT-12, NAT-14). Withdrawn 2026-12-05 with the native apps: the SIS is web only.

## R20. Alignment (constitution I)

- **Decision**: The helper that opens pages for the journeys measures alignment on every page it
  opens, at desktop and phone width: the top bar's first item, the page title and the outer edge
  of each box in the main column start on one x within 1 px, and the top bar's right cluster ends
  where the content's right edge does. It measures what is painted (text ranges, borders and
  backgrounds), not boxes, and a miss fails the journey.
- **Rationale**: constitution I ("checked with `getBoundingClientRect`, not by eye") and the
  workspace rule to line up what is painted; one check in the shared helper covers every route
  without a test of its own.
- **Alternatives**: a separate alignment suite (a second walk of every page); screenshots judged by
  eye, which the rule forbids.

## R21. Cohort moves through user-group links (D-109)

- **Decision**: A cohort move changes only the student's own membership: the SIS reads the old
  group's links (`GET /api/core/user_groups/link/?group_id&platform_key&query=<username>`), finds
  the student's by `user_id` and deletes that link by its own id
  (`DELETE …?id=<link id>&platform_key`), then adds one to the new group
  (`POST …` `{id: <group id>, platform_key, user_id}`) — never a whole member list.
- **Rationale**: probed on the throwaway platform on 2026-12-02: the POST answers 201, the GET
  `{count, next_page, previous_page, results: [{id, user_id, …}]}`, the DELETE 200; a DELETE sent
  with a JSON `Content-Type` and no body fails at the gateway ("Failed to fetch"), so the SIS sends
  none. `id` names the group on POST and the link on DELETE.
- **Alternatives**: `users_to_set`, which writes the whole list and undoes another admin's change
  landing meanwhile; a POST with `active: false`, not probed, since the DELETE does the job.

## R22. Dependency advisories (FR-080, FR-081)

- **Decision**: Clear each advisory where it enters: a floor per vulnerable major in
  `pnpm-workspace.yaml` `overrides:` (`<name>@<major>: ^<patched>`, the highest patched release
  among its advisories), its comment naming what asks for the old release — the base repo
  starter's form — then `pnpm install`, which moves those packages alone. An advisory with no
  fixed release goes to `auditConfig.ignoreGhsas` with its reason. `security.yml` runs
  `pnpm audit` at every severity.
- **Rationale**: On 2026-12-08 Dependabot listed 42 alerts and `pnpm audit` 51 advisories in 18
  packages, all transitive — through `@iblai/iblai-js` (web-containers, mcp, data-layer), the
  `shadcn` CLI (kept for `app/globals.css`'s `shadcn/tailwind.css`) and `release-it` — and no SIS
  file imports one. Eight fixes lie outside what their parents allow: the SDK's exact dompurify,
  katex, `@tiptap/core` and zod 4, refractor's `~1.27.0` prismjs, release-it's exact undici,
  pac-proxy-agent's exact get-uri (basic-ftp 5), and minimatch, fixed only in 11. The floors move
  those 18 packages and what their new releases need (commander 15, minimatch 11's glob matcher),
  so R2's set holds otherwise, and they change no component's code (constitution I); the SDK is
  frozen (T196). Checked across majors: get-uri 8.0.2 is 8.0.1 with basic-ftp `^6.2.4` alone, and
  minimatch 11 only drops Node 18. `@tiptap/core` 3.35.2 runs over web-containers' `@tiptap/pm`
  3.20.4, which only re-exports prosemirror; the lockfile's prosemirror modules already meet pm
  3.35.2's ranges, so pnpm's peer warning changes no code. zod 3 (GHSA-mrhx-c7xc-m3w5: an array
  schema keeps every failing element's issue) has no fix below 4.6.6; data-layer carries no zod,
  web-utils bundles its own for two object schemas and a string, web-containers' zod users declare
  no array schema, the SIS imports none, and no server parses with it.
  The old gate failed on critical only, and the rest piled up unseen.
- **Alternatives**: a full `pnpm update` (every package in range moves, a change of its own under
  R2); waiting for the SDK (frozen); bumping parents (release-it 21.2.0 fixes undici, not
  basic-ftp); aliasing zod 3 to zod 4 (runs SDK code written for zod 3 on zod 4); dropping shadcn
  (it supplies a stylesheet).

---
