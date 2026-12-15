<script setup lang="ts">
/** Tashrif bo'limi: sarlavha harflari ko'tariladi, ma'lumot chiziqlari chiziladi. */
const { t, locale } = useI18n();
const settings = useSettings();
const hoursText = computed(() => hoursSummary(settings.value, t));
const where = computed(() => addressOf(settings.value, locale.value as import('@ratatouille/shared/i18n').Locale));
const root = ref<HTMLElement>();
let ctx: gsap.Context | undefined;
/** Ugra iplari kursorga cho'zilganda sahifa "nafasini ichiga oladi": fon qorayadi. */
const pulled = ref(false);

onMounted(() => {
  const { gsap } = useMotion();
  ctx = gsap.context(() => {
    gsap.fromTo('.vs-title .split-char', { yPercent: 115, rotateX: -80, opacity: 0 }, {
      yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.02, duration: 1.2,
      scrollTrigger: { trigger: '.vs-title', start: 'top 85%' },
    });
    gsap.fromTo('.vs-fade', { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, scrollTrigger: { trigger: '.vs-grid', start: 'top 85%' } });
    gsap.fromTo('.vs-rule', { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut', stagger: 0.15, scrollTrigger: { trigger: '.vs-grid', start: 'top 85%' } });
  }, root.value);
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section id="visit" ref="root" data-tone="light" class="vs grain relative overflow-hidden bg-wine py-28 text-cream md:py-36" :class="{ 'is-pulled': pulled }">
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
          <dd class="vs-fade mt-2 font-serif text-3xl">{{ hoursText }}</dd>
        </div>
        <div id="contact">
          <span class="vs-rule mb-5 block h-px origin-left bg-cream/30" />
          <dt class="vs-fade eyebrow opacity-60">{{ t('visit.where') }}</dt>
          <dd class="vs-fade mt-2 font-serif text-3xl">
            <a v-if="settings.contact.mapUrl" :href="settings.contact.mapUrl" target="_blank" rel="noopener" class="vs-link" data-cursor="link">{{ where }}<UIcon name="i-lucide-arrow-up-right" class="ml-1 inline size-5 opacity-60" /></a>
            <template v-else>{{ where }}</template>
          </dd>
        </div>
        <div v-if="settings.contact.phone">
          <span class="vs-rule mb-5 block h-px origin-left bg-cream/30" />
          <dt class="vs-fade eyebrow opacity-60">{{ t('hours.phone') }}</dt>
          <dd class="vs-fade mt-2 font-serif text-3xl tabular-nums"><a :href="telHref(settings.contact.phone)" class="vs-link" data-cursor="link">{{ prettyTel(settings.contact.phone) }}</a></dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.vs-link { background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat; transition: background-size 0.6s var(--ease-out-expo); }
.vs-link:hover { background-size: 100% 1px; }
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
