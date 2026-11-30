# Quickstart: Validate the Port

How to prove the port works end to end. Commands run from this repository's root; nothing here
names a path on a particular machine. Details live in the contracts and the data model.

## Prerequisites

- Node.js 26 and pnpm 12; for the native shells, Rust stable and Tauri 2's system prerequisites.
- A clone of `iblai/sis` (for the import), reachable as `<first-sis>`.
- A throwaway ibl.ai platform with a token that can create accounts — never a real school; the
  community platform only for the sample school's journeys, which write nothing there.

## 1. Import the first SIS

1. Export `42a9317` from `<first-sis>` into this repository with `git archive`, leaving out what
   research R1 lists (secrets, generated output, `TODOS.md`, the old coverage ledger, the old agent
   files).
2. Apply `specs/001-port-existing-sis/reference/first-sis-uncommitted.diff` with `git apply`.
3. `pnpm install --frozen-lockfile`

**Expected**: the import is the first SIS file for file, plus the uncommitted work; no file
contains a secret or a machine-specific path.

## 2. Configure the throwaway platform

Copy `iblai.env.example` to `iblai.env` and fill in the throwaway platform's values; the e2e
environment file comes from `pnpm e2e:accounts` (step 4). Neither file is ever printed or
committed.

## 3. Static gates

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm i18n:check && pnpm test:coverage && pnpm build
```

**Expected**: all pass on the bare import before any change, and on every change after it; every
pure module a change touches holds at least 95 % line coverage, and pages and components are
proven by their journeys (constitution VI); `pnpm test` includes the journey gate once every story
has its tests (tasks T123), and until then `pnpm e2e:gate` lists what is missing (contract: journey
tests).

## 4. Accounts and seed

```bash
pnpm e2e:accounts
pnpm exec playwright test --config e2e/playwright.config.ts --project=setup-chromium
```

**Expected**: the admin, second admin and student exist on the throwaway platform; the
community-only account exists from its one-time sign-up and holds only the community platform,
where the sample school's journeys run and write nothing; the seed is in place, and a second run
changes nothing.

## 5. Journeys

```bash
pnpm build && pnpm start          # the build that would ship
pnpm test:e2e                     # desktop journeys and the phone pass
```

**Expected**: the run report lists every journey as passed or skipped-with-reason, none failed;
the accessibility and alignment checks find nothing (research R20); no page scrolls sideways at
320 or 412 px; the page-load summary shows 95 % of pages complete within 10 seconds. Name this run —
build, browser, counts — in the hand-over, with the hand-checked steps of AUTH-22 and AUTH-23
(research R6) before a release.

## 6. Native shell

```bash
pnpm shell:smoke
```

**Expected**: on Linux, macOS and Windows, the checks named `NAT-…` pass; `pnpm shell:touch` (and
its iOS, Android and Windows variants) runs the live app and prints the steps a person confirms.
To work on the web app inside the shell, point the shell's dev URL at the local server for that
run only.

## 7. Side-by-side walk (SC-004)

Run the journeys without a `D-nn` tag against the first SIS's build of `42a9317` plus the snapshot
and against the port, on the same throwaway platform, with the accessibility and alignment checks
off for the first SIS's build, and compare the results; each journey ends the same way in both.
