<script setup lang="ts">
import type { Locale } from '@ratatouille/shared/i18n';
import type { BlogCategory } from '@ratatouille/shared';
import { formatDay, tr } from '~/data/blog';
import type { Article } from '~/composables/useBlog';

/**
 * "What's on our Plate" bo'limi → maqolalar. Yorliqlar ostidagi chiziq suyuqdek sirpanadi,
 * kartalar almashganda eski likopchalar aylanib, xiralashib ketadi, yangilari navbat bilan dumalab keladi.
 * Karta bosilganda likopcha kartadan o'qish oynasiga "uchib o'tadi" (shared element),
 * matn paragraflari ketma-ket tiniqlashadi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const root = ref<HTMLElement>();
const grid = ref<HTMLElement>();
const tabsEl = ref<HTMLElement>();
const line = ref<HTMLElement>();
useFloaters(root);

type Tab = 'all' | BlogCategory;
const tabs: Tab[] = ['all', 'recipes', 'secrets', 'news'];
const tab = ref<Tab>('all');
const { posts: ARTICLES } = useBlog();
const list = computed(() => (tab.value === 'all' ? ARTICLES.value : ARTICLES.value.filter((a) => a.category === tab.value)));
const shown = ref<Article[]>(list.value);
// Ma'lumot server/brauzerda kelganda (yoki admin yangilaganda) ro'yxat yangilanadi
watch(ARTICLES, () => {
  if (!busy) shown.value = list.value;
});
const count = (k: Tab) => (k === 'all' ? ARTICLES.value.length : ARTICLES.value.filter((a) => a.category === k).length);
const date = (iso: string) => formatDay(iso, lang.value);

let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
let busy = false;

function placeLine(instant = false) {
  const btn = tabsEl.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`);
  if (!btn || !line.value || !motion) return;
  motion.gsap.to(line.value, { x: btn.offsetLeft, width: btn.offsetWidth, duration: instant ? 0 : 0.8, ease: 'expo.out' });
}

function cardsIn(delay = 0) {
  if (!motion || !grid.value) return;
  const { gsap } = motion;
  const cards = grid.value.querySelectorAll('.bs-card');
  gsap.fromTo(cards, { y: 50, autoAlpha: 0, filter: 'blur(10px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1.1, ease: 'expo.out', stagger: 0.09, delay, clearProps: 'filter' });
  gsap.fromTo(grid.value.querySelectorAll('.bs-plate'), { rotate: 120, scale: 0.7 }, { rotate: 0, scale: 1, duration: 1.5, ease: 'expo.out', stagger: 0.09, delay });
  gsap.fromTo(grid.value.querySelectorAll('.bs-meta, .bs-title, .bs-excerpt, .bs-more'), { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, ease: 'expo.out', stagger: 0.03, delay: delay + 0.2 });
}

async function select(k: Tab) {
  if (k === tab.value || busy || !motion) {
    tab.value = k;
    return;
  }
  busy = true;
  const { gsap } = motion;
  const old = grid.value!.querySelectorAll('.bs-card');
  tab.value = k;
  placeLine();
  // eski kartalar: likopcha teskari aylanadi, karta xiralashib pastga tushadi (kirishdan tezroq)
  await new Promise<void>((done) => {
    gsap.to(old, { y: -24, autoAlpha: 0, filter: 'blur(8px)', duration: 0.38, ease: 'power2.in', stagger: 0.04, onComplete: done });
    gsap.to(grid.value!.querySelectorAll('.bs-plate'), { rotate: -90, scale: 0.85, duration: 0.42, ease: 'power2.in', stagger: 0.04 });
  });
  shown.value = list.value;
  await nextTick();
  // kartalar soni o'zgardi → sahifa balandligi ham; pastdagi bo'limlarning scroll nuqtalarini qayta hisoblaymiz
  motion.ScrollTrigger.refresh();
  cardsIn();
  busy = false;
}

// ── 3D egilish ────────────────────────────────────────────────────────
function tilt(e: PointerEvent) {
  if (e.pointerType === 'touch' || motion?.reduced) return;
  const card = e.currentTarget as HTMLElement;
  const r = card.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  motion?.gsap.to(card.querySelector('.bs-tilt'), { rotateY: nx * 12, rotateX: -ny * 10, duration: 0.8, ease: 'expo.out' });
  motion?.gsap.to(card.querySelector('.bs-plate'), { rotate: nx * 40, x: nx * 14, y: -10 + ny * 8, scale: 1.05, duration: 1, ease: 'expo.out' });
  card.style.setProperty('--mx', `${(nx + 0.5) * 100}%`);
  card.style.setProperty('--my', `${(ny + 0.5) * 100}%`);
}
function untilt(e: PointerEvent) {
  const card = e.currentTarget as HTMLElement;
  motion?.gsap.to(card.querySelector('.bs-tilt'), { rotateY: 0, rotateX: 0, duration: 1.2, ease: 'elastic.out(1, 0.5)' });
  motion?.gsap.to(card.querySelector('.bs-plate'), { rotate: 0, x: 0, y: 0, scale: 1, duration: 1.4, ease: 'expo.out' });
}

// ── O'qish oynasi ─────────────────────────────────────────────────────
const reading = ref<Article | null>(null);
const sheet = ref<HTMLElement>();
const fly = ref<HTMLElement>();
const closeBtn = ref<HTMLElement>();
let fromRect: DOMRect | undefined;
let lastFocus: HTMLElement | null = null;

async function open(a: Article, e: Event) {
  if (!motion) return;
  const { gsap, lenis, reduced } = motion;
  lastFocus = document.activeElement as HTMLElement;
  const src = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.bs-plate');
  fromRect = src?.getBoundingClientRect();
  reading.value = a;
  lenis.stop();
  await nextTick();
  const s = sheet.value!;
  const target = s.querySelector<HTMLElement>('.rd-plate')!;
  gsap.set(target, { autoAlpha: 0 });
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo('.rd-backdrop', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, 0)
    .fromTo(s, { y: 80, autoAlpha: 0, filter: 'blur(14px)', scale: 0.97 }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', scale: 1, duration: 1, clearProps: 'filter' }, 0.05)
    .fromTo(s.querySelectorAll('[data-rd]'), { y: 18, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.9, stagger: 0.06, clearProps: 'filter' }, 0.3);
  if (fromRect && fly.value && !reduced) {
    const to = target.getBoundingClientRect();
    const f = fly.value;
    gsap.set(f, { autoAlpha: 1, left: fromRect.left, top: fromRect.top, width: fromRect.width, height: fromRect.height, rotate: 0 });
    tl.to(f, { left: to.left, top: to.top, width: to.width, height: to.height, rotate: 200, duration: 1.15, ease: 'expo.inOut' }, 0)
      .set(target, { autoAlpha: 1 })
      .set(f, { autoAlpha: 0 });
  } else {
    tl.set(target, { autoAlpha: 1 }, 0);
  }
  tl.add(() => closeBtn.value?.focus(), 0.4);
}

function close() {
  if (!motion || !reading.value) return;
  const { gsap, lenis } = motion;
  gsap.timeline({
    onComplete: () => {
      reading.value = null;
      lenis.start();
      lastFocus?.focus();
    },
  })
    .to(sheet.value!.querySelector('.rd-plate'), { rotate: -120, scale: 0.6, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, 0)
    .to(sheet.value!, { y: 60, autoAlpha: 0, filter: 'blur(10px)', duration: 0.45, ease: 'power2.in' }, 0.05)
    .to('.rd-backdrop', { autoAlpha: 0, duration: 0.4 }, 0.15);
}

function toMenu() {
  close();
  setTimeout(() => useNav().follow('/menu'), 500);
}

const onResize = () => placeLine(true);
function onKey(e: KeyboardEvent) {
  if (!reading.value) return;
  if (e.key === 'Escape') close();
  if (e.key === 'Tab') {
    // fokus oyna ichida qoladi
    const f = [...sheet.value!.querySelectorAll<HTMLElement>('button, a[href]')];
    if (!f.length) return;
    const first = f[0]!;
    const last = f[f.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

onMounted(() => {
  motion = useMotion();
  const { gsap } = motion;
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  requestAnimationFrame(() => {
    placeLine(true);
    ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.value, start: 'top 72%', once: true }, defaults: { ease: 'expo.out' } });
      tl.from('.bs-head .line-inner', { yPercent: 115, duration: 1.2 })
        .from('.bs-sub', { y: 14, autoAlpha: 0, filter: 'blur(6px)', duration: 0.9, clearProps: 'filter' }, 0.15)
        .from('.bs-tab', { y: 14, autoAlpha: 0, duration: 0.8, stagger: 0.06 }, 0.25)
        .from(line.value!, { scaleX: 0, transformOrigin: 'left', duration: 1 }, 0.55)
        .add(() => cardsIn(), 0.35);
      gsap.set(grid.value!.querySelectorAll('.bs-card'), { autoAlpha: 0 });
    }, root.value);
  });
});
onBeforeUnmount(() => {
  ctx?.revert();
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('resize', onResize);
  if (reading.value) motion?.lenis.start();
});
</script>

<template>
  <section id="stories" ref="root" class="relative overflow-hidden px-6 py-28 sm:px-[7vw] sm:py-36">
    <BlogFloat src="/images/blog/beef.webp" :depth="1.1" size="clamp(4.5rem,7vw,7rem)" class="top-[6%] right-[6%]" />
    <BlogFloat src="/images/blog/garlic.webp" :depth="0.7" size="clamp(3rem,4vw,4.2rem)" class="top-[10%] left-[5%]" />
    <BlogFloat src="/images/blog/chili.webp" :depth="1.3" size="clamp(4rem,6vw,6.5rem)" class="bottom-[4%] left-[2%]" flip />

    <div class="relative z-[1] text-center">
      <SplitText :text="t('blog.storiesTitle')" tag="h2" class="bs-head font-serif text-[clamp(2.4rem,4.6vw,4.4rem)] leading-none font-semibold text-ink" />
      <p class="bs-sub mt-4 text-sm text-ink/55">{{ t('blog.storiesSub') }}</p>

      <div ref="tabsEl" class="relative mx-auto mt-10 inline-flex flex-wrap justify-center gap-x-2" role="tablist" :aria-label="t('blog.storiesTitle')">
        <button
          v-for="k in tabs"
          :key="k"
          :data-tab="k"
          role="tab"
          :aria-selected="tab === k"
          class="bs-tab"
          :class="{ 'is-on': tab === k }"
          data-cursor="link"
          @click="select(k)"
        >
          {{ t(`blog.${k}`) }}<sup class="bs-count">{{ count(k) }}</sup>
        </button>
        <span ref="line" class="bs-line" aria-hidden="true" />
      </div>
    </div>

    <div ref="grid" class="bs-grid relative z-[1] mx-auto mt-16 max-w-[78rem]" role="tabpanel">
      <article
        v-for="a in shown"
        :key="a.slug"
        class="bs-card group"
        tabindex="0"
        role="button"
        :aria-label="`${tr(a.title, lang)} — ${t('blog.read')}`"
        data-cursor="link"
        @pointermove="tilt"
        @pointerleave="untilt"
        @click="open(a, $event)"
        @keydown.enter.prevent="open(a, $event)"
        @keydown.space.prevent="open(a, $event)"
      >
        <div class="bs-tilt">
          <div class="bs-plate-zone">
            <span class="bs-plate-shadow" />
            <img :src="a.image" alt="" loading="lazy" class="bs-plate" />
          </div>
          <p class="bs-meta">
            <span class="bs-chip">{{ t(`blog.${a.category}`) }}</span>
            <span>{{ date(a.date) }}</span>
          </p>
          <h3 class="bs-title">{{ tr(a.title, lang) }}</h3>
          <p class="bs-excerpt">{{ tr(a.excerpt, lang) }}</p>
          <p class="bs-more">
            <span>{{ t('blog.minutes', { n: a.minutes }) }}</span>
            <span class="bs-read">{{ t('blog.read') }} <UIcon name="i-lucide-arrow-up-right" class="bs-read-ic" /></span>
          </p>
        </div>
      </article>
    </div>

    <!-- O'qish oynasi -->
    <Teleport to="body">
      <div v-if="reading" class="rd" role="dialog" aria-modal="true" :aria-label="tr(reading.title, lang)">
        <div class="rd-backdrop" @click="close" />
        <div ref="sheet" class="rd-sheet glass glass-light" data-lenis-prevent>
          <button ref="closeBtn" class="rd-close" type="button" :aria-label="t('blog.close')" data-cursor="link" @click="close">
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
          <div class="rd-plate-zone"><img :src="reading.image" alt="" class="rd-plate" /></div>
          <p class="bs-meta justify-center" data-rd>
            <span class="bs-chip">{{ t(`blog.${reading.category}`) }}</span>
            <span>{{ date(reading.date) }} · {{ t('blog.minutes', { n: reading.minutes }) }}</span>
          </p>
          <h3 class="rd-title" data-rd>{{ tr(reading.title, lang) }}</h3>
          <p class="rd-author" data-rd>{{ reading.author }}</p>
          <div class="rd-body">
            <p v-for="(p, i) in reading.body" :key="i" data-rd :class="{ 'rd-drop': i === 0 }">{{ tr(p, lang) }}</p>
          </div>
          <div class="mt-10 flex justify-center" data-rd>
            <RButton :label="t('blog.toMenu')" variant="wine" @click="toMenu" />
          </div>
        </div>
        <div ref="fly" class="rd-fly" aria-hidden="true"><img :src="reading.image" alt="" /></div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.bs-tab {
  position: relative;
  padding: 0.55rem 0.9rem 0.8rem;
  font-size: 0.82rem;
  letter-spacing: 0.04em;
  color: rgb(42 26 23 / 0.5);
  transition: color 0.5s var(--ease-out-expo);
}
.bs-tab:hover,
.bs-tab.is-on {
  color: var(--color-ink);
}
.bs-count {
  margin-left: 0.2rem;
  font-size: 0.6rem;
  color: var(--color-wine);
  opacity: 0.7;
}
.bs-line {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  width: 0;
  border-radius: 2px;
  background: var(--color-wine);
}
.bs-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(17rem, 23rem));
  justify-content: center;
  gap: 5rem 2.5rem;
}
.bs-card {
  outline: none;
  perspective: 1100px;
  cursor: pointer;
}
.bs-tilt {
  position: relative;
  text-align: center;
  transform-style: preserve-3d;
}
.bs-plate-zone {
  position: relative;
  width: min(78%, 19rem);
  aspect-ratio: 1;
  margin: 0 auto;
  transform: translateZ(40px);
}
.bs-plate {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: contain;
  will-change: transform;
}
.bs-plate-shadow {
  position: absolute;
  inset: 14%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(60 35 25 / 0.35), transparent);
  translate: 0 9%;
  filter: blur(16px);
  transition: transform 0.9s var(--ease-out-expo), opacity 0.9s var(--ease-out-expo);
}
.bs-card:hover .bs-plate-shadow,
.bs-card:focus-visible .bs-plate-shadow {
  transform: scale(1.12) translateY(10%);
  opacity: 0.75;
}
.bs-card:focus-visible .bs-title {
  text-decoration: underline;
  text-decoration-color: var(--color-wine);
  text-underline-offset: 6px;
}
.bs-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 1.6rem;
  font-size: 0.72rem;
  color: rgb(42 26 23 / 0.5);
  transform: translateZ(20px);
}
.bs-chip {
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  border: 1px solid rgb(106 26 28 / 0.22);
  color: var(--color-wine);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  font-size: 0.62rem;
  font-weight: 600;
}
.bs-title {
  margin: 0.9rem auto 0;
  max-width: 22rem;
  font-family: var(--font-serif);
  font-size: clamp(1.35rem, 1.7vw, 1.65rem);
  font-weight: 600;
  line-height: 1.15;
  color: var(--color-ink);
  text-wrap: balance;
  transform: translateZ(30px);
}
.bs-excerpt {
  margin: 0.7rem auto 0;
  max-width: 20rem;
  font-size: 0.84rem;
  line-height: 1.6;
  color: rgb(42 26 23 / 0.6);
  transform: translateZ(15px);
}
.bs-more {
  display: flex;
  justify-content: center;
  gap: 1.2rem;
  margin-top: 1.2rem;
  font-size: 0.75rem;
  color: rgb(42 26 23 / 0.45);
}
.bs-read {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--color-wine);
  font-weight: 600;
  background: linear-gradient(currentColor, currentColor) left bottom / 0 1px no-repeat;
  transition: background-size 0.6s var(--ease-out-expo);
}
.bs-card:hover .bs-read {
  background-size: 100% 1px;
}
.bs-read-ic {
  transition: transform 0.6s var(--ease-out-expo);
}
.bs-card:hover .bs-read-ic {
  transform: translate(3px, -3px) rotate(45deg);
}

/* ── o'qish oynasi ── */
.rd {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 1rem;
}
.rd-backdrop {
  position: absolute;
  inset: 0;
  background: rgb(30 18 15 / 0.38);
  backdrop-filter: blur(10px) saturate(1.2);
}
.rd-sheet {
  position: relative;
  width: min(46rem, 100%);
  max-height: min(88svh, 56rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 3rem clamp(1.4rem, 5vw, 4rem) 3.5rem;
  border-radius: 2rem;
  --glass-bg: rgb(250 247 242 / 0.86);
  color: var(--color-ink);
  text-align: center;
}
.rd-close {
  position: absolute;
  top: 1.1rem;
  right: 1.1rem;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  background: rgb(42 26 23 / 0.06);
  transition: transform 0.7s var(--ease-out-expo), background 0.4s;
}
.rd-close:hover {
  transform: rotate(90deg) scale(1.06);
  background: rgb(106 26 28 / 0.12);
}
.rd-plate-zone {
  width: clamp(9rem, 26vw, 13rem);
  aspect-ratio: 1;
  margin: 0 auto;
}
.rd-plate {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 18px 22px rgb(60 35 25 / 0.3));
}
.rd-title {
  margin: 1rem auto 0;
  max-width: 34rem;
  font-family: var(--font-serif);
  font-size: clamp(1.9rem, 3.4vw, 2.8rem);
  font-weight: 600;
  line-height: 1.05;
  text-wrap: balance;
}
.rd-author {
  margin-top: 0.8rem;
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  color: var(--color-wine);
}
.rd-body {
  margin: 2.2rem auto 0;
  max-width: 34rem;
  text-align: left;
  font-size: 1rem;
  line-height: 1.8;
  color: rgb(42 26 23 / 0.78);
}
.rd-body p + p {
  margin-top: 1.1rem;
}
.rd-drop::first-letter {
  float: left;
  margin: 0.35rem 0.6rem 0 0;
  font-family: var(--font-serif);
  font-size: 3.6rem;
  line-height: 0.8;
  font-weight: 600;
  color: var(--color-wine);
}
.rd-fly {
  position: fixed;
  z-index: 90;
  visibility: hidden;
  pointer-events: none;
}
.rd-fly img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 20px 26px rgb(60 35 25 / 0.35));
}
</style>
