<script setup lang="ts">
/**
 * Bosh sahifa: 3 bobli scroll hikoya (lag'mon → ingredientlar → likopcha),
 * keyin menyudan tanlov va tashrif bo'limi. Har bo'lim scroll paytida sarlavha rangini o'zgartiradi.
 */
const { t } = useI18n();
useSeoMeta({
  title: () => `Ratatouille — ${t('home.tagline')}`,
  description: () => t('story.ch1Text'),
  ogTitle: 'Ratatouille',
  ogImage: '/images/home/plate.webp',
});

const tone = useHeaderTone();
const chapter = useStoryChapter();
let ctx: gsap.Context | undefined;
onMounted(() => {
  // Blogdan qaytganda: hikoya boshidan, vino fonda
  tone.value = 'light';
  chapter.value = 0;
  useHeaderTitle().value = '';
  const { gsap, ScrollTrigger } = useMotion();
  // Footer app.vue'da sahifadan keyin mount bo'ladi, shuning uchun bir kadr kutamiz
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
    document.querySelectorAll<HTMLElement>('main [data-tone], footer[data-tone]').forEach((el) => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 40px',
        end: 'bottom 40px',
        onToggle: (self) => {
          if (self.isActive && chapter.value >= 3) tone.value = el.dataset.tone as 'light' | 'dark';
        },
      });
    });
    });
    // spiral bo'limi ekranga mahkamlanadi: undan keyingi triggerlar to'g'ri hisoblansin
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <main>
    <HomeStory />
    <HomeHighlights />
    <HomeTaste />
    <HomeAccordion />
    <HomeTandir />
    <HomeDasturxon />
    <HomeSketch />
    <HomeSpiral />
    <HomeTables />
    <HomeVisit />
  </main>
</template>
