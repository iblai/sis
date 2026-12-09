# Data Model: Platform Switch and Credits

The SIS stores nothing on the platform. It reads three shapes the platform or the shared
components own, and keeps one marker of its own in the page's store.

## Credits refusal

A 402 answer, from the DM (the SIS's base query or the shared data layer).

| Field | Type | Meaning |
| ----- | ---- | ------- |
| `error` | string | The platform's sentence; not shown (the toast names the case) |
| `message` | string? | Same |
| `pricing_table` | `{ pricing_table_id, publishable_key, client_reference_id }`? | Only for the account owner on a free trial; with it, a non-administrator gets the picker |

**Not a credits refusal** (FR-015): a body with `has_access`, `item_type` or `pricing` (an item
paywall) or `fee_required` (an application fee). The data layer hands the body either spread or as
`{ status, body, message }`; `creditsBody` unwraps both.

**Rules**: refusals within 1 s are one (`isRepeat`); an open dialog doesn't reopen.

## Billing information

`useGetAccountBillingInfoQuery({ platform_key })`, read for an administrator only.

| Field | Used for |
| ----- | -------- |
| `plan_key` | The dialog's current plan (change mode) |
| `free_trial`, `platform_key` | A trial on the community platform counts as no plan |

`currentPlanKey(billing, main)` = `null` when `free_trial && platform_key === main`, no
`plan_key`, or a failed read; else `plan_key`.

## Plan dialog reason (SIS store)

`upgradeReason`: `"sample" | "credits" | "admin" | null`, a slice of the SIS store beside the
shared `subscription` slice.

| Set by | Value | Renders |
| ------ | ----- | ------- |
| Every sample-school entry, through `openUpgrade(dispatch, "sample")` | `"sample"` | `UpgradeModal` (HOUSE-06) |
| The credits listener, before `handle402Error` | `"credits"` | The four-card picker, or nothing when the rule chose the contact notice |
| `openBillingTab` (the rule's administrator branch) | `"admin"` | The change-mode dialog |
| None (a shared component opened the flag itself) | `null` → treated as `"credits"` | The four-card picker |

Cleared with `openPricingModal` when either dialog closes. **Rule**: exactly one dialog renders
for a given flag.

## Switch signal

What another tab sees in `localStorage` when the sign-in hands a session over (`SsoLogin`, research
R2).

| Key | Written | Meaning here |
| --- | ------- | ------------ |
| `dm_token` | with the whole payload, one task | A sign-in finished: the only event that moves a tab |
| `tenant` | last, in the same task | The platform the new session is for; also the base query's session platform (R13) |
| `current_tenant` | removed, rewritten later by the landing tab's provider | Not read by the follow hook |

`switchTarget(key, newValue, storedTenant, routeTenant)` → the platform to go to, or `null`:
`null` unless `key === "dm_token"` and `newValue` is set, `storedTenant` is set and differs from
`routeTenant`.

## Tab state during a switch

```text
on the old platform ──(sign-in finished, idle)──────────────► new platform's home
        │
        └─(sign-in finished, busy)──► held: bar shown, page read-only
                                         ├─ Go ─────────────────► new platform's home
                                         └─ becomes idle ───────► new platform's home
```

`idle` = no unsaved changes AND `requestsInFlight(state) === 0`, where `requestsInFlight` counts the
`pending` queries and mutations of the three SIS slices (`sisApi`, `lmsApi`, `studioApi`).
