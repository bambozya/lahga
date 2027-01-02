Implements the spec in #

<!-- Put the number of an open issue labelled `spec` after the # above: the `spec` check fails without it. See CONTRIBUTING.md. -->

**Acceptance criteria.** Copy them from the spec and give the proof of each.
- [ ] … `tests/unit/…` passes
- [ ] … checked on … (width, browser)

**Checks run.**
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run test:smoke`

**Departures from the spec.** What was done differently, and why. If a criterion changed, the spec issue is updated to match.

**Scope review.** The maintainer ticks these before merging, having read the diff beside the spec. The `scope-review` check fails until they are ticked after the latest push.
- [ ] Every changed file is asked for by the spec, or listed under Departures.
- [ ] Nothing falls under the spec's *Out of scope*.
- [ ] Each criterion ticked above has the proof it names.
