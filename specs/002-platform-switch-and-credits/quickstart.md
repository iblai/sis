# Quickstart: Platform Switch and Credits

Prerequisites: the throwaway platform and test accounts of spec 001 (`pnpm e2e:accounts`); a
second platform the admin and member accounts both belong to; the community-only account for the
sample school (spec 001 R5). No real refusal is needed: the journeys answer a request with a 402
(research R10).

## Run

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm i18n:check && pnpm test:coverage && pnpm build
pnpm e2e:gate
pnpm exec playwright test e2e/journeys/switch.journey.spec.ts e2e/journeys/credits.journey.spec.ts
```

Then the whole journey suite of both specs against the release build, named in the hand-over
(constitution VI).

## What each journey shows

| Journey | By hand |
| ------- | ------- |
| SWITCH-01, 03 | As a member: the avatar menu has Organizations; pick the other platform in the chooser: the first tab lands on its home |
| SWITCH-02 | Type in a student's Record, then Organizations: "Leave without saving?" |
| SWITCH-04 | Two SIS tabs, the second idle; finish a switch in the first: the second is on the new home within 2 s |
| SWITCH-05 | Same, with typing (or a held-back request) in the second: the bar "You switched to {platform} in another tab." with Go; it leaves by itself when the request ends and nothing is unsaved |
| SWITCH-06 | In the held tab, a Save that reaches the base query: nothing sent, the error names the switch |
| SWITCH-07 | Open the chooser and close it: no tab moves, no bar |
| SWITCH-08 | As a member with two platforms: the menu's platform row is a label |
| CREDIT-01–04 | As admin in Admin mode, refuse the school metadata read with a 402: a toast, the plan dialog with "Current Plan", Add One-Time Credits → Account › Billing; the page says the platform has run out of credits |
| CREDIT-05 | Same in User mode: the same dialog; Add One-Time Credits switches to Admin mode, then Billing |
| CREDIT-06, 07 | As a member: "Your organization has run out of credits" with Contact Now; with a `pricing_table` in the body, the four-card picker |
| CREDIT-08, 09 | As the community-only account: a refusal of the bell's read opens the four-card picker; a sample-school write opens the sample school's dialog |
| CREDIT-10–13 | Five refusals at once: one toast, one dialog; a paywall's 402: no dialog; a refusal under the AUTH-16 bar: the bar on top; 320 px: no sideways scroll |
