---
name: "speckit-qa"
description: "Run a QA pass on the build that would ship, or take a QA report, and fold every finding into the feature's spec: the pass is kept as specs/<feature>/qa/Q<n>-<date>.md, each finding is answered by a tagged journey, a Waiting on the Platform or Follow-up entry, a recorded decision or a removed feature, and pnpm e2e:gate holds it. Use after /speckit-implement and before a release, or when handed a QA report."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "ibl.ai/sis"
  version: "1.0.0"
user-invocable: true
disable-model-invocation: false
---

## User Input

```text
$ARGUMENTS
```

The input is a QA report to file (pasted, or a path to it), or empty to run a pass. Consider it
before proceeding.

## 1. The Feature

Run `.specify/scripts/bash/check-prerequisites.sh --json --paths-only` from the repository root:
`FEATURE_SPEC` is the spec, and the passes live in `FEATURE_DIR/qa/`. The new pass is `Q<n+1>`,
after the highest `Q<n>-*.md` there.

## 2. The Pass

Given a report, go to 3. Otherwise run a pass on the build that would ship (`pnpm build`, then
`pnpm start` on a free port: check it with `ss -ltnH 'sport = :<port>'` first, and never stop a
server you didn't start), on the throwaway platform with the e2e accounts, the way
`/iblai-vibe-ops-test` "The whole app, headless" drives it: live, `npx @playwright/cli@latest`,
headless Chrome, one command at a time, never a crawler script.

- Every route of the spec's Route Inventory, as each role it names (admin in Admin mode, admin in
  User mode, member, and the community-only person on the sample school), at 320 px, 412 px and
  desktop width.
- On each page: every control; the states the spec names (empty, failed, offline, refused, long
  text, an emoji in a name); every write saved, reloaded and checked; every form left with unsaved
  changes; the console and the failed requests; and the constitution's checks: accessible names,
  the page's title, where the loading indicator sits, copy and vocabulary, raw errors, plurals,
  input that should be refused.
- A whole-app pass splits the app by the spec's user stories across blind agents and merges what
  they find; an agent never sees an earlier pass or its answers.
- A finding says what was done, what happened, what should have, and the file and line when the
  cause is known; it is Confirmed live, Confirmed live + code, Partly confirmed or Code only.

## 3. The QA File

Resolve the template with `.specify/scripts/bash/resolve-template.sh qa-template` and write
`FEATURE_DIR/qa/Q<n>-<date>.md`: one row per finding, keeping the pass's own IDs, and an `OK-n` row
per check that passed. Leave out real platforms, people, keys, emails and screenshots (constitution
IV): the platform the pass used is "the QA platform".

## 4. Triage: An Answer for Every Row

Read the whole spec first. For each row, take the first that fits:

1. **Already answered**: a journey describes the right behaviour. Answer `→ <ID>` and add
   `Q<n>/<ID>` to that journey's trailing tags.
2. **A fix**: amend the journey that covers it, or add one with the next unused number of its user
   story, so that it fails on today's build and passes after the fix; in a port, add a Deliberate
   Differences row ("(inferred)" for a code-only finding). Tag the journey; a rule that holds on
   every page becomes a functional requirement too.
3. **Not this app's**: the platform's gap goes under "Waiting on the Platform", the SDK's or the
   sign-in app's under "Follow-ups Outside This Feature". Answer `→ Waiting: <entry>` or
   `→ Follow-up: <entry>`; the entry carries the tag.
4. **Gone**: the spec no longer has the feature. Answer `→ Gone: <row or entry>`, which carries
   the tag.
5. **A decision**: the spec contradicts the finding, or fixing it changes what the product does.
   Ask the maintainer with AskUserQuestion — the finding, the spec's line, the consequence of each
   option — record the answer in Clarifications under today's session with the tag, and answer
   `→ Intended: <why>` or as a fix.

A class of defect the constitution doesn't rule out yet is proposed as an amendment through
`/speckit-constitution`, never written into it directly.

## 5. Check and Hand Over

- `pnpm e2e:gate` reports no QA error; each new journey shows "has no test" until its task lands.
- `/speckit-analyze`, then `/speckit-converge` to turn the new and changed journeys into tasks.
- Report the count per kind of answer, the decisions asked, the amendments proposed, and the run
  the pass used (build, browser, roles, widths).
