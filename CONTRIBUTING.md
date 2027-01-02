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
   the spec is updated first, so the issue always says what was built.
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

The repository enforces "no code without a spec" (#78):

- **`main` changes only through pull requests**, for the maintainer too, and
  a pull request merges only when the `check` and `spec` checks pass.
- **`spec`** passes when the PR description names an **open** issue labelled
  `spec`: «Implements the spec in #N» (the template's first line) or
  «Closes #N». Editing the description runs it again. A spec that is already
  closed doesn't count, so a follow-up gets a small spec of its own.
- **There are no exemptions.** Docs-only changes and Dependabot's dependency
  bumps name a spec too. On a Dependabot PR, add the line to its description
  by hand.
- **A push to `main` goes live only if it names a spec.** Its commits must
  name an open spec (`#N`), or a merged pull request that named one. A merge
  through GitHub does this by itself. This is the backstop for a push that
  gets past branch protection.

The rule is in [scripts/lib/spec-check.ts](scripts/lib/spec-check.ts), with
its tests in [tests/unit/spec-check.test.ts](tests/unit/spec-check.test.ts).

## Pull requests from outside

A pull request from outside is welcome for an open spec. For anything else,
open a *Report* first: if it becomes a spec, a PR can follow.

## Words and corrections

The dictionary's content isn't changed through GitHub. Add words, forms and
corrections on [lahga.fyi](https://lahga.fyi) itself, or through its
[contact page](https://lahga.fyi/contact).
