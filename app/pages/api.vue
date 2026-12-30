<script setup lang="ts">
import { RATE_LIMITS } from '~~/shared/config/rules'

// The read API (#67, decision 23 in docs/REFERENCE.md): what already answers
// the site's own pages, documented, with the fields promised to stay. No new
// endpoints until someone asks. The rate limits are read from
// shared/config/rules.ts, so the page cannot drift from what the server does.
const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
const perMinute = (r: { limit: number, windowMs: number }) => Math.round(r.limit * 60_000 / r.windowMs)

// One line as /api/words/<slug> returns it, trimmed to the promised fields.
const sample = `{
  "url": "${site}/c/2701",
  "form": "شباك",
  "formVocalized": "شبّاك",
  "dialect": { "slug": "egyptian", "nameAr": "مصري" },
  "claim": { "status": "cited", "confirmed": false, "cited": true, "people": 0 },
  "source": { "slug": "wiktionary", "kind": "wiki", "name": "ويكاموس، عبر kaikki.org",
              "url": "https://kaikki.org/dictionary/", "licence": "CC BY-SA" },
  "spellings": [], "pronunciation": null, "meaning": null, "notes": null,
  "examples": []
}`

useSeo({
  title: 'واجهة القراءة',
  description: 'كيف يقرأ برنامج معجم لهجة: عناوين JSON للكلمة والشكل واللهجة، والحقول الثابتة فيها ومنها حالة كل سطر ومصدره، وحدود الطلبات، والرخصة.',
})
</script>

<template>
  <article>
    <BreadCrumbs :trail="[{ label: 'البيانات المفتوحة', to: '/data' }, { label: 'واجهة القراءة' }]" />
    <h1>واجهة القراءة</h1>
    <p>
      الصفحات تُبنى من عناوين JSON عامة، وهذه هي واجهة القراءة: لا شيء
      مخفي، ولا مفتاح، ولا تسجيل. من يريد المعجم كله فالأيسر له
      <NuxtLink to="/data">الملفان المفتوحان</NuxtLink>، ومن يريد كلمة أو شكلاً
      أو لهجة بعينها فهذه عناوينها. لا تُضاف عناوين جديدة حتى يطلبها أحد.
    </p>

    <h2>العناوين</h2>
    <p>كلها تحت <code dir="ltr">{{ site }}</code>، وتُسأل بطلب <code dir="ltr">GET</code> عادي.</p>
    <dl class="endpoints">
      <div>
        <dt><code dir="ltr">/api/words/&lt;slug&gt;</code></dt>
        <dd>
          صفحة كلمة: الكلمة الفصيحة، وتحتها أشكالها في اللهجات مجموعة حسب
          المنطقة. <code>&lt;slug&gt;</code> هو ما بعد <code>/w/</code> في
          عنوان الصفحة («نافذة»)، أو رقم الكلمة.
        </dd>
      </div>
      <div>
        <dt><code dir="ltr">/api/forms/&lt;slug&gt;</code></dt>
        <dd>
          صفحة شكل دارج: كل المعاني التي يقولها هذا الرسم، ومن يقوله بكل معنى.
          <code>&lt;slug&gt;</code> هو ما بعد <code>/f/</code>، والمسافة فيه
          شَرطة («ما-تقلقش»)؛ وأي كتابة أخرى للشكل تقود إليه.
        </dd>
      </div>
      <div>
        <dt><code dir="ltr">/api/dialects/&lt;slug&gt;</code></dt>
        <dd>
          لهجة وأشكالها، معها اللهجات المتفرعة منها. <code>&lt;slug&gt;</code>
          اسم اللهجة باللاتينية كما في <code>/d/</code>
          (<code>egyptian</code>، <code>levantine</code>…).
          <code>?limit=</code> يحدد العدد (100 على الأكثر)، و<code>?random=1</code>
          يسحبها عشوائياً بدل الأعلى تأييداً.
        </dd>
      </div>
      <div>
        <dt><code dir="ltr">/data/lahga.json</code> و<code dir="ltr">/data/entries.csv</code></dt>
        <dd>
          المعجم كله: <a :href="`${site}/data/lahga.json`">lahga.json</a>
          و<a :href="`${site}/data/entries.csv`">entries.csv</a>، يُعاد بناؤهما
          خلال ساعة من أي تعديل. حقولهما مشروحة في
          <NuxtLink to="/data">صفحة البيانات</NuxtLink>.
        </dd>
      </div>
    </dl>
    <p>
      كلمة أو شكل أو لهجة غير موجودة تُجاب بالرمز 404. الأجوبة بالعربية،
      والنص كما هو في الصفحات.
    </p>

    <h2>الحقول الثابتة</h2>
    <p>
      هذه الحقول باقية بأسمائها ومعانيها؛ إن تغيّر شيء منها فسيُذكر هنا قبل
      أن يتغيّر. في <code>/api/words/&lt;slug&gt;</code>:
      <code>id</code> و<code>slug</code> و<code>headword</code>
      و<code>definition</code> و<code>kind</code> (<code>word</code> أو
      <code>phrase</code> أو <code>proverb</code>)، ثم <code>groups</code>:
      لكل منطقة <code>slug</code> و<code>nameAr</code> و<code>entries</code>.
      ولكل سطر في <code>entries</code>:
    </p>
    <ul>
      <li><code>url</code>: عنوان السطر الثابت <code dir="ltr">/c/&lt;id&gt;</code>، وهو ما يُذكر مرجعاً.</li>
      <li><code>form</code> بلا حركات، و<code>formVocalized</code> بالتشكيل، و<code>spellings</code> كتاباته الأخرى، و<code>pronunciation</code> نطقه بترميز <NuxtLink to="/pronunciation">CAPHI</NuxtLink>.</li>
      <li><code>dialect</code>: <code>slug</code> و<code>nameAr</code>.</li>
      <li><code>meaning</code> و<code>notes</code> و<code>examples</code> (لكل مثال <code>id</code> و<code>text</code> و<code>gloss</code>).</li>
      <li>
        <code>claim</code>: حالة السطر. <code>status</code> واحدة من
        <code>draft</code> (مسودة آلية لم يتحقق منها متحدّث) و<code>cited</code>
        (موثّقة من معجم منشور) و<code>confirmed</code> (أكّدها متحدثون)
        و<code>disputed</code> (مختلف عليها)؛ و<code>confirmed</code>
        و<code>cited</code> صواب أو خطأ، فالسطر قد يكون الاثنين معاً؛
        و<code>people</code> عدد من أكّدوه.
        <NuxtLink to="/about#status">ما تعنيه كل حالة</NuxtLink>.
      </li>
      <li>
        <code>source</code>: من أين جاء السطر، أو <code>null</code>:
        <code>slug</code> و<code>kind</code> (<code>dictionary</code> أو
        <code>wiki</code> أو <code>model</code> أو <code>contributor</code>
        أو <code>unknown</code>) و<code>name</code> كما تعرضه الصفحة
        و<code>url</code> و<code>licence</code>. واسم المسودة الآلية
        «ذكاء اصطناعي»؛ وجدول <code>sources</code> في
        <a :href="`${site}/data/lahga.json`">lahga.json</a> يذكر النموذج
        وشهر الصياغة.
      </li>
    </ul>
    <p>
      وفي <code>/api/forms/&lt;slug&gt;</code>: <code>form</code>
      و<code>formVocalized</code> و<code>slug</code>، ثم <code>senses</code>:
      لكل معنى <code>word</code> (<code>id</code> و<code>slug</code>
      و<code>headword</code> و<code>definition</code> و<code>kind</code>)
      و<code>entries</code> بحقول السطر نفسها. وفي
      <code>/api/dialects/&lt;slug&gt;</code>: <code>slug</code>
      و<code>nameAr</code> و<code>descriptionAr</code> و<code>children</code>،
      ثم <code>entries</code>: لكل شكل <code>id</code> و<code>form</code>
      و<code>formVocalized</code> و<code>meaning</code> و<code>dialect</code>،
      و<code>words</code>: لكل كلمة يقولها <code>id</code> و<code>slug</code>
      و<code>headword</code> و<code>url</code> و<code>claim</code>
      و<code>source</code>.
    </p>
    <p>سطر واحد من صفحة «نافذة» كما يجيء من <code>/api/words/&lt;slug&gt;</code>:</p>
    <pre dir="ltr">{{ sample }}</pre>
    <p>
      وما سوى ذلك قد يتغيّر أو يزول دون إنذار: الحقول التي تخص من يقرأ
      (<code>myVote</code>)، وما تحتاجه الصفحات لترتيب الأشكال وعرضها
      (<code>score</code> و<code>linkScore</code> و<code>rank</code>
      و<code>linkId</code> و<code>createdBy</code> و<code>author</code>
      و<code>group</code> و<code>others</code> و<code>phrases</code>).
    </p>

    <h2>حدود الطلبات</h2>
    <p>
      الواجهة لبرنامج يعمل على خادم: أجوبتها لا تحمل
      <code>Access-Control-Allow-Origin</code>، فصفحة على موقع آخر لا تقرؤها
      من المتصفح، والملفان المفتوحان يُقرآن من أي مكان. والحد
      {{ perMinute(RATE_LIMITS.forms) }} طلباً في الدقيقة لكل عنوان IP على
      <code>/api/forms</code>، و{{ perMinute(RATE_LIMITS.words) }} على قائمة
      الكلمات؛ ومن تجاوزه يُجاب بالرمز 429 حتى تمضي الدقيقة. ونرجو في الباقي
      ألا يزيد برنامج على طلب في الثانية: الخادم واحد وصغير، ومن يريد الكثير
      فالملف أسرع له.
    </p>

    <h2>الرخصة والنسبة</h2>
    <p>
      كل ما تعطيه الواجهة برخصة
      <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ar" rel="license noopener">CC BY-SA 4.0</a>،
      كالملفين: اذكر المصدر، وانشر ما تبنيه بالرخصة نفسها. ولسطر واحد يكفي
      عنوانه في <code>url</code>؛ وفي كل صفحة زر «المرجع» يعطي النص جاهزاً.
    </p>
  </article>
</template>

<style scoped>
/* Addresses, not dictionary headwords: the site's small sans type, and a long one wraps. */
.endpoints dt {
  font: 700 var(--step-0)/1.5 var(--sans);
}
/* Every address and field name is read left to right, as one piece: unisolated, the Arabic
   around it reorders its slashes and brackets («slug>: id/ api/words/<»). */
code {
  direction: ltr;
  unicode-bidi: isolate;
  overflow-wrap: anywhere;
}
/* The page's own font: in a monospace one, Arabic letters do not join. */
pre {
  margin: 0;
  max-width: 100%;
  overflow-x: auto;
  font: inherit;
  font-size: var(--step--2);
  white-space: pre;
  text-align: left;
}
</style>
