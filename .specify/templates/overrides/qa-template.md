# QA Pass Q[N]: [WHAT WAS TESTED]

**Pass**: Q[N] · **Date**: [YYYY-MM-DD] · **Build**: [repo@commit, or the address and version tested]

**How**: [live, in headless Chrome through `npx @playwright/cli@latest`; the roles, widths and
states covered; the agents and the areas each took]

**Source**: [where the raw report is kept, when it lives outside this repository]

Each finding keeps the pass's own ID. **Seen** says how the pass knew: Confirmed live, Confirmed
live + code, Partly confirmed, or Code only (a code-only finding is "(inferred)" until confirmed).
**Answer** is one of:

- journeys — `→ SET-21` or `→ SET-21, SET-25` — each carrying `Q[N]/<ID>` in its trailing tags and
  failing before the fix;
- `→ Waiting: <entry>` or `→ Follow-up: <entry>`, the entry carrying `Q[N]/<ID>`;
- `→ Intended: <why>`, the Clarification that decided it carrying `Q[N]/<ID>`;
- `→ Gone: <where>`, for something the spec no longer has, the row or entry saying so carrying
  `Q[N]/<ID>`.

`pnpm e2e:gate` fails on a finding without an answer, a finding the spec doesn't tag, an answer
naming a journey that doesn't carry the tag, and a tag that names no finding. No real platform,
person, key or email: the platform the pass used is "the QA platform".

## Findings

| ID       | Severity | Seen   | Finding                      | Answer         |
| -------- | -------- | ------ | ---------------------------- | -------------- |
| [AREA-1] | [High]   | [Seen] | [What happens, in one line.] | [→ JOURNEY-ID] |

## Checked and Fine

| ID   | Check                                     | Answer         |
| ---- | ----------------------------------------- | -------------- |
| OK-1 | [What the pass tried and found working.] | [→ JOURNEY-ID] |
