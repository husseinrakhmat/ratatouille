<script setup lang="ts">
/**
 * Tashrif bo'limi: cheksiz yugurik yozuv scroll tezligiga javob beradi
 * (tez aylantirsangiz tezlashadi va qiyshayadi, teskari aylantirsangiz orqaga yuradi).
 */
const { t } = useI18n();
const root = ref<HTMLElement>();
let ctx: gsap.Context | undefined;
/** Ugra iplari kursorga cho'zilganda sahifa "nafasini ichiga oladi": fon qorayadi, yozuv sekinlashadi. */
const pulled = ref(false);

onMounted(() => {
  const { gsap, lenis, reduced } = useMotion();
  ctx = gsap.context(() => {
    gsap.fromTo('.vs-title .split-char', { yPercent: 115, rotateX: -80, opacity: 0 }, {
      yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.02, duration: 1.2,
      scrollTrigger: { trigger: '.vs-title', start: 'top 85%' },
    });
    gsap.fromTo('.vs-fade', { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, scrollTrigger: { trigger: '.vs-grid', start: 'top 85%' } });
    gsap.fromTo('.vs-rule', { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut', stagger: 0.15, scrollTrigger: { trigger: '.vs-grid', start: 'top 85%' } });

    if (reduced) return;
    const track = root.value!.querySelector<HTMLElement>('.mq-track')!;
    const loop = gsap.to(track, { xPercent: -50, duration: 28, ease: 'none', repeat: -1 });
    const skewTo = gsap.quickTo(track, 'skewX', { duration: 0.5, ease: 'power3' });
    lenis.on('scroll', ({ velocity }: { velocity: number }) => {
      const v = gsap.utils.clamp(-30, 30, velocity);
      loop.timeScale(1 + Math.abs(v) / 4);
      if (v < -0.5) loop.timeScale(-(1 + Math.abs(v) / 4));
      skewTo(-v * 0.35);
    });
    watch(pulled, (p) => gsap.to(loop, { timeScale: p ? 0.25 : 1, duration: 1.2, ease: 'expo.out' }));
  }, root.value);
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section id="visit" ref="root" data-tone="light" class="vs grain relative overflow-hidden bg-wine py-28 text-cream md:py-36" :class="{ 'is-pulled': pulled }">
    <div class="mb-20 overflow-hidden whitespace-nowrap md:mb-28" aria-hidden="true">
      <div class="mq-track inline-flex will-change-transform">
        <span v-for="n in 2" :key="n" class="display pr-10 text-[clamp(3.5rem,10vw,10rem)] text-cream/90">
          {{ t('visit.marquee') }} <span class="font-serif text-gold italic normal-case">✦</span>&nbsp;
        </span>
      </div>
    </div>

    <div class="vs-grid grid gap-14 px-6 sm:px-[9vw] md:grid-cols-[1.3fr_1fr]">
      <div>
        <p class="vs-fade eyebrow mb-5 opacity-70">{{ t('visit.eyebrow') }}</p>
        <SplitText tag="h2" chars :text="t('visit.title')" class="vs-title display text-[clamp(2.4rem,5.5vw,5.6rem)]" />
        <div class="vs-fade mt-10 flex flex-wrap items-center gap-4">
          <NoodleCta @active="(v) => (pulled = v)"><RButton :label="t('story.ch3Cta')" to="#tables" variant="cream" size="lg" /></NoodleCta>
        </div>
      </div>
      <dl class="flex flex-col gap-8 self-end">
        <div>
          <span class="vs-rule mb-5 block h-px origin-left bg-cream/30" />
          <dt class="vs-fade eyebrow opacity-60">{{ t('visit.hours') }}</dt>
          <dd class="vs-fade mt-2 font-serif text-3xl">{{ t('visit.hoursValue') }}</dd>
        </div>
        <div id="contact">
          <span class="vs-rule mb-5 block h-px origin-left bg-cream/30" />
          <dt class="vs-fade eyebrow opacity-60">{{ t('visit.where') }}</dt>
          <dd class="vs-fade mt-2 font-serif text-3xl">{{ t('visit.whereValue') }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.vs::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  background: radial-gradient(60rem 40rem at 30% 70%, transparent, rgb(20 4 6 / 0.55));
  opacity: 0;
  transition: opacity 1.2s var(--ease-out-expo);
  pointer-events: none;
}
.vs.is-pulled::before {
  opacity: 1;
}
.vs > * {
  position: relative;
  z-index: 1;
}
</style>
