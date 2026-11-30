# SIS

The student information system for schools on the ibl.ai platform, rebuilt from the first SIS
(`iblai/sis`) with Spec Kit. It keeps no records of its own: everything lives on the platform.
Today this repository holds the spec and its tasks; the code arrives with task T001, the import.

## Working from the spec

The spec decides what the SIS does, and the code follows it. Every change starts there.

**Read in this order**

1. `.specify/memory/constitution.md`: the rules every change keeps. It wins over everything below.
2. `specs/001-port-existing-sis/spec.md`: the routes, the journeys, the deliberate differences from
   the first SIS, and what waits on the platform.
3. Beside it: `plan.md` and `research.md` (how), `data-model.md` and `contracts/` (what is read,
   written and tested), `tasks.md` (the work, in order) and `checklists/` (open questions).

**Rules**

- A journey is a requirement. Its ID (`STU-12`) names its one test, titled `"STU-12 · …"`. A journey
  tagged `D-nn` differs from the first SIS on purpose, as the Deliberate Differences table says; an
  untagged one behaves exactly as the first SIS does.
- Change the spec before the code. A change in behaviour edits `spec.md` in place (the journey, and
  a `D-nn` row when it departs from the first SIS), then `tasks.md`, then the code. A gap in the
  platform goes under "Waiting on the Platform", never into a workaround.
- `/speckit-specify` starts a new numbered feature under `specs/` and makes it the current one; an
  existing spec is edited in place.
- Run `/speckit-analyze` before `/speckit-implement`, and resolve what it finds critical. A conflict
  with the constitution changes the spec, plan or tasks, or the constitution itself through
  `/speckit-constitution` with the maintainer's approval.

**Enforced by**

- The journey gate, `pnpm e2e:gate` (task T009): it fails on a journey without a test, a test naming
  no journey, or a route no journey visits. `pnpm test` runs it from task T123 on.
- `/speckit-implement`, which stops and asks while a checklist item is open.
- Review: every review checks the change against the constitution and ends with a verdict.
