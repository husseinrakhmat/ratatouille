<script setup lang="ts">
/**
 * Marmar ustida "suzib yurgan" ingredient. Qatlamlar alohida harakat qiladi:
 * tashqi — kirish animatsiyasi, .fl-scroll — scroll parallaksi,
 * .fl-mouse — sichqonchaga ergashish, img — sekin nafas olish (suzish).
 * depth katta bo'lsa — ingredient "yaqinroq": tezroq siljiydi va soyasi kattaroq.
 */
withDefaults(defineProps<{ src: string; depth?: number; size?: string; flip?: boolean }>(), {
  depth: 1,
  size: '7rem',
  flip: false,
});
</script>

<template>
  <div data-float :data-depth="depth" class="fl" :style="{ width: size }" aria-hidden="true">
    <div class="fl-scroll">
      <div class="fl-mouse">
        <img :src="src" alt="" loading="lazy" decoding="async" draggable="false" class="fl-img" :class="{ 'fl-flip': flip }" :style="{ '--d': depth }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.fl {
  position: absolute;
  pointer-events: none;
  z-index: 0;
}
.fl-img {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
  filter: drop-shadow(0 calc(10px * var(--d)) calc(14px * var(--d)) rgb(60 40 30 / 0.22));
}
.fl-flip {
  transform: scaleX(-1);
}
</style>
