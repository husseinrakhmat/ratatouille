<script setup lang="ts">
/**
 * Matnni animatsiya uchun bo'laklaydi: yangi qator (\n) bo'yicha qatorlarga (niqob ichida),
 * ixtiyoriy ravishda harflarga. Ekran o'quvchi butun matnni bir marta o'qiydi.
 */
const props = withDefaults(defineProps<{ text: string; tag?: string; chars?: boolean }>(), {
  tag: 'span',
  chars: false,
});

const lines = computed(() => props.text.split('\n').map((line) => line.trim()));
const words = (line: string) => line.split(' ').filter(Boolean);
</script>

<template>
  <component :is="tag" :aria-label="lines.join(' ')">
    <span v-for="(line, li) in lines" :key="li" class="line-mask" aria-hidden="true">
      <span class="line-inner">
        <template v-if="chars">
          <template v-for="(word, wi) in words(line)" :key="wi">
            <span class="split-word"><span v-for="(ch, ci) in word" :key="ci" class="split-char">{{ ch }}</span></span>{{ wi < words(line).length - 1 ? ' ' : '' }}
          </template>
        </template>
        <template v-else>{{ line }}</template>
      </span>
    </span>
  </component>
</template>
