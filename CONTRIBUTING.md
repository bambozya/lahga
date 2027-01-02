# How Lahga is built: spec-driven

No code is written for Lahga until it has a spec. Every feature and every fix
goes through the same steps, in the open, as a GitHub issue labelled
[`spec`](https://github.com/bambozya/lahga/issues?q=label%3Aspec).

## The steps

1. **Report.** Anyone can open a *Report*: something wrong on the site, or an
   idea. A report is not yet work.
2. **Spec.** The maintainer turns it into a *Spec* issue, using the template in
   [.github/ISSUE_TEMPLATE/spec.md](.github/ISSUE_TEMPLATE/spec.md). A spec
   says *what* and *why*:
   - **Problem:** what happens now, or what is missing.
   - **Why:** why it matters, and the decisions in
     [docs/PLAN.md](docs/PLAN.md), [docs/ROADMAP.md](docs/ROADMAP.md) or
     [docs/REFERENCE.md](docs/REFERENCE.md) it rests on.
   - **Acceptance criteria:** a checklist where each line names its proof
     (a unit test, a smoke test, or a live check on lahga.fyi).
   - **Out of scope:** what stays as it is.

   Work parked in *Later* also has a **Trigger**: what has to happen before it
   starts. Its criteria are a draft until then.
3. **Plan.** The spec's *Plan* section settles the **Decisions** the work
   depends on, with the ways considered and the choice made. Nothing is built
   while a decision is open.
4. **Tasks.** The *Tasks* checklist breaks the work into steps.
5. **Build.** One pull request per spec, using the
   [PR template](.github/pull_request_template.md). It copies the acceptance
   criteria and gives the proof of each. If the work departs from the spec,
   the spec is updated first, so the issue always says what was built. Each
   pull request gets a **spec review** (see below), and the maintainer ticks
   the template's «Scope review» after reading it.
6. **Verify.** CI runs typecheck, the unit tests, the build and the smoke test
   on every push, and the `spec` check on every pull request (see below). A
   deploy goes out only when they pass. The live checks are done on lahga.fyi
   after the deploy.
7. **Close.** The spec closes when every criterion is ticked, with a comment
   naming the commit and what was checked.

## Where the specs live

- The open specs are the [open issues](https://github.com/bambozya/lahga/issues), grouped by milestone:
  *Now*, *Next* and *Later*. Those are the columns of
  [docs/ROADMAP.md](docs/ROADMAP.md), which mirrors them.
- The decisions that shape every spec are numbered in
  [docs/PLAN.md](docs/PLAN.md), [docs/ROADMAP.md](docs/ROADMAP.md) and
  [docs/REFERENCE.md](docs/REFERENCE.md), and specs cite them by number.
- The product itself is specified in [docs/PROJECT.md](docs/PROJECT.md) and
  the database in [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## The spec check

The repository enforces "no code without a spec" ([#78](https://github.com/bambozya/lahga/issues/78)):

- **`main` changes only through pull requests**, for the maintainer too, and
  a pull request merges only when the `check` and `spec` checks pass.
- **`spec`** passes when the PR description names an **open** issue labelled
  `spec`: «Implements the spec in #N» (the template's first line) or
  «Closes #N». Editing the description runs it again. A spec that is already
  closed doesn't count, so a follow-up gets a small spec of its own.
- **A spec labelled `docs-only` covers only `docs/**` and README.md.** The
  standing upkeep spec, [#79](https://github.com/bambozya/lahga/issues/79), is one.
  A pull request that names it fails if it touches any other file. Name an
  ordinary spec for the rest, or split the pull request.
- **There are no exemptions.** Docs-only changes and Dependabot's dependency
  bumps name a spec too. On a Dependabot PR, add the line to its description
  by hand.
- **A push to `main` goes live only if it names a spec.** Its commits must
  name an open spec (`#N`), or a merged pull request that named one. A merge
  through GitHub does this by itself. This is the backstop for a push that
  gets past branch protection.

The rule is in [scripts/lib/spec-check.ts](scripts/lib/spec-check.ts), with
its tests in [tests/unit/spec-check.test.ts](tests/unit/spec-check.test.ts).

### The spec review

The `spec` check proves a pull request names its spec. It can't tell whether
the change does only what the spec asks. The spec review reads that
([#80](https://github.com/bambozya/lahga/issues/80)):

- **On every pull request,** and again on each new push or description edit,
  Claude reads the spec the PR names (*Spec*, *Plan* and *Tasks*), the
  description and the diff. It keeps one comment on the PR, listing:
  - changes the spec doesn't ask for;
  - acceptance criteria the diff doesn't meet, or meets without the proof
    the criterion names;
  - anything under the spec's *Out of scope*;
  - departures from the spec that the description doesn't list.

  A PR that stays within its spec gets a one-line «within scope».
- **It is advisory.** It is never a required check, and it never blocks a
  merge: a model's verdict can vary from run to run. The maintainer reads the
  comment and ticks «Scope review» in the PR description before merging.
- **It reviews scope, not code.** Style, naming and bugs are a different
  review.
- **Pull requests from forks get no secrets,** so the review skips them. The
  maintainer runs it by hand: *Actions → Spec review → Run workflow*, with
  the PR number. It reads the pull request as text only and never runs its
  code.

The review is in [scripts/spec-review.ts](scripts/spec-review.ts), its rules
and prompt in [scripts/lib/spec-review.ts](scripts/lib/spec-review.ts), with
tests in [tests/unit/spec-review.test.ts](tests/unit/spec-review.test.ts).

## Pull requests from outside

A pull request from outside is welcome for an open spec. For anything else,
open a *Report* first: if it becomes a spec, a PR can follow.

## Words and corrections

The dictionary's content isn't changed through GitHub. Add words, forms and
corrections on [lahga.fyi](https://lahga.fyi) itself, or through its
[contact page](https://lahga.fyi/contact).
