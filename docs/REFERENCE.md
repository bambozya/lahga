# Reference

Written 2026-12-26. [PLAN.md](PLAN.md) built the dictionary, [REACH.md](REACH.md)
built the reasons to visit it, and [ROADMAP.md](ROADMAP.md) made it hard to lose.
This document changes what the site is for. Lahga becomes an openly
machine-drafted dictionary of everyday Arabic that its readers correct and
cite, and the aim is that search engines and AI assistants rely on it for what
an everyday Arabic word means.

This is a concept, not a plan. Tickets are cut from it one part at a time; no
code is written before its ticket exists.

## The premise

More than half the forms on the site were drafted by a language model. Until
now that has been the weak point, covered by a mark on the line («بحاجة إلى
تحقق») and answered by a side game («هل تُقال هكذا؟»).

Turned around, it is the invitation. «This is what a machine thinks your
dialect says. Tell us where it is wrong.» A speaker who would never write a
dictionary entry will happily say that one is wrong.

It also sets the one thing the site must not become. An assistant that asks
Lahga what «العافية» means in Morocco and gets back another model's guess has
learnt nothing, and once models train on Lahga the loop closes. The draft is
the raw material. What makes Lahga worth relying on is the part no model can
produce: speakers who stand behind a line, and sources that back it.

## The one line

**Every everyday meaning, how each dialect says it, and who confirmed it.**

The first half is what Lahga has always been: it does not list dialect words,
it connects them, one page per meaning. Single-dialect dictionaries go deep and
do not compare; academic lexicons compare and are not open; Wiktionary scatters
the forms; assistants answer confidently and differently each time. The second
half is new, and nobody else collects it in the open under a licence that lets
others build on it.

Every feature below is checked against this line. The number of words, the
games and the drafts are not the selling point. The games bring people in, the
drafts give them something to correct, and the confirmations are the product.

## Decisions taken

1. **Say it openly.** The site states on every page that its forms start as
   machine drafts and are corrected by speakers. No line pretends to be more
   checked than it is.
2. **Every line is a claim.** «This form, in this dialect, means this word.»
   The claim lives on the link between the word and the entry
   (`word_entry_links`), as the review mark already does, because the same
   form can be right under one headword and wrong under another.
3. **Every claim carries a source and a status.** Where a line came from, and
   how far it has been confirmed. Both are shown to readers and written into
   the page for machines.
4. **No invented sources.** A model cannot say where it learnt a word, and
   asked for a source it makes one up. A machine draft is labelled as a
   machine draft, with the model and the date where the seed files record
   them, and «مسودة آلية» alone where they do not.
5. **Correcting is open to everyone, logged in or not.** Answers from people
   without a verified account count at half weight, as guest votes do today.
   An account adds full weight, a name on what you did, and your progress on
   other devices. It is never needed to correct.
6. **A form typed by a guest is a proposal.** «نقول بدلها …» from someone
   without an account is stored and shown as proposed, and becomes a line on
   the page only when others confirm it.
7. **Correcting is a game.** This replaces the rule recorded for #51, «no
   points, no leaderboard». The game rewards being right, not being fast; see
   «The game» below.
8. **Settled lines are mixed into rounds as test cards.** Players will notice
   now and then that they are being tested. That is accepted.
9. **The player says which dialect they speak**, once, kept in the browser.
   Their answers count for their own dialect; other dialects come to them as a
   guessing game, which teaches and does not vote.
10. **Memes, clips, songs and film scenes are links, never uploads, and come
    much later.** They are other people's work, cannot go into the CC BY-SA
    content, and would need image moderation the site cannot staff.
11. **No new drafting waves until correcting is live and used.** Drafts that
    outgrow the people checking them make Lahga the thing an assistant should
    not trust.
12. **Every page stays open to search engines.** Drafts are marked, not
    hidden. Hiding unconfirmed pages would cost most of the little search
    visibility the site has.
13. **A line from a published lexicon is «موثّقة» at once** (2026-12-28,
    #57). The lexicon is the citation: Maknuune, Wiktionary and Peace Corps
    Jordan alike. A cited line carries no draft mark, even when an AI file
    had it first.
14. **The thresholds stay as they are** (2026-12-28, #57). Two net weighted
    votes, or one yes from a dialect expert or staff, confirm a line. A line
    is disputed at weighted yes ≥ 2 and weighted no ≥ 2. The number of
    speakers is shown next to «أكّدها متحدثون», so a reader or a machine can
    judge for itself.
15. **AI lines nobody confirmed are drafts** (2026-12-28, #57). An AI line
    with no review mark counted as checked; it now reads «مسودة آلية». The
    maintainer reading a draft does not confirm it. On the day this was
    decided, that made about 24,400 of the 27,373 live lines drafts.
16. **The statuses read as the ticket wrote them** (2026-12-28, #58):
    «مسودة آلية», «أكّدها متحدثون (٣)», «موثّقة: ويكاموس», «مختلف عليها».
    A line that staff or an expert confirmed without votes reads «أكّدها
    متحدث موثوق».
17. **Drafts stay quiet, and checked lines are labelled** (2026-12-28, #58).
    Most lines are drafts, so a draft keeps its hollow nuqta and one small
    line, «مسودة آلية · هل تُقال هكذا في …؟ نعم / لا». A confirmed or cited
    line gets a full nuqta and a short label in the same place.
18. **A disputed line gets a half-filled nuqta** (2026-12-28, #58). Hollow
    means draft and full means confirmed or cited. Half means speakers
    answered both ways.
19. **The source opens under the status** (2026-12-28, #58). The status
    words open a short panel under the line: the source's name, link and
    licence, and for an AI draft just «صاغها نموذج لغوي.» (shortened
    2026-12-29 by the maintainer; the model and month stay in the data
    export). It uses the browser's own `<details>`, so it works without
    JavaScript and sits in the cached page.
20. **Lines go into the JSON-LD as schema.org `Claim` objects** (2026-12-29,
    #62). Each line is a `Claim`:
    - `creativeWorkStatus` holds the status: draft, confirmed, cited or
      disputed.
    - `isBasedOn` and `license` hold the source.
    - An `AgreeAction` counter holds the number of speakers.
    - The address is `/c/<id>`.

    The word page's `DefinedTerm` stays alongside, so what search engines
    already read does not change.
21. **Each line has a permanent address, `/c/<id>`** (2026-12-29, #62). The
    id is the link's. It redirects to the word page at that line's anchor, so
    it keeps working when a slug changes or two words merge. It is not a page
    of its own.
22. **«المرجع» gives an Arabic line and BibTeX** (2026-12-29, #62), for a
    line or a page. The Arabic sentence names the form, the dialect, the
    meaning, the status, «لهجة، معجم اللهجات العربية», the address and the
    access date. BibTeX is for researchers. The button was first called
    «استشهد»; renamed 2026-12-30 by the maintainer, because the word also
    reads as martyrdom.
23. **The read API is what already exists, documented** (2026-12-29, #62). A
    page at /api lists `/api/words/<slug>`, `/api/forms/<slug>`,
    `/api/dialects/<slug>` and the export files, with the fields promised to
    stay. There are no new endpoints until someone asks.

## The claim

A claim has one of these statuses. They are worked out from what is known
about the line; nobody sets them by hand except staff.

| Status | Shown as | Means |
|---|---|---|
| Draft | «مسودة آلية» | A model wrote it and no speaker has answered yet. |
| Confirmed | «أكّدها متحدثون» + count | Speakers of the dialect stand behind it. |
| Cited | «موثّقة» + the source | A source outside Lahga backs it. |
| Disputed | «مختلف عليها» | Speakers answered both ways in strength. |
| Retired | not shown | Speakers or staff took it down. |

A line can be both confirmed and cited; the page shows both. A disputed line
stays on the page, marked, because a split among speakers is itself worth
knowing: it often means the word is regional or changing.

Today's rules carry over as the starting point: two net upvotes confirm a draft
(a guest's vote counting half), and a dialect expert's or staff member's «yes»
confirms it alone (`settleDraft` in `server/utils/votes.ts`,
`dialect_experts`).

## Sources

Every line gets a source of its own. Today the database does not know where
any form came from; that knowledge sits in the seed files and their notes, on
the maintainer's machine. Most lines can be given their source from there,
because each seed file came from one source.

What the content has been built from so far:

- **Maknuune** (Palestinian), CC BY-SA 4.0.
- **Peace Corps Jordan** pre-departure Arabic materials, public domain.
- **Wiktionary**, seven dialect sections, via kaikki.org, CC BY-SA.
- **Language-model drafts**: Claude (from 2026-09-24) and ChatGPT (from
  2026-09-28), published under CC BY-SA 4.0.
- **Contributors** on the site.

The about page credits all of them; with this change each line names its own.

**Citing is not importing.** A reader can attach a reference that backs a
line: a book and page, a dictionary entry, a web page. That copies nothing, so
it is allowed even for sources whose licence keeps them out of the content,
such as research-only lexicons or collections marked no-derivatives. A
citation is text and a link. Media links come later (decision 10).

## Correcting

Each claim can be answered in one of these ways:

| Answer | What it does |
|---|---|
| «نعم، نقولها» | A vote for the claim. |
| «لا، لا نقولها» | A vote against it. |
| «نقولها لكن بمعنى …» | The form is real but sits under the wrong meaning. The player picks or types the meaning it has; that becomes a proposed link from the form to that meaning, and a vote against the current one. |
| «نقول بدلها …» | A proposed form for this meaning in this dialect. |
| «لا أعرف» | Moves on. Counts for nothing. |

Plus a few tags a speaker can add to a line they confirm: old-fashioned, rude,
children's word, one city or region only, borrowed (French, Turkish, English).

The third answer is the one the site cannot do today. A wrong connection is
fixed by **moving** a form to the meaning it really has, not by deleting it:
«العافية» under «صحة» is answered with «نار», and the proposal is a new link
from العافية to نار. The old link and the new one are then settled each on its
own votes. Nothing is deleted automatically, because in some dialects both can
be true.

When the meaning the player has in mind has no headword yet, the proposal can
name a new one. Staff turn it into a page, or merge it with one that exists.

## The game

Five parts. None of them pays for clicking.

1. **Each dialect's bar, shared by everyone.** «الدارجة المغربية: ٦٢٪ أكّدها
   متحدثون». Everyone pushes the same bar, nobody gains alone by cheating, and
   the bar is a thing to share: «help Morocco reach 100%». The `/check` list
   already draws these bars.
2. **Credit when others agree with you, later.** «3 people confirmed your
   correction.» The browser remembers which answers and proposals it sent and
   asks the server how they stand. A guest gets this too, and the server keeps
   no identity for them, as guest votes keep none today.
3. **Test cards.** Lines whose status is settled by speakers or by a source,
   never untouched imports, are mixed into rounds. A player who keeps
   answering them against the settled answer is clicking at random or
   answering for a dialect that is not theirs. For an account, their weight
   goes down. For a guest, only the feedback they see changes, since their
   weight is already half and nothing ties their answers together. When many
   players answer a test card against its status, the card is reopened: the
   settled answer may be wrong.
4. **Your dialect first.** Rounds are drawn from the dialect the player says
   they speak. Other dialects are a separate guessing round, scored for fun and
   counted for nothing.
5. **Streaks now, titles later.** The daily streak exists. Titles for accounts
   («حارس الدارجة») and a leaderboard per dialect, accounts only, come once
   there are enough players for them to mean something.

What stays out: points per answer, and any public ranking of guests.

## What machines get

The second half of the one line only counts if machines can read it.

- **Structured data.** Each line's status, source, number of confirmations and
  citations go into the page's JSON-LD (the form page already carries a
  `DefinedTerm`), not only into the visible design.
- **An address per claim**, stable, so a claim can be cited and linked to.
- **«المرجع»**, a button that gives a ready citation for a line or a page.
- **A public read API**, and the data export and the Hugging Face dataset
  extended with status and source.
- **`llms.txt`**, saying what Lahga is, what the statuses mean, and how to cite.
- **Later, perhaps, an MCP server**, so assistants can ask Lahga directly.

## The order of work

Each part can ship on its own.

- **R1. Source and status.** A source on every link, filled in from the seed
  files; the status worked out and shown on every line; the open statement on
  every page.
- **R2. Correcting.** The five answers on word pages and in `/check`, guest
  proposals, the move from one meaning to another, the tags.
- **R3. The game.** Your dialect first, test cards, credit when others agree,
  shared bars.
- **R4. Citations.** Text references attached to a claim, and the «موثّقة»
  status they earn.
- **R5. What machines get.** Structured data, claim addresses, the cite button,
  the API, `llms.txt`.

R1 comes first because everything else depends on it. R5 can begin as soon as
R1 is live: the status in the JSON-LD needs nothing from R2 to R4. The parts
are numbered R, not lettered, so they are not confused with the roadmap's
tracks A to E.

## Not now

- Memes, clips, songs and film scenes (decision 10).
- Voice recordings in the speaker's own voice (#38 stays in Next). When they
  come they are clean content, since the speaker licenses them, and they need
  consent and a way to delete them.
- New drafting waves (decision 11).
- Titles and leaderboards.
- An MCP server.

## Open questions

To settle before or inside the tickets:

- **Examples hang off the entry, not the claim.** When one form has two
  meanings, an example cannot say which one it shows. Citations will sit on
  the claim; whether examples move there too is left open.
- **Where guest proposals are stored.** The `proposals` table needs an author
  account; guests need another home, with rate limits and the usual Arabic-only
  check.
- **The Arabic wording** of the answers and the open statement. The statuses
  are settled (decision 16).
- **The privacy page**, for what the browser keeps (your dialect, the answers
  you sent) and what the server does not.
