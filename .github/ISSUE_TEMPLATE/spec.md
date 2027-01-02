---
name: Spec
about: A feature or a fix, specified before any code is written
title: ''
labels: spec
---

## Spec

**Trigger.** Only for work parked in *Later*: what has to happen before it starts. Otherwise delete this line.

**Problem.** What happens now, or what is missing. Where and when it was seen: the page, the word, the screen width and the browser if they matter.

**Why.** Why it matters, and the cause, with links to the files. Name any decision in docs/PLAN.md, docs/ROADMAP.md or docs/REFERENCE.md it rests on (e.g. "decision 8").

**Acceptance criteria.** Each line can be checked on its own and names its proof: a unit test, a smoke test, or a live check on lahga.fyi. The work starts once this list is agreed.
- [ ] … *Unit test:* `tests/unit/…`
- [ ] … *Smoke test:* `tests/smoke/…`
- [ ] … *Live check:* …
- [ ] typecheck, `npm test`, build and `npm run test:smoke` pass.

**Out of scope.** What stays as it is, so the change doesn't grow.

## Plan

**Decisions.** What has to be settled first, the ways it could go, and the choice once it's made. Write "None open." if there is nothing to decide.

**Size.** Half a day, a few evenings, …

## Tasks

- [ ] …
