<script setup lang="ts">
/**
 * Add or edit a dialect entry. With `entry` it edits (PATCH), otherwise it adds one
 * to `wordId` (POST). Emits `done` after a successful save, `cancel` on cancel.
 */
import { joinSpellings, splitSpellings } from '~~/shared/utils/spellings'
const props = defineProps<{
  wordId: number
  entry?: { id: number, form: string, formVocalized?: string | null, pronunciation?: string | null, spellings?: string[], meaning?: string | null, notes?: string | null, dialect: { slug: string } }
}>()
const emit = defineEmits<{ done: [], cancel: [] }>()
const uid = useId()
const form = reactive({
  dialect: props.entry?.dialect.slug ?? '',
  // One field, with the harakat when the entry has them: the server splits
  // it into the bare form and the vowelled one (splitForm).
  form: props.entry?.formVocalized ?? props.entry?.form ?? '',
  pronunciation: props.entry?.pronunciation ?? '',
  // One line, comma-separated; split on the way out (splitSpellings).
  spellings: joinSpellings(props.entry?.spellings ?? []),
  meaning: props.entry?.meaning ?? '',
  notes: props.entry?.notes ?? '',
  exampleText: '',
  exampleGloss: '',
  reason: '',
})
// The dialect already has this form under other words (#70): the person says
// whether it is the same word (one entry, linked here too) or another one.
type Existing = { id: number, form: string, words: { slug: string | null, headword: string }[] }
const existing = ref<Existing[] | null>(null)
const choice = ref<{ link?: number, separate?: boolean }>({})
watch(() => [form.form, form.dialect], () => { existing.value = null; choice.value = {} })
const choose = (c: { link?: number, separate?: boolean }) => { choice.value = c; run() }

const { busy, error, run } = useForm(async () => {
  if (props.entry) {
    await $fetch(`/api/entries/${props.entry.id}`, { method: 'PATCH', body: { dialect: form.dialect, form: form.form, pronunciation: form.pronunciation, spellings: splitSpellings(form.spellings), meaning: form.meaning, notes: form.notes, reason: form.reason } })
  } else {
    try {
      await $fetch('/api/entries', { method: 'POST', body: {
        wordId: props.wordId, dialect: form.dialect, form: form.form, pronunciation: form.pronunciation, spellings: splitSpellings(form.spellings), meaning: form.meaning, notes: form.notes,
        example: form.exampleText.trim() ? { text: form.exampleText, gloss: form.exampleGloss } : undefined,
        ...choice.value,
      } })
    }
    catch (e: any) {
      const found = e?.data?.data?.existing as Existing[] | undefined
      if (!found?.length) throw e
      existing.value = found
      return
    }
  }
  emit('done')
})
</script>

<template>
  <form @submit.prevent="run">
    <fieldset :disabled="busy">
      <legend>{{ entry ? 'تعديل المدخل' : 'أضف شكلها في لهجتك' }}</legend>
      <p role="alert" v-if="error">{{ error }}</p>
      <p>
        <label :for="`${uid}-dialect`">اللهجة</label>
        <DialectSelect :id="`${uid}-dialect`" v-model="form.dialect" />
      </p>
      <p>
        <label :for="`${uid}-form`">الكلمة كما تُقال في لهجتك</label>
        <input :id="`${uid}-form`" v-model="form.form" required maxlength="80" />
        <small>اكتبها بالتشكيل إن استطعت: «يِغَنِّج» لا «يغنج»، فيقرؤها من لم يسمعها قط. البحث والروابط يتجاهلان الحركات. والرسم على <NuxtLink to="/spelling">قواعد المعجم</NuxtLink>: الحرف على أصله، «قال» لا «گال».</small>
      </p>
      <p>
        <label :for="`${uid}-spellings`">كتابات أخرى <small>(اختيارية)</small></label>
        <input :id="`${uid}-spellings`" v-model="form.spellings" maxlength="400" placeholder="هاد، هد" />
        <small>إن كتبها الناس بأشكال أخرى، اذكرها مفصولة بفاصلة: «هاد، هد» تحت «هدا». كلها تقود إلى الكلمة نفسها.</small>
      </p>
      <p>
        <label :for="`${uid}-pron`">النطق <small>(اختياري)</small></label>
        <input :id="`${uid}-pron`" v-model="form.pronunciation" class="caphi" dir="ltr" maxlength="200" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="d i l w a 2 t i" />
        <small>رمز لاتيني لكل صوت وبينها مسافة: «دلوقتي» <code dir="ltr">d i l w a 2 t i</code>. <NuxtLink to="/pronunciation">جدول الرموز</NuxtLink>.</small>
      </p>
      <p>
        <label :for="`${uid}-meaning`">المعنى <small>(اختياري)</small></label>
        <textarea :id="`${uid}-meaning`" v-model="form.meaning" maxlength="400" rows="2"></textarea>
        <small>تعريف الكلمة بالفصحى يغني عنه غالباً؛ اكتبه إن كان لها في لهجتك معنى أخص أو استعمال مختلف.</small>
      </p>
      <p>
        <label :for="`${uid}-notes`">ملاحظات <small>(اختيارية)</small></label>
        <textarea :id="`${uid}-notes`" v-model="form.notes" maxlength="400" rows="2"></textarea>
        <small>متى تُستعمل، ومن يقولها، وما لونها: عامية، مهذبة، ساخرة…</small>
      </p>
      <template v-if="!entry">
        <p>
          <label :for="`${uid}-ex`">مثال <small>(اختياري)</small></label>
          <textarea :id="`${uid}-ex`" v-model="form.exampleText" maxlength="400" rows="2"></textarea>
        </p>
        <p>
          <label :for="`${uid}-gloss`">شرح المثال بالفصحى <small>(اختياري)</small></label>
          <input :id="`${uid}-gloss`" v-model="form.exampleGloss" maxlength="400" />
        </p>
      </template>
      <p v-else>
        <label :for="`${uid}-reason`">سبب التعديل <small>(اختياري)</small></label>
        <input :id="`${uid}-reason`" v-model="form.reason" maxlength="200" />
      </p>
      <div v-if="existing" role="group" :aria-labelledby="`${uid}-existing`">
        <p :id="`${uid}-existing`"><b>لهذه اللهجة هذا الشكل بالفعل تحت كلمة أخرى.</b> هل هو الكلمة نفسها؟</p>
        <p v-for="x in existing" :key="x.id">
          «{{ x.form }}» تحت
          <template v-for="(w, i) in x.words" :key="i"><template v-if="i">، </template><NuxtLink :to="`/w/${w.slug}`" target="_blank">{{ w.headword }}</NuxtLink></template>
          <br><button type="button" @click="choose({ link: x.id })">نعم، اربطه بهذه الكلمة أيضاً</button>
        </p>
        <p><button type="button" @click="choose({ separate: true })">لا، كلمة أخرى تُكتب مثله</button> <button type="button" @click="emit('cancel')">إلغاء</button></p>
        <p><small>إن ربطته بقي مدخلاً واحداً تحت الكلمتين، بنطقه ومعناه وكتاباته الأخرى كما هي، ويُضاف إليه مثالك إن كتبته. وما كتبته هنا في الحقول الأخرى لا يُحفظ.</small></p>
      </div>
      <p v-else><button type="submit">{{ entry ? 'حفظ' : 'إضافة' }}</button> <button type="button" @click="emit('cancel')">إلغاء</button></p>
    </fieldset>
  </form>
</template>
