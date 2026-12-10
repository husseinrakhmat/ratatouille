<script setup lang="ts">
/**
 * Maxsus kursor: aniq nuqta + inertsiya bilan ergashuvchi halqa.
 * Havola ustida halqa kattalashib "linza"ga aylanadi. Sensorli ekranda o'chiq.
 */
const dot = ref<HTMLElement>();
const ring = ref<HTMLElement>();
const enabled = ref(false);

onMounted(() => {
  const { gsap, reduced } = useMotion();
  if (reduced || !window.matchMedia('(pointer: fine)').matches) return;
  enabled.value = true;
  document.documentElement.classList.add('has-cursor');
  nextTick(() => {
    const dx = gsap.quickTo(dot.value!, 'x', { duration: 0.12, ease: 'power3' });
    const dy = gsap.quickTo(dot.value!, 'y', { duration: 0.12, ease: 'power3' });
    const rx = gsap.quickTo(ring.value!, 'x', { duration: 0.55, ease: 'power3' });
    const ry = gsap.quickTo(ring.value!, 'y', { duration: 0.55, ease: 'power3' });
    let hovering = false;
    window.addEventListener('pointermove', (e) => {
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
      const hit = (e.target as HTMLElement | null)?.closest?.('[data-cursor]');
      if (!!hit !== hovering) {
        hovering = !!hit;
        gsap.to(ring.value!, { scale: hovering ? 1.9 : 1, opacity: hovering ? 0.35 : 1, duration: 0.6, ease: 'expo.out' });
        gsap.to(dot.value!, { scale: hovering ? 0 : 1, duration: 0.4, ease: 'expo.out' });
      }
    });
    window.addEventListener('pointerdown', () => gsap.to(ring.value!, { scale: 0.7, duration: 0.2 }));
    window.addEventListener('pointerup', () => gsap.to(ring.value!, { scale: hovering ? 1.9 : 1, duration: 0.8, ease: 'elastic.out(1, 0.4)' }));
    document.addEventListener('pointerleave', () => gsap.to([dot.value!, ring.value!], { opacity: 0, duration: 0.3 }));
    document.addEventListener('pointerenter', () => gsap.to([dot.value!, ring.value!], { opacity: 1, duration: 0.3 }));
  });
});
</script>

<template>
  <div v-if="enabled" aria-hidden="true" class="pointer-events-none fixed inset-0 z-[100] mix-blend-difference">
    <div ref="ring" class="cursor-ring" />
    <div ref="dot" class="cursor-dot" />
  </div>
</template>

<style scoped>
.cursor-dot,
.cursor-ring {
  position: fixed;
  top: 0;
  left: 0;
  border-radius: 999px;
  translate: -50% -50%;
  background: #fff;
  will-change: transform;
}
.cursor-dot { width: 6px; height: 6px; }
.cursor-ring { width: 34px; height: 34px; background: transparent; box-shadow: inset 0 0 0 1px #fff; }
</style>
