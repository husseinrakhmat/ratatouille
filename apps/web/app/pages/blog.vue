<script setup lang="ts">
/**
 * Blog sahifasi (/blog): oq marmar ustida retseptlar, oshxona sirlari va yangiliklar.
 * Fon tekis rang emas — SVG shovqin bilan chizilgan yengil marmar tomirlari,
 * shunda ingredientlar haqiqiy stol ustida yotgandek ko'rinadi.
 */
const { t } = useI18n();
useSeoMeta({
  title: () => `${t('nav.blog')} — Ratatouille`,
  description: () => t('blog.seoDesc'),
  ogTitle: () => `${t('nav.blog')} — Ratatouille`,
  ogDescription: () => t('blog.seoDesc'),
  ogImage: '/images/dishes/manti.webp',
});

const tone = useHeaderTone();
const title = useHeaderTitle();
const chapter = useStoryChapter();
onMounted(() => {
  tone.value = 'dark';
  title.value = '';
  chapter.value = 3;
});
</script>

<template>
  <main class="blog-marble relative text-ink">
    <BlogHero />
    <BlogStories />
    <BlogChefs />
    <BlogNewsletter />
  </main>
</template>

<style scoped>
.blog-marble {
  background-color: #f3f0eb;
  background-image:
    radial-gradient(ellipse 60% 40% at 15% 10%, rgb(255 255 255 / 0.75), transparent 70%),
    radial-gradient(ellipse 50% 35% at 85% 55%, rgb(255 255 255 / 0.5), transparent 70%),
    url('/images/blog/marble.webp');
  background-size: auto, auto, 1024px 1024px;
}
</style>
