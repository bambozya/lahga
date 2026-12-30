<script setup lang="ts">
import { claimLabel, type Claim } from '~~/shared/utils/claims'
import type { LineCite } from '~~/shared/utils/cite'

/**
 * A line's status in words, and its source one tap away (#58, decisions 16
 * to 19 in docs/REFERENCE.md). The status comes worked out from the API
 * (shared/utils/claims.ts), so it is in the cached page. The source opens in
 * the browser's own <details>, which needs no script. The slot is for what
 * follows the status on the same line: on a word page, a draft's
 * «هل تُقال هكذا؟» (ReviewMark). Given `cite`, the panel also offers the
 * line's «المرجع» (#65), under its source.
 */
const props = defineProps<{
  claim: Claim
  source: { slug: string, kind: string, name: string, url: string | null, licence: string | null } | null
  /** What the line's citation names, but its status: that is the label above. */
  cite?: Omit<LineCite, 'status'>
}>()

const label = computed(() => claimLabel(props.claim, props.source))
</script>

<template>
  <div class="status">
    <details>
      <summary><small>{{ label }}</small></summary>
      <p><small>
        <template v-if="!source">مصدرها غير معروف.</template>
        <template v-else-if="source.kind === 'model'">صاغها نموذج لغوي.</template>
        <template v-else-if="source.kind === 'contributor'">أضافها أحد مساهمي لهجة.</template>
        <template v-else-if="source.kind === 'unknown'">مصدرها غير معروف.</template>
        <template v-else>
          من <a v-if="source.url" :href="source.url" rel="noopener external">{{ source.name }}</a><template v-else>{{ source.name }}</template><template v-if="source.licence"> · الرخصة: <span dir="ltr">{{ source.licence }}</span></template>
        </template>
      </small></p>
      <CiteBox v-if="cite" :line="{ ...cite, status: label }" />
    </details>
    <slot />
  </div>
</template>

<style scoped>
/* One quiet line under the form. Open, the source drops in under the status
   and whatever followed the status moves under the source. */
.status {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.3em;
  color: var(--muted);
}
details[open] { flex-basis: 100%; min-width: 0; }
summary {
  display: inline;
  list-style: none;
  cursor: pointer;
  text-decoration: underline dotted;
  text-decoration-color: var(--hair);
  text-underline-offset: 0.3em;
}
summary::-webkit-details-marker { display: none; }
summary:hover,
summary:focus-visible { color: var(--accent); text-decoration-color: currentColor; }
details > p { margin-block-start: var(--space-3xs); }
</style>
