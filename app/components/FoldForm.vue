<script setup lang="ts">
/**
 * Folds this entry into another of its dialect (#70), for admins and
 * moderators: «اگعد» into «اقعد» when the two are one word. It offers the
 * entries search would take for the same word (GET /api/admin/fold-entry),
 * or the ones a typed spelling finds, shows what the fold would do (a dry
 * run), and does it on a second click. Emits `done` after the fold.
 */
const props = defineProps<{ entry: { id: number, form: string, dialect: { nameAr: string } } }>()
const emit = defineEmits<{ done: [], cancel: [] }>()
const uid = useId()

type Candidate = { id: number, form: string, spellings: string[], words: { id: number, slug: string | null, headword: string, draft: boolean }[] }
type Report = {
  keep: { id: number, form: string }, moved: number, retired: number, checked: number, examples: number,
  spellings: string[], dropped: string[], pronunciation: string | null, left: { meaning: string | null, notes: string | null }
}
const typed = ref('')
const candidates = ref<Candidate[] | null>(null)
const picked = ref<number | null>(null)
const report = ref<Report | null>(null)
const busy = ref(false)
const error = ref('')

const call = async <T,>(work: () => Promise<T>) => {
  busy.value = true; error.value = ''
  try { return await work() }
  catch (e: any) { error.value = e?.data?.statusMessage || 'تعذر ذلك'; return undefined }
  finally { busy.value = false }
}
const find = () => call(async () => {
  report.value = null; picked.value = null
  candidates.value = await $fetch<Candidate[]>('/api/admin/fold-entry', { query: { entryId: props.entry.id, ...(typed.value.trim() ? { form: typed.value } : {}) } })
})
const preview = (keepId: number) => call(async () => {
  picked.value = keepId
  report.value = await $fetch<Report>('/api/admin/fold-entry', { method: 'POST', body: { absorbId: props.entry.id, keepId, dryRun: true } })
})
const fold = () => call(async () => {
  if (!picked.value) return
  await $fetch('/api/admin/fold-entry', { method: 'POST', body: { absorbId: props.entry.id, keepId: picked.value, dryRun: false } })
  emit('done')
})
onMounted(find)
</script>

<template>
  <form @submit.prevent="find">
    <fieldset :disabled="busy">
      <legend>دمج «{{ entry.form }}» في مدخل آخر ({{ entry.dialect.nameAr }})</legend>
      <p role="alert" v-if="error">{{ error }}</p>
      <p><small>للمدخلين يكونان كلمة واحدة بكتابتين. تنتقل سطور هذا المدخل وأمثلته إلى الآخر، ويصير «{{ entry.form }}» من كتاباته الأخرى، ثم يُحذف هذا. وكلمتان تُكتبان مثل بعضهما ليستا للدمج.</small></p>

      <p v-if="candidates && !candidates.length">لا مدخل في اللهجة يُكتب مثله. اكتب الكتابة التي تريد الدمج فيها.</p>
      <ul v-else-if="candidates">
        <li v-for="c in candidates" :key="c.id">
          <b>{{ c.form }}</b>
          <small v-if="c.spellings.length"> (وتُكتب: {{ c.spellings.join('، ') }})</small>
          تحت
          <template v-for="(w, i) in c.words" :key="w.id"><template v-if="i">، </template><NuxtLink :to="`/w/${w.slug}`" target="_blank">{{ w.headword }}</NuxtLink><small v-if="w.draft"> (مسودة)</small></template>
          <template v-if="!c.words.length"><small>لا كلمة</small></template>
          · <button type="button" class="link" :aria-pressed="picked === c.id" @click="preview(c.id)">ادمج فيه</button>
        </li>
      </ul>

      <p>
        <label :for="`${uid}-form`">أو ابحث بكتابة أخرى</label>
        <input :id="`${uid}-form`" v-model="typed" maxlength="80" />
        <button type="submit">ابحث</button>
      </p>

      <div v-if="report" role="status">
        <p><b>دمج «{{ entry.form }}» في «{{ report.keep.form }}»:</b></p>
        <ul>
          <li>{{ report.moved }} سطر ينتقل إلى «{{ report.keep.form }}»<template v-if="report.retired">، و{{ report.retired }} يُحذف لأن «{{ report.keep.form }}» تحت الكلمة نفسها<template v-if="report.checked"> (ويؤكَّد السطر الباقي، فالمحذوف كان مؤكَّداً)</template></template>.</li>
          <li v-if="report.examples">{{ report.examples }} مثال ينتقل.</li>
          <li>كتاباته الأخرى بعدها: {{ report.spellings.join('، ') || '—' }}<template v-if="report.dropped.length">؛ ولا مكان لـ{{ report.dropped.join('، ') }}</template>.</li>
          <li v-if="report.pronunciation">يأخذ النطق <code dir="ltr">{{ report.pronunciation }}</code>.</li>
          <li v-if="report.left.meaning">لا ينتقل المعنى «{{ report.left.meaning }}»: انسخه بنفسك إن صدق على الكلمتين.</li>
          <li v-if="report.left.notes">لا تنتقل الملاحظة «{{ report.left.notes }}»: انسخها بنفسك إن لزم.</li>
        </ul>
        <p><button type="button" @click="fold">ادمج</button></p>
      </div>
      <p><button type="button" @click="emit('cancel')">إلغاء</button></p>
    </fieldset>
  </form>
</template>
