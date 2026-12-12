<script setup lang="ts">
/**
 * Kuzatish kodi — aeroport tablosidagidek: har bir katakcha bir necha tasodifiy
 * harfdan o'tib, o'z harfida to'xtaydi. Kataklar chapdan o'ngga navbat bilan "o'tiradi".
 */
const props = withDefaults(defineProps<{ code: string; play?: boolean; delay?: number; size?: 'md' | 'lg' }>(), { play: true, delay: 0, size: 'lg' });
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const cells = ref<HTMLElement[]>([]);
const chars = computed(() => [...props.code]);

function run() {
  const { gsap, reduced } = useMotion();
  cells.value.forEach((cell, i) => {
    const face = cell.querySelector<HTMLElement>('.face')!;
    const final = chars.value[i] ?? '';
    if (reduced) {
      face.textContent = final;
      return;
    }
    const turns = 7 + i * 2;
    const tl = gsap.timeline({ delay: props.delay + i * 0.07 });
    for (let k = 0; k < turns; k++) {
      const last = k === turns - 1;
      tl.fromTo(
        face,
        { rotationX: -88, opacity: 0.4 },
        {
          rotationX: 0,
          opacity: 1,
          duration: last ? 0.42 : 0.07,
          ease: last ? 'back.out(2.2)' : 'none',
          onStart: () => {
            face.textContent = last ? final : ALPHA[Math.floor(Math.random() * ALPHA.length)]!;
          },
        },
      );
    }
    tl.fromTo(cell, { y: 0 }, { keyframes: [{ y: 3, duration: 0.08 }, { y: 0, duration: 0.5, ease: 'elastic.out(1, 0.4)' }] });
  });
}

watch(
  () => props.play,
  (p) => p && nextTick(run),
);
onMounted(() => {
  if (props.play) run();
});
</script>

<template>
  <span class="flap" :class="`flap-${size}`" :aria-label="code" role="text">
    <span v-for="(c, i) in chars" :key="i" ref="cells" class="cell" aria-hidden="true">
      <span class="face">{{ play ? '' : c }}</span>
      <span class="seam" />
    </span>
  </span>
</template>

<style scoped>
.flap { display: inline-flex; gap: 0.35em; perspective: 600px; }
.cell {
  position: relative;
  display: grid;
  place-items: center;
  width: 1.18em;
  height: 1.5em;
  border-radius: 0.18em;
  background: linear-gradient(180deg, #33221e 0%, #2a1a17 49.6%, #22140f 50.4%, #2a1a17 100%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.08),
    0 0.14em 0.3em -0.08em rgb(20 8 6 / 0.55);
  overflow: hidden;
}
.face {
  display: block;
  font-family: var(--font-sans);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--color-cream);
  transform-origin: 50% 50%;
  backface-visibility: hidden;
}
.seam { position: absolute; inset: 50% 0 auto; height: 1px; background: rgb(0 0 0 / 0.45); box-shadow: 0 1px 0 rgb(255 255 255 / 0.05); }
.flap-lg { font-size: clamp(1.8rem, 3.2vw, 2.8rem); }
.flap-md { font-size: 1.45rem; }
</style>
