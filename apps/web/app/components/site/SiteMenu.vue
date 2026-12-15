<script setup lang="ts">
import { localeNames, type Locale } from '@ratatouille/shared/i18n';

/** To'liq ekranli menyu: burger nuqtasidan doira bo'lib ochiladi, havolalar 3D aylanib chiqadi. */
const { t, locale, locales, setLocale } = useI18n();
const settings = useSettings();
const open = useMenuOpen();
const root = ref<HTMLElement>();
const items = computed(() => [
  { label: t('nav.home'), to: '#top' },
  { label: t('nav.menu'), to: '/menu' },
  { label: t('nav.blog'), to: '/blog' },
  { label: t('nav.reserve'), to: '#tables' },
  { label: t('nav.contact'), to: '#contact' },
]);

let tl: gsap.core.Timeline | undefined;

watch(open, (v) => {
  const { gsap, lenis, reduced } = useMotion();
  if (!root.value) return;
  tl?.kill();
  if (v) {
    lenis.stop();
    root.value.style.visibility = 'visible';
    tl = gsap.timeline();
    tl.fromTo(root.value, { clipPath: 'circle(0% at calc(100% - 3rem) 2.4rem)' }, { clipPath: 'circle(150% at calc(100% - 3rem) 2.4rem)', duration: reduced ? 0.01 : 1.1, ease: 'expo.inOut' })
      .fromTo(root.value.querySelectorAll('.menu-link .split-char'), { yPercent: 120, rotateX: -80, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.012, duration: 1, ease: 'expo.out' }, 0.45)
      .fromTo(root.value.querySelectorAll('[data-mfade]'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.9 }, 0.7);
  } else {
    lenis.start();
    tl = gsap.timeline({ onComplete: () => { if (root.value) root.value.style.visibility = 'hidden'; } });
    tl.to(root.value.querySelectorAll('.menu-link .split-char'), { yPercent: -110, opacity: 0, stagger: 0.006, duration: 0.45, ease: 'power3.in' })
      .to(root.value, { clipPath: 'circle(0% at calc(100% - 3rem) 2.4rem)', duration: reduced ? 0.01 : 0.9, ease: 'expo.inOut' }, 0.2);
  }
});

const { hrefFor, follow } = useNav();
function go(to: string) {
  open.value = false;
  setTimeout(() => follow(to), 500);
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false;
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div
    ref="root"
    class="grain fixed inset-0 z-40 flex flex-col overflow-hidden bg-wine-deep text-cream"
    style="visibility: hidden; clip-path: circle(0% at calc(100% - 3rem) 2.4rem)"
    role="dialog"
    aria-modal="true"
    :aria-hidden="!open"
  >
    <nav class="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center gap-1 px-6 pt-24 sm:px-12">
      <a
        v-for="(item, i) in items"
        :key="item.to"
        :href="hrefFor(item.to)"
        class="menu-link group flex items-baseline gap-5"
        data-cursor="link"
        @click.prevent="go(item.to)"
      >
        <span class="w-8 font-sans text-xs opacity-50" data-mfade>0{{ i + 1 }}</span>
        <SplitText :text="item.label" chars class="display text-[clamp(2.8rem,9vw,7.5rem)] transition-[letter-spacing,color] duration-700 group-hover:tracking-[0.02em] group-hover:text-gold" />
      </a>
    </nav>
    <div class="mx-auto flex w-full max-w-[1320px] flex-wrap items-end justify-between gap-6 px-6 pb-10 sm:px-12">
      <div data-mfade>
        <p class="eyebrow mb-3 opacity-60">{{ t('nav.language') }}</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="l in locales"
            :key="l.code"
            type="button"
            class="rounded-full px-4 py-2 text-xs tracking-wider transition-colors"
            :class="locale === l.code ? 'bg-cream text-wine' : 'bg-white/5 hover:bg-white/15'"
            data-cursor="link"
            @click="setLocale(l.code)"
          >
            {{ localeNames[l.code as Locale] }}
          </button>
        </div>
      </div>
      <p class="font-serif text-lg italic opacity-70" data-mfade>{{ hoursSummary(settings, t) }} · {{ addressOf(settings, locale as Locale) }}</p>
    </div>
  </div>
</template>
