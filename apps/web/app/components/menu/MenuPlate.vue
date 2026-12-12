<script setup lang="ts">
/**
 * Taom likopchasi. Surat bo'lsa — surat; bo'lmasa chinni likopcha chiziladi:
 * yoqasi, chuqurchasi, o'rtada taom bosh harfi va aylana bo'ylab "surat tez orada" yozuvi.
 * Bo'sh kulrang to'rtburchak o'rniga stolga qo'yilgan bo'sh likopcha — kutishni ham chiroyli qiladi.
 */
const props = withDefaults(defineProps<{ src: string | null; name: string; small?: boolean; eager?: boolean }>(), { small: false, eager: false });
const { t } = useI18n();
const initial = computed(() => props.name.trim().charAt(0).toUpperCase());
const uid = useId();
</script>

<template>
  <div class="m-plate" :class="{ 'is-empty': !src, 'is-small': small }">
    <img v-if="src" :src="src" :alt="name" class="m-plate-img" :loading="eager ? 'eager' : 'lazy'" decoding="async" draggable="false" />
    <template v-else>
      <span class="rim" aria-hidden="true" />
      <span class="well" aria-hidden="true">
        <span class="mono">{{ initial }}</span>
      </span>
      <svg v-if="!small" class="ring-text" viewBox="0 0 200 200" aria-hidden="true">
        <defs><path :id="`r-${uid}`" d="M100,100 m-79,0 a79,79 0 1,1 158,0 a79,79 0 1,1 -158,0" /></defs>
        <text><textPath :href="`#r-${uid}`" startOffset="0">{{ t('menu.photoSoon') }} · Ratatouille · {{ t('menu.photoSoon') }} · Ratatouille ·</textPath></text>
      </svg>
      <span class="sr-only">{{ name }} — {{ t('menu.photoSoon') }}</span>
    </template>
  </div>
</template>

<style scoped>
.m-plate {
  position: relative;
  aspect-ratio: 1;
  width: 100%;
  border-radius: 9999px;
}
.m-plate-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 22px 22px rgb(42 26 23 / 0.28)) drop-shadow(0 4px 6px rgb(42 26 23 / 0.16));
  user-select: none;
}
.is-empty {
  box-shadow:
    0 26px 40px -18px rgb(42 26 23 / 0.38),
    0 4px 10px -4px rgb(42 26 23 / 0.18);
}
.rim {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background:
    radial-gradient(circle at 32% 26%, #fffdf9 0%, #f7f1e7 38%, #e9e0d1 72%, #d9cdb9 100%);
  box-shadow:
    inset 0 2px 1px rgb(255 255 255 / 0.9),
    inset 0 -6px 14px rgb(120 90 60 / 0.18);
}
.well {
  position: absolute;
  inset: 17%;
  display: grid;
  place-items: center;
  border-radius: 9999px;
  background: radial-gradient(circle at 60% 70%, #fbf7f0 0%, #f1e9dc 70%, #e7dccb 100%);
  box-shadow:
    inset 0 6px 12px rgb(120 90 60 / 0.16),
    inset 0 -2px 2px rgb(255 255 255 / 0.85),
    0 0 0 1px rgb(200 155 90 / 0.35);
}
.mono {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: clamp(2rem, 30cqi, 5rem);
  line-height: 1;
  color: rgb(106 26 28 / 0.55);
  transform: translateY(-4%);
}
.m-plate { container-type: inline-size; }
.mono { font-size: 34cqi; }
.is-small .mono { font-size: 40cqi; }
.ring-text {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.ring-text text {
  font-family: var(--font-sans);
  font-size: 7.4px;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  fill: rgb(42 26 23 / 0.38);
}
</style>
