<script setup lang="ts">
/**
 * Menyu sahifasi (/menu).
 *  - Hero: sarlavha harflari ko'tariladi, o'ngda uchta likopcha oltin orbita bo'ylab aylanadi
 *    (scroll va sichqonchaga qarab 3D chuqurlik bilan).
 *  - Yopishqoq shisha panel: kategoriyalar (faol tabletka sirpanadi), qidiruv, ko'rinish almashtirgich.
 *  - Filtr va qidiruvda kartalar joyidan "oqib" yangi joyiga ko'chadi (GSAP Flip),
 *    kartalar ⇄ bosma menyu ro'yxati ham Flip bilan morflanadi.
 *  - Karta bosilsa likopcha shisha varaqqa uchib o'tadi (MenuSheet).
 */
import type { MenuCategory, MenuItem, MenuTag } from '@ratatouille/shared';
import { pickText, type Locale } from '@ratatouille/shared/i18n';

const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
useSeoMeta({
  title: () => `${t('nav.menu')} — Ratatouille`,
  description: () => t('menu.seoDesc'),
  ogTitle: () => `${t('nav.menu')} — Ratatouille`,
  ogDescription: () => t('menu.seoDesc'),
  ogImage: '/images/dishes/osh.webp',
});

const { data: menu } = await useMenu();
const categories = computed<MenuCategory[]>(() => (menu.value ?? []).filter((c) => c.items.length));
const total = computed(() => categories.value.reduce((n, c) => n + c.items.length, 0));

// ── Filtrlar ───────────────────────────────────────────────────────
const TAGS: MenuTag[] = ['popular', 'new', 'spicy', 'vegetarian'];
const TAG_ICON: Record<MenuTag, string> = { spicy: 'i-lucide-flame', vegetarian: 'i-lucide-leaf', new: 'i-lucide-sparkles', popular: 'i-lucide-heart' };
const query = ref('');
const appliedQuery = ref('');
const tags = ref<MenuTag[]>([]);
const view = ref<'cards' | 'list'>('cards');

const norm = (s: string) => s.toLocaleLowerCase().replace(/[ʻʼ'`’]/g, '');
const matches = (it: MenuItem) => {
  if (tags.value.length && !tags.value.every((tg) => it.tags.includes(tg))) return false;
  const qv = norm(appliedQuery.value.trim());
  if (!qv) return true;
  const hay = [pickText(it.name, lang.value), it.name.uz, it.name.en ?? '', it.name.ru ?? '', it.description ? pickText(it.description, lang.value) : ''].map(norm).join(' ');
  return hay.includes(qv);
};
const visibleIds = computed(() => {
  const s = new Set<string>();
  for (const c of categories.value) for (const it of c.items) if (matches(it)) s.add(it.id);
  return s;
});
const countIn = (c: MenuCategory) => c.items.filter((it) => visibleIds.value.has(it.id)).length;
const filtering = computed(() => !!appliedQuery.value.trim() || tags.value.length > 0);

// ── Taom oynasi ────────────────────────────────────────────────────
const selected = ref<MenuItem | null>(null);
const fromEl = ref<HTMLElement | null>(null);
const selectedCat = computed(() => categories.value.find((c) => c.items.some((i) => i.id === selected.value?.id)));
const similar = computed(() => (selectedCat.value?.items ?? []).filter((i) => i.id !== selected.value?.id).slice(0, 3));
function openItem(it: MenuItem, el: HTMLElement) {
  fromEl.value = el;
  selected.value = it;
}

// ── Harakat ────────────────────────────────────────────────────────
const root = ref<HTMLElement>();
const rail = ref<HTMLElement>();
const railPill = ref<HTMLElement>();
const viewThumb = ref<HTMLElement>();
const searchOpen = ref(false);
const searchEl = ref<HTMLInputElement>();
const activeCat = ref('');
let ctx: gsap.Context | undefined;
let motion: ReturnType<typeof useMotion> | undefined;
let debounce: ReturnType<typeof setTimeout> | undefined;
let spyLock = false;

const q = (sel: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(sel)] : []);

/** O'zgarishdan oldingi va keyingi joylashuvni solishtirib, kartalarni yangi joyiga "oqizadi". */
async function flip(mutate: () => void, mode: 'filter' | 'view' = 'filter') {
  if (!motion || motion.reduced || !root.value) {
    mutate();
    return;
  }
  const { Flip, gsap, ScrollTrigger } = motion;
  const targets = mode === 'view' ? q('.mcard, .plate-wrap, .msec-head') : q('.mcard, .msec-head');
  const state = Flip.getState(targets, { props: 'opacity' });
  mutate();
  await nextTick();
  Flip.from(state, {
    duration: mode === 'view' ? 0.95 : 0.75,
    ease: 'expo.inOut',
    absolute: mode === 'filter',
    nested: true,
    stagger: mode === 'view' ? 0.01 : 0.008,
    onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.86, y: 30 }, { opacity: 1, scale: 1, y: 0, duration: 0.7, ease: 'expo.out', delay: 0.15 }),
    onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.86, duration: 0.4, ease: 'power2.in' }),
    onComplete: () => ScrollTrigger.refresh(),
  });
}

watch(query, (v) => {
  clearTimeout(debounce);
  debounce = setTimeout(() => flip(() => (appliedQuery.value = v)), 180);
});
function toggleTag(tg: MenuTag, e: MouseEvent) {
  flip(() => (tags.value = tags.value.includes(tg) ? tags.value.filter((x) => x !== tg) : [...tags.value, tg]));
  if (motion && !motion.reduced) motion.gsap.fromTo(e.currentTarget as HTMLElement, { scale: 0.92 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
}
function resetFilters() {
  query.value = '';
  clearTimeout(debounce);
  flip(() => {
    appliedQuery.value = '';
    tags.value = [];
  });
}
function setView(v: 'cards' | 'list') {
  if (v === view.value) return;
  flip(() => (view.value = v), 'view');
  localStorage.setItem('menu-view', v);
  placeViewThumb(v);
}
function placeViewThumb(v: 'cards' | 'list', instant = false) {
  const btn = root.value?.querySelector<HTMLElement>(`[data-view="${v}"]`);
  if (!btn || !viewThumb.value || !motion) return;
  motion.gsap.to(viewThumb.value, { x: btn.offsetLeft, width: btn.offsetWidth, duration: instant ? 0 : 0.7, ease: 'expo.out' });
}

async function toggleSearch() {
  searchOpen.value = !searchOpen.value;
  if (searchOpen.value) {
    await nextTick();
    searchEl.value?.focus();
  } else if (query.value) query.value = '';
}

function placePill(slug: string, instant = false) {
  const btn = rail.value?.querySelector<HTMLElement>(`[data-cat="${slug}"]`);
  if (!btn || !railPill.value || !motion) return;
  motion.gsap.to(railPill.value, { x: btn.offsetLeft, width: btn.offsetWidth, duration: instant ? 0 : 0.75, ease: 'expo.out' });
  const r = rail.value!;
  const target = btn.offsetLeft - r.clientWidth / 2 + btn.offsetWidth / 2;
  r.scrollTo({ left: target, behavior: instant ? 'auto' : 'smooth' });
}
watch(activeCat, (v) => placePill(v));

function goCat(slug: string) {
  const el = document.getElementById(`cat-${slug}`);
  if (!el || !motion) return;
  activeCat.value = slug;
  spyLock = true;
  motion.lenis.scrollTo(el, { offset: -170, duration: 1.4, onComplete: () => (spyLock = false) });
  setTimeout(() => (spyLock = false), 1700);
}

function onHeroMove(e: PointerEvent) {
  if (!motion || motion.reduced || e.pointerType !== 'mouse') return;
  const x = e.clientX / innerWidth - 0.5;
  const y = e.clientY / innerHeight - 0.5;
  motion.gsap.to(q('.orbit-tilt'), { rotationY: x * 16, rotationX: -y * 12, duration: 1.2, ease: 'power3.out', overwrite: 'auto' });
  motion.gsap.to(q('.orbit-plate'), { x: (i: number) => x * (14 + i * 10), y: (i: number) => y * (10 + i * 8), duration: 1.4, ease: 'power3.out', overwrite: 'auto' });
}

function entrance() {
  if (!motion || !root.value) return;
  const { gsap, ScrollTrigger, reduced } = motion;
  ctx = gsap.context(() => {
    const d = reduced ? 0.01 : 1;
    gsap.set(q('[data-reveal]'), { opacity: 1 });
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.fromTo(q('.hero-eyebrow-line'), { scaleX: 0 }, { scaleX: 1, duration: 1.2 * d, ease: 'expo.inOut' }, 0)
      .fromTo(q('.hero-eyebrow-text'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.3em', opacity: 1, duration: 1.4 * d }, 0.1)
      .fromTo(q('.hero-title .split-char'), { yPercent: 118, rotationX: -80, opacity: 0, transformOrigin: '50% 100%' }, { yPercent: 0, rotationX: 0, opacity: 1, stagger: 0.022, duration: 1.3 * d }, 0.15)
      .fromTo(q('.hero-lead'), { y: 20, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1 * d, clearProps: 'filter' }, 0.7)
      .fromTo(q('.chip-tag'), { y: 18, opacity: 0, scale: 0.9 }, { y: 0, opacity: 1, scale: 1, stagger: 0.06, duration: 0.9 * d }, 0.85)
      .fromTo(q('.orbit-ring'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2 * d, ease: 'power2.inOut' }, 0.2)
      .fromTo(q('.orbit-plate'), { xPercent: 180, yPercent: -60, rotation: 220, scale: 0.6, opacity: 0, filter: 'blur(10px)' }, { xPercent: 0, yPercent: 0, rotation: 0, scale: 1, opacity: 1, filter: 'blur(0px)', stagger: 0.14, duration: 1.8 * d, clearProps: 'filter' }, 0.3)
      .fromTo(q('.mbar'), { y: -24, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 1.1 * d }, 0.75)
      .fromTo(q('.mbar [data-b]'), { y: -10, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.035, duration: 0.8 * d, clearProps: 'filter' }, 0.95);
    if (reduced) {
      gsap.set(q('.mcard'), { opacity: 1 });
      return;
    }

    // Orbita sekin aylanadi; scroll qilinganda tezlashib, likopchalar yuqoriga suzadi
    const spin = gsap.to(q('.orbit-spin'), { rotation: 360, duration: 90, ease: 'none', repeat: -1 });
    q('.orbit-plate img, .orbit-plate .m-plate').forEach((el) => gsap.to(el, { rotation: -360, duration: 90, ease: 'none', repeat: -1 }));
    ScrollTrigger.create({
      trigger: q('.menu-hero')[0],
      start: 'top top',
      end: 'bottom top',
      onUpdate: (s) => spin.timeScale(1 + Math.abs(s.getVelocity()) / 220),
    });
    gsap.to(q('.orbit-tilt'), { yPercent: -18, ease: 'none', scrollTrigger: { trigger: q('.menu-hero')[0], start: 'top top', end: 'bottom top', scrub: 0.6 } });

    // Bo'lim sarlavhalari: raqam niqobdan ko'tariladi, chiziq chiziladi
    q('.msec').forEach((sec) => {
      gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 82%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo(sec.querySelectorAll('.msec-num'), { yPercent: 110 }, { yPercent: 0, duration: 1.3 }, 0)
        .fromTo(sec.querySelectorAll('.msec-name .split-char'), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.025, duration: 1.1 }, 0.1)
        .fromTo(sec.querySelectorAll('.msec-rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'expo.inOut' }, 0.15)
        .fromTo(sec.querySelectorAll('.msec-count'), { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.9 }, 0.4);
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 45%',
        end: 'bottom 45%',
        onToggle: (s) => {
          if (s.isActive && !spyLock) activeCat.value = sec.dataset.slug ?? '';
        },
      });
    });

    // Kartalar: pastdan "stolga qo'yilgandek" egilib ko'tariladi, likopcha aylanib tushadi
    ScrollTrigger.batch(q('.mcard'), {
      start: 'top 92%',
      once: true,
      onEnter: (batch) => {
        gsap.fromTo(batch, { y: 90, rotationX: -22, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 100%' }, { y: 0, rotationX: 0, opacity: 1, stagger: 0.09, duration: 1.2, ease: 'expo.out', clearProps: 'transform' });
        gsap.fromTo(batch.map((b) => b.querySelector('.plate-wrap')), { rotation: -120, scale: 0.7 }, { rotation: 0, scale: 1, stagger: 0.09, duration: 1.5, ease: 'expo.out', delay: 0.1 });
      },
    });
  }, root.value);
}

const tone = useHeaderTone();
const title = useHeaderTitle();
const chapter = useStoryChapter();
onMounted(() => {
  tone.value = 'dark';
  title.value = '';
  chapter.value = 3;
  motion = useMotion();
  const saved = localStorage.getItem('menu-view');
  if (saved === 'list' || saved === 'cards') view.value = saved;
  activeCat.value = categories.value[0]?.slug ?? '';
  nextTick(() => {
    placePill(activeCat.value, true);
    placeViewThumb(view.value, true);
  });
  onIntroDone(entrance);
});
onBeforeUnmount(() => {
  ctx?.revert();
  clearTimeout(debounce);
});
</script>

<template>
  <main ref="root" class="menu-page relative overflow-x-clip text-ink">
    <!-- ── Hero ─────────────────────────────────────────────── -->
    <section class="menu-hero relative mx-auto grid max-w-[1320px] items-center gap-10 px-6 pt-36 pb-14 md:grid-cols-[1.1fr_0.9fr] md:px-10 md:pt-40" @pointermove="onHeroMove">
      <div>
        <p class="flex items-center gap-4" data-reveal>
          <span class="hero-eyebrow-line h-px w-14 origin-left bg-wine/60" />
          <span class="hero-eyebrow-text text-[0.72rem] font-semibold tracking-[0.3em] text-wine uppercase">{{ t('menu.eyebrow') }}</span>
        </p>
        <SplitText :text="t('menu.title')" tag="h1" chars class="hero-title mt-6 block font-serif text-[clamp(3rem,6.4vw,6.6rem)] leading-[0.92] font-medium tracking-[-0.01em] text-ink [perspective:800px]" data-reveal />
        <p class="hero-lead mt-6 max-w-[30rem] text-[1.05rem] leading-relaxed text-ink/65" data-reveal>{{ t('menu.lead', { n: total }) }}</p>

        <div class="mt-8 flex flex-wrap items-center gap-2.5" role="group" :aria-label="t('menu.filters')">
          <button
            v-for="tg in TAGS"
            :key="tg"
            type="button"
            class="chip-tag"
            :class="[`chip-${tg}`, { 'is-on': tags.includes(tg) }]"
            :aria-pressed="tags.includes(tg)"
            data-cursor="link"
            data-reveal
            @click="toggleTag(tg, $event)"
          >
            <span class="chip-ico"><UIcon :name="TAG_ICON[tg]" class="size-3.5" /></span>
            {{ t(`menu.${tg}`) }}
            <span class="chip-check" aria-hidden="true"><UIcon name="i-lucide-check" class="size-3" /></span>
          </button>
        </div>
      </div>

      <!-- Oltin orbita bo'ylab aylanuvchi uchta likopcha -->
      <div class="orbit relative mt-6 hidden aspect-square w-full max-w-[31rem] justify-self-end md:block" aria-hidden="true">
        <div class="orbit-tilt absolute inset-0 [transform-style:preserve-3d]">
          <svg class="absolute inset-0 h-full w-full" viewBox="0 0 400 400">
            <circle class="orbit-ring" cx="200" cy="200" r="150" pathLength="1" />
            <circle class="orbit-ring orbit-ring-2" cx="200" cy="200" r="190" pathLength="1" />
          </svg>
          <div class="orbit-spin absolute inset-0">
            <div v-for="(s, i) in ['osh', 'lagmon', 'ratatouille']" :key="s" class="orbit-slot" :style="{ '--a': `${i * 120 - 90}deg` }">
              <div class="orbit-plate" data-reveal>
                <img :src="`/images/dishes/${s}.webp`" alt="" draggable="false" />
              </div>
            </div>
          </div>
          <span class="orbit-core">
            <span class="font-serif text-6xl text-wine italic tabular-nums">{{ total }}</span>
            <span class="mt-1 text-[0.65rem] tracking-[0.28em] text-ink/55 uppercase">{{ t('menu.count', { n: '' }).trim() }}</span>
          </span>
        </div>
      </div>
    </section>

    <!-- ── Yopishqoq shisha panel ───────────────────────────── -->
    <div class="sticky top-[5.25rem] z-30 px-3 sm:top-[6rem] sm:px-6">
      <div class="mbar mx-auto flex max-w-[1320px] items-center gap-2 rounded-full p-1.5" data-reveal>
        <div ref="rail" class="rail relative flex flex-1 items-center gap-1 overflow-x-auto" role="tablist">
          <span ref="railPill" class="rail-pill" aria-hidden="true" />
          <button
            v-for="(c, i) in categories"
            :key="c.slug"
            type="button"
            role="tab"
            class="rail-btn"
            :class="{ 'is-active': activeCat === c.slug, 'is-empty': filtering && !countIn(c) }"
            :aria-selected="activeCat === c.slug"
            :data-cat="c.slug"
            data-cursor="link"
            data-b
            @click="goCat(c.slug)"
          >
            <span class="rail-num tabular-nums">{{ String(i + 1).padStart(2, '0') }}</span>
            {{ pickText(c.name, lang) }}
            <span class="rail-count tabular-nums">{{ countIn(c) }}</span>
          </button>
        </div>

        <div class="search" :class="{ 'is-open': searchOpen || query }" data-b>
          <button type="button" class="search-btn" :aria-label="t('menu.search')" :aria-expanded="searchOpen" data-cursor="link" @click="toggleSearch">
            <UIcon :name="searchOpen || query ? 'i-lucide-x' : 'i-lucide-search'" class="size-4" />
          </button>
          <input ref="searchEl" v-model="query" type="search" class="search-input" :placeholder="t('menu.search')" :aria-label="t('menu.search')" @keydown.esc="toggleSearch" />
        </div>

        <div class="viewsw hidden sm:flex" role="group" data-b>
          <span ref="viewThumb" class="viewsw-thumb" aria-hidden="true" />
          <button type="button" data-view="cards" :aria-pressed="view === 'cards'" :aria-label="t('menu.cards')" data-cursor="link" @click="setView('cards')">
            <UIcon name="i-lucide-layout-grid" class="size-4" />
          </button>
          <button type="button" data-view="list" :aria-pressed="view === 'list'" :aria-label="t('menu.list')" data-cursor="link" @click="setView('list')">
            <UIcon name="i-lucide-rows-3" class="size-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- ── Bo'limlar ─────────────────────────────────────────── -->
    <div class="mx-auto max-w-[1320px] px-6 pt-10 pb-28 md:px-10" :class="{ 'is-list': view === 'list' }">
      <section
        v-for="(c, i) in categories"
        v-show="countIn(c)"
        :id="`cat-${c.slug}`"
        :key="c.id"
        class="msec pt-14"
        :data-slug="c.slug"
      >
        <header class="msec-head flex items-end gap-6" :data-flip-id="`h-${c.id}`">
          <span class="overflow-hidden"><span class="msec-num block font-serif text-[clamp(3.6rem,7vw,6.5rem)] leading-[0.85] tabular-nums">{{ String(i + 1).padStart(2, '0') }}</span></span>
          <div class="min-w-0 flex-1 pb-2">
            <SplitText :text="pickText(c.name, lang)" tag="h2" chars class="msec-name block font-serif text-[clamp(2rem,3.4vw,3.2rem)] leading-none text-ink" />
            <span class="msec-rule mt-4 block h-px origin-left bg-ink/15" />
          </div>
          <span class="msec-count pb-2 text-xs tracking-[0.2em] text-ink/50 uppercase tabular-nums">{{ t('menu.count', { n: countIn(c) }) }}</span>
        </header>

        <div class="mgrid">
          <MenuCard
            v-for="it in c.items"
            v-show="visibleIds.has(it.id)"
            :key="it.id"
            :item="it"
            :lang="lang"
            :drink="c.slug === 'ichimliklar'"
            @open="openItem"
          />
        </div>
      </section>

      <Transition name="empty">
        <div v-if="filtering && !visibleIds.size" class="mx-auto flex max-w-md flex-col items-center py-24 text-center">
          <svg class="empty-svg" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="50" />
            <circle cx="60" cy="60" r="32" />
            <path d="M84 84 L104 104" />
          </svg>
          <p class="mt-6 font-serif text-4xl text-ink">{{ t('menu.noResults') }}</p>
          <p class="mt-2 text-sm text-ink/60">{{ t('menu.noResultsHint') }}</p>
          <div class="mt-7"><RButton :label="t('menu.reset')" variant="outline-ink" size="md" :arrow="false" icon="i-lucide-rotate-ccw" @click="resetFilters" /></div>
        </div>
      </Transition>
    </div>

    <MenuSheet
      :item="selected"
      :from="fromEl"
      :lang="lang"
      :category="selectedCat ? pickText(selectedCat.name, lang) : ''"
      :similar="similar"
      :drink="selectedCat?.slug === 'ichimliklar'"
      @swap="(it) => (selected = it)"
      @close="selected = null"
    />
  </main>
</template>

<style scoped>
.menu-page {
  background:
    radial-gradient(ellipse 70% 50% at 85% 8%, rgb(200 155 90 / 0.16), transparent 70%),
    radial-gradient(ellipse 60% 40% at 0% 40%, rgb(255 255 255 / 0.55), transparent 70%),
    var(--color-cream);
}

/* Teg filtrlari */
.chip-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 2.6rem;
  padding: 0 1rem 0 0.4rem;
  border-radius: 9999px;
  font-size: 0.82rem;
  font-weight: 600;
  background: rgb(255 255 255 / 0.55);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.8), 0 8px 20px -14px rgb(42 26 23 / 0.5);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: background-color 0.5s var(--ease-out-expo), color 0.5s var(--ease-out-expo), padding 0.5s var(--ease-out-expo);
}
.chip-ico { display: grid; place-items: center; width: 1.85rem; height: 1.85rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); transition: background-color 0.5s, color 0.5s; }
.chip-check { display: grid; place-items: center; width: 0; overflow: hidden; opacity: 0; transition: width 0.45s var(--ease-out-expo), opacity 0.3s; }
.chip-tag.is-on { padding-right: 0.75rem; color: var(--color-cream); background: var(--color-ink); box-shadow: 0 12px 24px -12px rgb(42 26 23 / 0.7); }
.chip-tag.is-on .chip-ico { background: rgb(255 255 255 / 0.14); }
.chip-tag.is-on .chip-check { width: 1rem; opacity: 1; }
.chip-spicy .chip-ico { color: #a23a22; }
.chip-vegetarian .chip-ico { color: #3f6b38; }
.chip-new .chip-ico { color: #8a6326; }
.chip-popular .chip-ico { color: var(--color-wine); }
.chip-tag.is-on .chip-ico { color: var(--color-cream); }

/* Orbita */
.orbit { perspective: 1200px; }
.orbit-ring { fill: none; stroke: rgb(200 155 90 / 0.55); stroke-width: 0.8; stroke-dasharray: 1; }
.orbit-ring-2 { stroke: rgb(106 26 28 / 0.12); stroke-dasharray: 0.004 0.012; }
.orbit-slot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 36%;
  transform: translate(-50%, -50%) rotate(var(--a)) translateY(-68%) rotate(calc(var(--a) * -1));
}
.orbit-plate img { width: 100%; filter: drop-shadow(0 26px 24px rgb(42 26 23 / 0.32)); user-select: none; }
.orbit-core {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  translate: -50% -50%;
}

/* Panel */
.mbar {
  background: rgb(255 255 255 / 0.5);
  -webkit-backdrop-filter: blur(22px) saturate(170%);
  backdrop-filter: blur(22px) saturate(170%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.95),
    inset 0 0 0 1px rgb(255 255 255 / 0.7),
    0 18px 44px -22px rgb(42 26 23 / 0.45);
}
.rail { scrollbar-width: none; scroll-snap-type: x proximity; }
.rail::-webkit-scrollbar { display: none; }
.rail-pill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  border-radius: 9999px;
  background: var(--color-ink);
  box-shadow: 0 10px 22px -10px rgb(42 26 23 / 0.6);
}
.rail-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
  height: 2.75rem;
  padding: 0 1rem;
  border-radius: 9999px;
  font-size: 0.86rem;
  font-weight: 500;
  white-space: nowrap;
  color: rgb(42 26 23 / 0.72);
  scroll-snap-align: center;
  transition: color 0.5s var(--ease-out-expo), opacity 0.4s;
}
.rail-btn:hover { color: var(--color-ink); }
.rail-btn.is-active { color: var(--color-cream); }
.rail-btn.is-empty { opacity: 0.35; }
.rail-num { font-size: 0.66rem; opacity: 0.5; }
.rail-count { display: grid; place-items: center; min-width: 1.35rem; height: 1.35rem; padding: 0 0.3rem; border-radius: 9999px; font-size: 0.66rem; background: rgb(42 26 23 / 0.07); }
.rail-btn.is-active .rail-count { background: rgb(255 255 255 / 0.16); }

.search {
  display: flex;
  align-items: center;
  height: 2.75rem;
  width: 2.75rem;
  border-radius: 9999px;
  background: rgb(42 26 23 / 0.06);
  overflow: hidden;
  transition: width 0.7s var(--ease-out-expo), background-color 0.4s;
}
.search.is-open { width: min(17rem, 40vw); background: rgb(255 255 255 / 0.85); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.1); }
.search-btn { display: grid; flex-shrink: 0; place-items: center; width: 2.75rem; height: 100%; }
.search-input { min-width: 0; flex: 1; height: 100%; padding-right: 1rem; background: transparent; font-size: 0.9rem; outline: none; opacity: 0; transition: opacity 0.4s 0.15s; }
.search.is-open .search-input { opacity: 1; }
.search-input::-webkit-search-cancel-button { display: none; }

.viewsw { position: relative; align-items: center; height: 2.75rem; padding: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.viewsw button { position: relative; z-index: 1; display: grid; place-items: center; width: 2.75rem; height: 100%; border-radius: 9999px; color: rgb(42 26 23 / 0.6); transition: color 0.4s; }
.viewsw button[aria-pressed='true'] { color: var(--color-cream); }
.viewsw-thumb { position: absolute; top: 0; left: 0; height: 100%; border-radius: 9999px; background: var(--color-wine); }

/* Bo'limlar */
.msec { scroll-margin-top: 10rem; }
.msec-num { color: transparent; -webkit-text-stroke: 1px rgb(106 26 28 / 0.5); }
.mgrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(18.5rem, 1fr));
  gap: 1.75rem 1.75rem;
  margin-top: 1.5rem;
}
.is-list .mgrid { grid-template-columns: 1fr; gap: 0.25rem; margin-top: 1.25rem; }

.empty-svg { width: 7rem; height: 7rem; fill: none; stroke: rgb(106 26 28 / 0.4); stroke-width: 1.2; stroke-linecap: round; }
.empty-enter-active { transition: opacity 0.6s 0.3s, transform 0.8s 0.3s var(--ease-out-expo); }
.empty-leave-active { transition: opacity 0.25s; }
.empty-enter-from { opacity: 0; transform: translateY(24px); }
.empty-leave-to { opacity: 0; }

:global(html.motion-ready .mcard) { opacity: 0; }
</style>
