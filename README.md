<div align="center">

<a href="https://ibl.ai"><img src="https://ibl.ai/images/iblai-logo.png" alt="ibl.ai" width="300"></a>

# ibl.ai/sis

**The open-source student information system for schools on the ibl.ai platform.**

Students, staff, courses, grades, credentials, reports and messages — for every school platform you belong to, with ibl.ai single sign-on built in. This repository rebuilds it from its spec.

[![Join](https://img.shields.io/badge/Join-blue)](https://ibl.ai/join)
[![About](https://img.shields.io/badge/About-ibl.ai-blue)](https://ibl.ai)
[![Docs](https://img.shields.io/badge/Docs-ibl.ai%2Fdocs-green)](https://ibl.ai/docs)
[![SOC 2 Type II](https://img.shields.io/badge/SOC_2-Type_II-blue)](https://ibl.ai)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Spec Kit](https://img.shields.io/badge/Spec_Kit-spec--driven-blue)](https://github.com/github/spec-kit)

<br>

### ⬇️ Get ibl.ai/sis

<img src="https://img.shields.io/badge/Web-sis.ibl.ai_(coming_soon)-2563eb?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Web — sis.ibl.ai, coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/macOS-(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="macOS — coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/Windows-(coming_soon)-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows — coming soon" height="42">

<img src="https://img.shields.io/badge/iOS-App_Store_(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="iOS — coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/Android-Google_Play_(coming_soon)-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android — coming soon" height="42">

<sub>Hosted web app and published builds coming soon · today this repository holds the spec; the code arrives with task T001</sub>

<br>

[Status](#status) · [Working from the spec](#working-from-the-spec) · [Resources](#resources)

</div>

---

<div align="center">

**SOC 2 Type II** &nbsp;·&nbsp; Universities, enterprises, and governments run on ibl.ai — [read the case studies →](https://ibl.ai/case-studies)

</div>

---

## Status

This is the rebuild of [the first SIS](https://github.com/iblai/sis), done with [Spec Kit](https://github.com/github/spec-kit): the same routes, journeys and platform data, under this repository's constitution. It keeps no records of its own — everything lives on the ibl.ai platform.

Today the repository holds the spec and its tasks. Task T001 imports the first SIS; this README then takes the first SIS's sections (Features, Quick Start, Deployment, Architecture, Testing) and keeps [Working from the spec](#working-from-the-spec).

---

## Working from the spec

The spec decides what the SIS does, and the code follows it. Every change starts there.

### Read in this order

|     | Document                              | What it holds                                                                                            |
| --- | ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | `.specify/memory/constitution.md`     | The rules every change keeps. It wins over everything below.                                             |
| 2   | `specs/001-port-existing-sis/spec.md` | The routes, the journeys, the deliberate differences from the first SIS, and what waits on the platform. |
| 3   | `plan.md` · `research.md`             | How: the stack and the decisions behind it.                                                              |
| 4   | `data-model.md` · `contracts/`        | What is read, written and tested.                                                                        |
| 5   | `tasks.md`                            | The work, in order.                                                                                      |
| 6   | `checklists/`                         | Open questions about the spec.                                                                           |

### Rules

|                                   |                                                                                                                                                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🧭 **A journey is a requirement** | Its ID (`STU-12`) names its one test, titled `"STU-12 · …"`. A journey tagged `D-nn` differs from the first SIS on purpose, as the Deliberate Differences table says; an untagged one behaves exactly as the first SIS does. |
| ✏️ **Spec before code**           | A change in behaviour edits `spec.md` in place — the journey, and a `D-nn` row when it departs from the first SIS — then `tasks.md`, then the code.                                                                          |
| 🧱 **Gaps wait on the platform**  | What the platform can't do yet goes under "Waiting on the Platform" in the spec, never into a workaround.                                                                                                                    |
| 🆕 **New feature, new spec**      | `/speckit-specify` starts a new numbered feature under `specs/` and makes it the current one; an existing spec is edited in place.                                                                                           |
| 🔎 **Analyze, then implement**    | Run `/speckit-analyze` before `/speckit-implement`, and resolve what it finds critical.                                                                                                                                      |
| 📜 **The constitution wins**      | A conflict with it changes the spec, plan or tasks — or the constitution itself, through `/speckit-constitution` with the maintainer's approval.                                                                             |

### Enforced by

| Check                        | What it holds every change to                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm e2e:gate` (task T009)  | One test per journey ID; no test naming no journey; every route visited by a journey; the journeys reaching 95 % of the app's lines. |
| `pnpm test` (from task T123) | Runs the journey gate on every change.                                                                                               |
| `/speckit-implement`         | Stops and asks while a checklist item is open.                                                                                       |
| Review                       | Checks the change against the constitution and ends with a verdict.                                                                  |

---

## Resources

- [Documentation](https://ibl.ai/docs)
- [The first SIS](https://github.com/iblai/sis) — the app this repository ports
- [Spec Kit](https://github.com/github/spec-kit) — the spec-driven workflow behind `specs/` and `.specify/`
- [Agentic OS](https://github.com/iblai/os) · [Agentic LMS](https://github.com/iblai/lms) · [CRM](https://github.com/iblai/crm) — the sibling apps this one mirrors
- [Base](https://github.com/iblai/base) — the skills and SDK toolkit for building on ibl.ai
- [@iblai/iblai-js](https://www.npmjs.com/package/@iblai/iblai-js) — the ibl.ai SDK
- [openSIS Classic](https://github.com/OS4ED/openSIS-Classic) — the student information system whose feature set shaped this one

---

<div align="center">

## License

MIT License, as [the first SIS](https://github.com/iblai/sis/blob/main/LICENSE); the `LICENSE` file arrives with the import.

<br>

**[ibl.ai](https://ibl.ai)** · Your school’s AI, under your control.

</div>
