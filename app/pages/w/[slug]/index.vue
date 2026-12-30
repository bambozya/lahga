<script setup lang="ts">
import type { Claim } from '~~/shared/utils/claims'

const route = useRoute()
const { loggedIn, user } = useUserSession()
// The param is an id or a slug (docs/REACH.md, Phase R5) — the API resolves
// either. route.params.slug can arrive still percent-encoded (SSR does not
// always decode it the way the browser does), so it is decoded once here and
// used everywhere below instead of the raw route value.
const param = decodeURIComponent(String(route.params.slug))
const { data: word, error, refresh } = await useFetch(`/api/words/${encodeURIComponent(param)}`)
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'الكلمة غير موجودة', fatal: true })
// Reached by the word's own slug, this is a no-op: the param already equals
// word.value.slug. Reached by its old numeric id, or by a stale link, this is
// the redirect that makes /w/123 land forever — a real 301, since it runs
// during the initial render before anything is returned to the browser.
if (word.value && word.value.slug !== param) {
  await navigateTo(`/w/${word.value.slug}`, { redirectCode: 301 })
}
// Each line's status and source are in the cached page itself (#58, `claim`
// and `source` from the API). What is not: the question under a draft that
// can still be answered, with the reader's own answer, which is theirs alone.
// The page asks for those once it has loaded (/api/words/[id]/drafts), and
// again when the reader signs in or out.
const drafts = ref(new Map<number, number>()) // linkId -> the viewer's answer on it
const loadDrafts = async () => {
  if (!word.value) { drafts.value = new Map(); return }
  try {
    const rows = await $fetch<{ linkId: number, myVote: number }[]>(`/api/words/${word.value.id}/drafts`)
    drafts.value = new Map(rows.map(r => [r.linkId, r.myVote]))
  }
  catch { drafts.value = new Map() }
}
onMounted(loadDrafts)
watch(() => user.value?.id, loadDrafts)
const isDraft = (e: { linkId: number }) => drafts.value.has(e.linkId)
// A draft this reader's answer just confirmed reads confirmed at once, though
// the cached page will only say so once it is refreshed.
const settled = ref(new Set<number>())
type Line = { linkId: number, claim: Claim }
const claimOf = (e: Line): Claim => settled.value.has(e.linkId) ? { ...e.claim, status: 'confirmed', confirmed: true } : e.claim
const onConfirmed = (e: Line) => { settled.value = new Set(settled.value).add(e.linkId); loadDrafts() }

// The same glance a result card shows: each form once, with everyone who says it.
const forms = computed(() => formsOf((word.value?.groups.flatMap(g => g.entries) ?? []).map(e => ({ ...e, needsReview: claimOf(e).status === 'draft' }))))
const tagged = computed(() => {
  const seen = new Set<string>()
  const out: { '@value': string, '@language': string }[] = []
  for (const e of word.value?.groups.flatMap(g => g.entries) ?? []) {
    const lang = dialectTag(e.dialect.slug)
    const key = `${lang}\u0000${e.form}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ '@value': e.form, '@language': lang })
  }
  return out
})
const kindWord = computed(() => ({ word: 'كلمة', phrase: 'عبارة', proverb: 'مثل' })[word.value?.kind ?? 'word'])
useSeo({
  // The title carries the dialect forms, because that is what people type into a search box.
  title: () => {
    if (!word.value) return ''
    const list = forms.value.slice(0, 5).map(f => f.form).join('، ')
    return list ? `${word.value.headword} بالعامية: ${list}` : `${word.value.headword} في اللهجات العربية`
  },
  description: () => {
    if (!word.value) return ''
    const list = forms.value.map(f => `${f.form} (${f.dialects.join('، ')})`).join('، ')
    const head = `كيف تُقال «${word.value.headword}» في اللهجات العربية؟`
    return list ? `${head} ${list}.` : `${head} ${word.value.definition ?? ''}`.trim()
  },
  jsonLd: () => {
    if (!word.value) return undefined
    const term = { url: `https://lahga.fyi/w/${word.value.slug}`, headword: word.value.headword }
    // Each line as a Claim beside the term (#64): its status, source and speakers.
    const claims = claimsBlock(word.value.groups.flatMap(g => g.entries).map(e => lineClaim(e, term)))
    return [{
      '@context': 'https://schema.org',
      '@type': 'DefinedTerm',
      '@id': term.url,
      name: word.value.headword,
      description: word.value.definition,
      // inLanguage sits on the set, a CreativeWork: schema.org has none on a
      // DefinedTerm, and the validator warned once per line (each Claim's
      // `about` is this node).
      inDefinedTermSet: { '@type': 'DefinedTermSet', name: 'لهجة، معجم اللهجات العربية', url: 'https://lahga.fyi', license: 'https://creativecommons.org/licenses/by-sa/4.0/', inLanguage: 'ar' },
      url: term.url,
      // Each form once per dialect, tagged with that dialect's BCP-47 code
      // (shared/utils/dialectTags.ts), so a machine reading this knows إزيك
      // is Egyptian without parsing the Arabic name next to it.
      ...(tagged.value.length ? { alternateName: tagged.value } : {}),
    }, ...(claims ? [claims] : [])]
    // The BreadcrumbList that used to be declared here now comes from the
    // BreadCrumbs component, so the trail search engines read is the same one
    // the page shows rather than a second copy kept in step by hand.
  },
  image: () => word.value ? `/og/w/${word.value.id}.png` : undefined,
  // The canonical path is the slug even before the redirect above has run —
  // useSeo would otherwise read route.path, which for a request that arrived
  // on the old numeric URL is still that URL for this one render.
  path: () => word.value ? `/w/${word.value.slug}` : undefined,
})

const kindLabel = { word: '', phrase: 'عبارة', proverb: 'مثل شعبي' } as const
const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
const mine = (createdBy: number | null | undefined) => loggedIn.value && (user.value?.id === createdBy || user.value?.role === 'admin')
// Admins and moderators fold one entry into another of its dialect (#70).
const staff = computed(() => user.value?.role === 'admin' || user.value?.role === 'moderator')

// Which inline form is open: one at a time keeps the page calm.
const open = ref<string | null>(null)
const toggle = (key: string) => { open.value = open.value === key ? null : key }
const done = async () => { open.value = null; await refresh() }

const notice = ref(route.query.added ? 'أُضيفت الكلمة. شكراً لك!' : '')
const failure = ref('')
const remove = async (kind: 'entries' | 'examples', id: number, what: string) => {
  if (!confirm(`حذف ${what}؟`)) return
  failure.value = ''
  try { await $fetch(`/api/${kind}/${id}`, { method: 'DELETE' }); await refresh() }
  catch (e: any) { failure.value = e?.data?.statusMessage || 'تعذر الحذف' }
}
const removeWord = async () => {
  if (!word.value || !confirm('حذف الكلمة وما أضفته إليها؟')) return
  failure.value = ''
  try { await $fetch(`/api/words/${word.value.id}`, { method: 'DELETE' }); await navigateTo('/?deleted=1') }
  catch (e: any) { failure.value = e?.data?.statusMessage || 'تعذر الحذف' }
}
</script>

<template>
  <article v-if="word">
    <BreadCrumbs :trail="[{ label: word.headword }]" />
    <p role="status" v-if="notice">{{ notice }}</p>
    <p role="alert" v-if="failure">{{ failure }}</p>

    <!-- The pivot: the word itself, what it means, and nothing competing with it. -->
    <hgroup class="pivot">
      <p><b>بالفصحى</b><template v-if="kindLabel[word.kind]"> · {{ kindLabel[word.kind] }}</template></p>
      <h1><dfn>{{ word.headword }}</dfn></h1>
      <p v-if="word.definition" class="definition">{{ word.definition }}</p>
    </hgroup>

    <!-- Every dialect form at a glance; the detail waits below. -->
    <p v-if="forms.length" class="glance">
      <span>تُقال:</span>
      <template v-for="(f, i) in forms" :key="f.form">
        <template v-if="i">، </template><span :data-draft="f.draft || undefined" :title="f.draft ? 'مسودة آلية' : undefined"><a :href="`#entry-${f.entryId}`"><b>{{ shown(f) }}</b></a> <small>{{ f.dialects.join('، ') }}</small></span>
      </template>
    </p>

    <p class="tools">
      <small v-if="mine(word.createdBy)"><NuxtLink :to="`/w/${word.slug}/edit`">تعديل الكلمة</NuxtLink> · <button type="button" class="link" @click="removeWord">حذف</button> · </small>
      <FlagButton target-type="word" :target-id="word.id" />
    </p>
    <CiteBox class="tools" :page="{ id: word.id, url: `${site}/w/${word.slug}`, headword: word.headword }" />

    <section v-for="g in word.groups" :key="g.slug">
      <h2><NuxtLink :to="`/d/${g.slug}`">{{ g.nameAr }}</NuxtLink></h2>
      <dl>
        <div v-for="e in g.entries" :id="`entry-${e.id}`" :key="e.id">
          <dt :id="`c${e.linkId}`" :data-claim="claimOf(e).status">
            <NuxtLink :to="formPath(e.form)"><b :lang="dialectTag(e.dialect.slug)">{{ shown(e) }}</b></NuxtLink>
            <NuxtLink v-if="e.dialect.slug !== g.slug" :to="`/d/${e.dialect.slug}`" rel="tag">{{ e.dialect.nameAr }}</NuxtLink>
          </dt>
          <dd>
            <template v-if="open === `entry-${e.id}`">
              <EntryForm :word-id="word.id" :entry="e" @done="done" @cancel="open = null" />
            </template>
            <template v-else-if="open === `fold-${e.id}`">
              <FoldForm :entry="e" @done="done" @cancel="open = null" />
            </template>
            <template v-else>
              <LineStatus :claim="claimOf(e)" :source="e.source" :cite="{ url: e.url, form: e.form, dialect: e.dialect.nameAr, headword: word.headword }">
                <ReviewMark v-if="isDraft(e) && !settled.has(e.linkId)" :link-id="e.linkId" :my-vote="drafts.get(e.linkId) ?? 0" :dialect="e.dialect" @confirmed="onConfirmed(e)" />
              </LineStatus>
              <p v-if="e.spellings?.length" class="spellings"><small>وتُكتب أيضاً: {{ e.spellings.join('، ') }}</small></p>
              <Pronunciation v-if="e.pronunciation" :value="e.pronunciation" />
              <p v-if="e.meaning">{{ e.meaning }}</p>
              <p v-if="e.notes"><small>{{ e.notes }}</small></p>
              <ul v-if="e.examples.length">
                <li v-for="x in e.examples" :key="x.id">
                  <template v-if="open === `example-${x.id}`">
                    <ExampleForm :entry-id="e.id" :example="x" @done="done" @cancel="open = null" />
                  </template>
                  <template v-else>
                    <q :lang="dialectTag(e.dialect.slug)">{{ x.text }}</q>
                    <small v-if="x.gloss"> {{ x.gloss }}</small>
                    <small v-if="mine(x.createdBy)"> · <button type="button" class="link" :aria-expanded="open === `example-${x.id}`" @click="toggle(`example-${x.id}`)">تعديل</button> · <button type="button" class="link" @click="remove('examples', x.id, 'المثال')">حذف</button></small>
                  </template>
                </li>
              </ul>
              <p v-if="loggedIn"><small class="left">
                <template v-if="e.author">أضافها <NuxtLink :to="`/u/${e.author.id}`">{{ e.author.displayName }}</NuxtLink></template>
                <template v-if="mine(e.createdBy)"> · <button type="button" class="link" :aria-expanded="open === `entry-${e.id}`" @click="toggle(`entry-${e.id}`)">تعديل</button> · <button type="button" class="link" @click="remove('entries', e.id, 'المدخل')">حذف</button></template>
                <template v-if="loggedIn && user?.emailVerified"> · <button type="button" class="link" :aria-expanded="open === `add-example-${e.id}`" @click="toggle(`add-example-${e.id}`)">أضف مثالاً</button></template>
                <template v-if="staff"> · <button type="button" class="link" :aria-expanded="open === `fold-${e.id}`" @click="toggle(`fold-${e.id}`)">دمج</button></template>
              </small></p>
              <ExampleForm v-if="open === `add-example-${e.id}`" :entry-id="e.id" @done="done" @cancel="open = null" />
              <FlagButton target-type="entry" :target-id="e.id" />
            </template>
          </dd>
        </div>
      </dl>
    </section>

    <p v-if="!word.groups.length">لم تُضف بعد أشكال هذه {{ kindWord }} في اللهجات.</p>

    <section class="contribute">
      <h2>كيف تُقال في لهجتك؟</h2>
      <ContributeGate>
        <EntryForm v-if="open === 'add-entry'" :word-id="word.id" @done="done" @cancel="open = null" />
        <p v-else><button type="button" @click="toggle('add-entry')">أضف شكلها في لهجتك</button></p>
      </ContributeGate>
      <p><small><NuxtLink :to="`/w/${word.slug}/history`">سجل التعديلات</NuxtLink></small></p>
    </section>
  </article>
</template>

<style scoped>
/* The headword is the page. Everything under it is evidence, set quieter. */
.pivot { border-block-end: var(--thin); padding-block-end: var(--space-s); }
.pivot > h1 { font-size: var(--step-5); line-height: 1.2; margin-block-start: var(--space-3xs); }
.pivot > .definition { font-size: var(--step-1); margin-block-start: var(--space-2xs); }

/* The glance itself is styled in main.css, shared with the result cards; here
   it only needs the air that separates it from the headword above. */
.glance { margin-block-start: var(--space-s); border-block-end: var(--rule); padding-block-end: var(--space-s); }

.tools { margin-block-start: var(--space-xs); }

/* A region is a label over its entries, not a headline. */
section > h2 { font: 700 var(--step-0)/1.6 var(--naskh); color: var(--muted); }
section > h2 a { text-decoration-color: var(--hair); }
/* The invitation to contribute is not a label: it keeps its voice. */
.contribute > h2 { font: 700 var(--step-2)/1.45 var(--naskh); color: var(--ink); }

/* Each form: named, explained, evidenced — but never louder than the headword.
   No rule under a dialect's name: inside one dialect the forms are kin, held
   apart by space alone. The fine line belongs between one dialect and the next. */
section + section { border-block-start: var(--thin); padding-block-start: var(--space-m); }
section + section:last-child { border-block-start: var(--rule); }
dl > div { border-block-start: 0; padding-block: 0; scroll-margin-block-start: var(--space-s); }
dl > div + div { margin-block-start: var(--space-m); }
dt { font: 700 var(--step-1)/1.5 var(--naskh); scroll-margin-block-start: inherit; }

.left { text-align: left; }
</style>
