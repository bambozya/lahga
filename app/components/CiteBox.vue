<script setup lang="ts">
import { lineBibtex, lineCitation, pageBibtex, pageCitation, type LineCite, type PageCite } from '~~/shared/utils/cite'

/**
 * «المرجع» (#65, decision 22 in docs/REFERENCE.md): a citation for one line,
 * or for the whole word page, ready to copy. It opens in the browser's own
 * <details>, and the text is in the cached page, so it works without
 * JavaScript: a tap on the text selects all of it. The copy buttons only
 * appear once the page has loaded, so nobody sees one that does nothing.
 *
 * The access date is the reader's own day. The cached page carries the day it
 * was rendered (useState hands it to the browser unchanged, so hydration
 * agrees), and the browser puts today in its place once it has loaded.
 */
const props = defineProps<{ line?: LineCite, page?: PageCite & { id: number } }>()

const dayOf = (d: Date): [number, number, number] => [d.getFullYear(), d.getMonth(), d.getDate()]
const today = useState('cite-day', () => dayOf(new Date()))
const ready = ref(false)
onMounted(() => { today.value = dayOf(new Date()); ready.value = true })

const day = computed(() => new Date(...today.value))
const text = computed(() => props.line ? lineCitation(props.line, day.value) : pageCitation(props.page!, day.value))
const bib = computed(() => props.line ? lineBibtex(props.line, day.value) : pageBibtex(props.page!, day.value))
// The address shown left to right in the Arabic sentence: unisolated, one
// with an Arabic word in it (/w/نافذة) came out as «نافذة/https://lahga.fyi/w».
// Only the display: what is copied is `text`, unchanged.
const parts = computed((): [string, string, string] => {
  const url = props.line?.url ?? props.page!.url
  const at = text.value.indexOf(url)
  return at < 0 ? [text.value, '', ''] : [text.value.slice(0, at), url, text.value.slice(at + url.length)]
})

const copied = ref<'text' | 'bib' | null>(null)
const textEl = ref<HTMLElement>()
const bibEl = ref<HTMLElement>()
async function copy(which: 'text' | 'bib') {
  try {
    await navigator.clipboard.writeText(which === 'text' ? text.value : bib.value)
    copied.value = which
    setTimeout(() => { if (copied.value === which) copied.value = null }, 2000)
  }
  catch {
    // No clipboard (an in-app browser, a refused permission): select it, so a long press copies it.
    const el = which === 'text' ? textEl.value : bibEl.value
    if (el) window.getSelection()?.selectAllChildren(el)
  }
}
</script>

<template>
  <details class="cite">
    <summary><small>المرجع</small></summary>
    <p ref="textEl" class="copyable">{{ parts[0] }}<bdi v-if="parts[1]" dir="ltr">{{ parts[1] }}</bdi>{{ parts[2] }}</p>
    <p v-if="ready"><small><button type="button" class="link" @click="copy('text')">انسخ</button> <span aria-live="polite">{{ copied === 'text' ? 'نُسخ' : '' }}</span></small></p>
    <pre ref="bibEl" class="copyable" dir="ltr">{{ bib }}</pre>
    <p v-if="ready"><small><button type="button" class="link" @click="copy('bib')">انسخ BibTeX</button> <span aria-live="polite">{{ copied === 'bib' ? 'نُسخ' : '' }}</span></small></p>
  </details>
</template>

<style scoped>
summary {
  display: inline;
  list-style: none;
  cursor: pointer;
  color: var(--muted);
  text-decoration: underline dotted;
  text-decoration-color: var(--hair);
  text-underline-offset: 0.3em;
}
summary::-webkit-details-marker { display: none; }
summary:hover,
summary:focus-visible { color: var(--accent); text-decoration-color: currentColor; }
details[open] > summary { color: var(--ink); }
.cite { min-width: 0; max-width: 100%; }
details > * + * { margin-block-start: var(--space-3xs); }
/* One tap takes the whole citation, which is what a phone needs to copy it.
   Long addresses wrap inside the column rather than widen the page. */
.copyable { user-select: all; -webkit-user-select: all; overflow-wrap: anywhere; }
p.copyable { font-size: var(--step--1); }
/* The page's own font: in a monospace one, Arabic letters do not join. */
pre {
  margin: 0;
  max-width: 100%;
  font: inherit;
  font-size: var(--step--2);
  white-space: pre-wrap;
  text-align: left;
}
</style>
