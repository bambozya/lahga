---
pretty_name: "Lahga: a dictionary of Arabic dialects"
license: cc-by-sa-4.0
language:
{{languages}}
task_categories:
- translation
tags:
- arabic
- arabic-dialects
- dialectal-arabic
- lexicon
- dictionary
- msa
size_categories:
- {{size}}
configs:
- config_name: entries
  default: true
  data_files: entries.jsonl
- config_name: examples
  data_files: examples.jsonl
- config_name: dialects
  data_files: dialects.jsonl
- config_name: sources
  data_files: sources.jsonl
---

# Lahga: a dictionary of Arabic dialects

<div dir="rtl" lang="ar">

**لهجة: معجم اللهجات العربية.** معجم تشاركي مفتوح، كل صفحة فيه تبدأ من معنى
بالعربية الفصحى، وتحته الأشكال التي يُقال بها في اللهجات، كل شكل منسوب إلى
لهجته. هذه نسخة من بيانات الموقع [lahga.fyi]({{site}}) بتاريخ {{date}}.

</div>

[Lahga]({{site}}) is an open, collaborative dictionary of spoken Arabic. Every
headword is a meaning stated in Modern Standard Arabic: a word, a short phrase
or a proverb. Under it are the forms the dialects use for that meaning, each
attributed to one variety. A form can carry a narrower meaning, usage notes,
and example sentences written in the dialect with a gloss in MSA.

One row of the default table answers one question: *how does this variety say
this?*

| | |
|---|---|
| Headwords (MSA) | {{words}} |
| Dialect forms | {{entries}} |
| AI drafts no speaker has checked yet | {{drafts}} ({{drafts_share}}) |
| Cited from a published lexicon | {{cited}} |
| Confirmed by speakers | {{confirmed}} |
| Disputed among speakers | {{disputed}} |
| Example sentences | {{examples}} |
| Varieties with at least one form | {{dialects}} |
| Snapshot | {{date}} |
| Licence | CC BY-SA 4.0 |

Everything is in Arabic script. There is no English and no transliteration.

## Read this before you build on it

**Most forms ({{drafts_share}}) are AI drafts**: a language model wrote them,
from its own knowledge of the dialects, and no speaker has checked them yet.
Lahga says so openly, on every page and in every row, and asks its readers to
correct them. Every row carries a `status`, the same one its page shows:

| `status` | On the site | Means | Rows |
|---|---|---|---:|
| `draft` | «مسودة آلية» | A model wrote it and no speaker has answered yet. A guess, not testimony. | {{drafts}} |
| `cited` | «موثّقة» + the source | Taken from a published lexicon or wiki, named in `line_source`. | {{cited}} |
| `confirmed` | «أكّدها متحدثون» | Added by a speaker, confirmed by speakers' votes, or by a trusted reviewer. | {{confirmed}} |
| `disputed` | «مختلف عليها» | Speakers answered both ways in strength; often the word is regional or changing. | {{disputed}} |

`people` is how many speakers stood behind the row. A row can be confirmed and
cited at once; `status` then says `confirmed`. Draft rows also carry
`needs_review: true`, the older name for the same mark.

If your use needs certainty, leave out the drafts:
`forms.filter(lambda row: row["status"] != "draft")`. If you find a wrong form,
the fastest fix is the «لا» under it on its page at lahga.fyi.

## Where the forms come from

Every row names its source in `line_source`, a key into the `sources` table.
An AI draft's page says only «ذكاء اصطناعي»; the table also names the model
(`model`) and, for the newer batches, the month (`drafted_on`). `unknown` is a
line whose origin was not recorded.

{{sources}}

An imported lexicon gives a variety at most two forms per headword, so that one
large lexicon does not drown the others.

## What the dictionary leaves out, on purpose

A meaning has a page only if dialects say it differently. A word that every
Arab says the same way is not in the dictionary. So this is not a general
lexicon of any one dialect, and a form's absence says nothing about whether
the variety has the word.

## Files

| File | Config | One row is |
|---|---|---|
| `entries.jsonl` | `entries` (default) | one dialect form under one headword |
| `examples.jsonl` | `examples` | one example sentence, with its MSA gloss |
| `dialects.jsonl` | `dialects` | one variety |
| `sources.jsonl` | `sources` | one source: a lexicon, a wiki, a language model, or the site's contributors |
| `lahga.json` | | the site's own export, nested: words → entries → examples |

```python
from datasets import load_dataset

forms = load_dataset("{{repo}}", split="train")
checked = forms.filter(lambda row: row["status"] != "draft")
egyptian = forms.filter(lambda row: row["dialect_group"] == "egyptian")

examples = load_dataset("{{repo}}", "examples", split="train")
```

### `entries`

| Field | |
|---|---|
| `headword` | the meaning, in Modern Standard Arabic |
| `kind` | `word`, `phrase` or `proverb` |
| `definition` | a short definition of the headword in MSA; may be null |
| `form` | how the variety says it, in Arabic script without diacritics |
| `form_vocalized` | the same form with its short vowels (harakat), when a speaker added them; may be null |
| `spellings` | other ways speakers write the same form (Darija *had*: `["هذا", "هاد", "هاذ", "هد", "هذ"]` under `هدا`); usually empty |
| `pronunciation` | how it is said, in [CAPHI](https://aclanthology.org/L18-1574/) (ASCII, one symbol per sound, space-separated: `d i l w a 2 t i`), when a speaker added it; may be null |
| `dialect` | the variety's id, e.g. `egyptian`, `lebanese`, `najdi` |
| `dialect_name` | its name in Arabic |
| `dialect_group` | the group it belongs to (`lebanese` → `levantine`); a group's own forms name themselves |
| `language` | a BCP-47 tag: `arz`, `apc-LB`, `afb-KW`, `ary`, … |
| `meaning` | a narrower meaning, when the form's use differs from the headword's; mostly null |
| `notes` | usage notes in Arabic: who says it, when, its register; mostly null |
| `status` | `draft`, `cited`, `confirmed` or `disputed` (see above) |
| `people` | how many speakers stood behind the row |
| `line_source` | where the row came from: a `slug` in the `sources` table |
| `line_url` | the row's permanent address on lahga.fyi (`/c/<id>`): it stays when the headword's address changes, and it is what to cite for one row |
| `needs_review` | `true` for an AI draft; the older name for `status: draft` |
| `examples` | how many example sentences the form has |
| `entry_id`, `word_id` | the site's ids, stable across snapshots |
| `source` | the headword's page on lahga.fyi, the URL to cite |

A form filed under a group (`levantine`) is one the group shares; a form filed
under a variety (`lebanese`) is that variety's own. The same form can appear
under several headwords.

### `examples`

`text` is the sentence in the dialect, `gloss` its meaning in MSA (may be
null). The other fields repeat the form the sentence illustrates, its `status`
included. Some
examples come from Maknuune and Wiktionary; the rest were written for the site.

### `dialects`

`slug`, `name`, `language`, `parent`, `description` (Arabic), `url`, and
`forms`, the number of forms filed under it.

### `sources`

`slug` (what `line_source` holds), `kind` (`dictionary`, `wiki`, `model`,
`contributor` or `unknown`), `name` (as the site shows it), `url`, `licence`,
and for an AI draft `model` (`Claude`, `ChatGPT`) and, where known,
`drafted_on`, the month.

## Coverage

Uneven, and the table says how. Groups are followed by their varieties.

{{coverage}}

## Spelling

Dialects have no standard spelling. Since November 2026 the site's house style
for `form` follows CODA\* (Habash et al., 2018): one conventional spelling per
word, the same rules in every variety, etymological letters kept (ق for /g/,
/q/ and /ʔ/ alike; ث ذ ظ; final ة), the negation particle ما written apart. The
rules are at [{{site}}/spelling]({{site}}/spelling). Forms imported before that
were written the way their speakers write them and are being brought to the
house style one by one, so a snapshot still holds both kinds. Where a form is
written several ways, `form` is the main spelling and `spellings` lists the
others; a search for any of them finds the row.

Where the script hides the pronunciation (ق said /g/, /q/ or /ʔ/, a vowel the
harakat cannot write), `pronunciation` carries it in CAPHI, the ASCII notation
from the CODA\* paper (Habash et al., 2018). The symbol table is at
[{{site}}/pronunciation]({{site}}/pronunciation). The field is filled by
speakers and is null on most rows.

## Licence and attribution

[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Copy it and
build on it for any purpose, on two conditions: say where it came from, and
publish what you build on it under the same licence. That holds for a model
trained on it as well.

> لهجة: معجم اللهجات العربية، {{site}}، برخصة CC BY-SA 4.0.

For a single row, the URL in its `line_url` field is enough. Each page on
lahga.fyi also has a «المرجع» button that gives the citation in Arabic and as
BibTeX.

The same data, row by row, is at [{{site}}/api]({{site}}/api).

```bibtex
@misc{lahga,
  title        = {Lahga: a collaborative dictionary of Arabic dialects},
  author       = {{Lahga contributors}},
  year         = {{{year}}},
  howpublished = {\url{{{site}}}},
  note         = {Snapshot of {{date}}. CC BY-SA 4.0}
}
```

## Staying current

The dictionary changes daily and this is a snapshot. The current files are
always at [{{site}}/data]({{site}}/data), rebuilt within the hour of any
change. Corrections belong on the site, where they reach every later snapshot.
Contact: info@lahga.fyi.
