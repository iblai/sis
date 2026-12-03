# Contract: Journey Tests

How the spec's journeys become tests, and what the journey gate holds every change to (FR-050 to
FR-059).

## Titles and files

- One test per journey ID, titled `"<ID> · <short sentence>"` — for example
  `"STU-12 · the pending invitations banner counts a new invitation"`.
- One file per user story under `e2e/journeys/` (`auth`, `shell`, `home`, `students`, `courses`,
  `setup`, `member`, `devices`, `staff`, `grades`, `groups`, `messages`, `credentials`,
  `reports`, `house`). Native journeys (NAT) live in the shell scripts (below), except NAT-16, a browser journey.
- Shared steps live in `e2e/helpers.ts`; a test opens pages with the helper that records which
  route it visited.

## The journey gate

`pnpm test` runs it once every story has its tests; until then `pnpm e2e:gate` lists what is
missing. It reads the journey IDs from `specs/001-port-existing-sis/spec.md`, the
test titles from `e2e/journeys/**/*.spec.ts` and the NAT check names from the shell scripts, and the
routes from `app/`, and fails when:

- a journey has no test, or more than one, except FR-050's native steps, printed as a checklist;
- a test or check names no journey in the spec;
- a route has no journey that visits it, or a query parameter of the Route Inventory none that names it;
- the journeys reach under 95 % of the app's lines (the first SIS's measure, kept; constitution VI).

## Accounts and data

- The throwaway platform, never a real school; the community platform only for the sample
  school's journeys, which write nothing there (constitution 6.0.0). Accounts made by script with
  the platform's token: an admin, a second admin, a student; plus one community-only account made
  once through sign-up (research R5). Credentials live in the gitignored e2e environment file and
  are never printed.
- A seed before every run, idempotent, that puts the test accounts back as FR-051 has them
  (FR-052): a school year and term in 2099 (never current), a grade level with its cohort group,
  the default student fields, the test student's required values, one enrollment, in a course
  with graded work when the platform has one, and a completed report (FR-054).
- Each test undoes what it changes; what the platform can't undo (FR-052) happens only there. An
  enrollment, which the SIS can't drop, is simulated: Enroll in a Course (STU-42), the roster's
  Enroll and Import (CRS-22, CRS-25) and Add Teacher (CRS-44).

## States on demand

Route handlers answer the platform for every state FR-053 lists (research R4): an expiry
mid-page, throttling, server errors, lost connections, a read that never answers, each refusal
shape ERR-07 names, an operator setting off, a list changed meanwhile, a newer school-data
version, an unknown id, a checkout's return, the shell's platform settings, more than one
platform, a current and a past term, a logo that can't load, a long or empty directory, the lists
FR-052 leaves either side of their cap, a missing Student Field, pending course invitations, a
student without an id, a grade with no letter, an unlisted report state, late analytics, and the
community platform's and the preview's membership lists.

## Skips

A skip is allowed only for FR-054's preconditions, which only the platform's operator sets — a
credential defined, the gradebook on, a course with graded work — and names it ("no credential
defined on the platform"); every other state is seeded or simulated. The run report counts skips
apart; a skip never counts as a pass, so a story with a skipped journey isn't done on that
platform (constitution VI).

## Runs

- Desktop: every journey not tagged `@phone`, in Chromium.
- Phone (Pixel 7): the journeys tagged `@phone` (SHELL-07 to SHELL-09, SHELL-12, SHELL-15,
  SHELL-28, X-01, X-02 and each story's phone journey) at 412 px; X-01 opens every page and dialog
  at 412 and 320 px for sideways overflow and accessibility.
- Accessibility: axe at WCAG 2.1 AA on every page and dialog the journeys open, nothing excluded.
- Alignment: every page the journeys open is measured on what is painted (research R20).
- Against the build that would ship, on the throwaway platform, on a developer's machine — not in
  continuous integration.

## Run report

Each run prints: the build (commit or snapshot), the browser, journeys passed, skipped (with
reasons) and failed, the duration, and the page-load summary (research R16). The hand-over names
that run. Traces, videos and saved sign-ins stay in gitignored folders and are never uploaded.

## Native journeys (NAT)

`pnpm shell:smoke` and the `shell:touch` scripts name their checks `"NAT-xx · …"`. Checks a script
can assert run unattended; FR-050's steps that need a person at the device — a system security
prompt, a Google or Apple sign-in sheet, a phone install (NAT-01, NAT-02, NAT-04, NAT-08), a
signed-in session inside the app (NAT-06, NAT-07, NAT-09, NAT-13), and on iOS and Android new-tab
links, the save or share sheet, the notch, bounce and back key (NAT-11, NAT-12, NAT-14) — are
printed as a numbered checklist with the journey ID and recorded in the native release's
hand-over (research R19).

## Email journeys (AUTH-22, AUTH-23)

Their tests run up to the email — the invitation sent, the reset requested — and pass there. The
steps in the email and the sign-in app are a numbered list under each ID in `e2e/hand-checks.md`,
checked by hand before each release and recorded in its hand-over, until the DM's AgentMail API
lets the tests read the email (FR-056, research R6).
