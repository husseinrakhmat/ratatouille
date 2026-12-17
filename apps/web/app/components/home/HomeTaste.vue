<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

/**
 * Ta'm g'ildiragi. Sommelye "aroma g'ildiragi" va soat bezeli ruhida: ingichka shkala,
 * egri chiziq bo'ylab yozilgan ta'm nomlari, tepada qotib turgan oltin ko'rsatkich.
 * G'ildirakni sudrab (inersiya bilan), so'zni bosib yoki strelkalar bilan burasiz — tanlangan
 * ta'm ko'rsatkich ostiga "chiq" etib o'tiradi. O'rtadagi taom bir vaqtda almashadi:
 * eskisi g'ildirak yo'nalishida aylanib ketayotganda yangisi qarama-qarshi tomondan kiradi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const cart = useCart();
const flyToCart = useFlyToCart();
const uid = useId();
/** Admin panelda har bir ta'mga taom, nur rangi va qizg'inlik tanlanadi. */
const content = useContent();
const TASTES = computed(() => content.value.taste);

const N = 5; // ta'mlar soni sxemada qat'iy
const STEP = 360 / N;
const START = 3; // "To'yimli" — osh

const items = computed(() => menu.value.flatMap((c) => c.items));
/** live — ko'rsatkich ostidagi so'z (sudrash paytida ham), shown — ekrandagi taom. */
const live = ref(START);
const shown = ref(START);
const taste = computed(() => TASTES.value[shown.value]!);
const dish = computed(() => items.value.find((i) => i.slug === taste.value.slug));
const nameOf = (slug: string) => {
  const d = items.value.find((i) => i.slug === slug);
  return d ? pickText(d.name, lang.value) : '';
};
const name = computed(() => nameOf(taste.value.slug));
const imageOf = (slug: string) => items.value.find((i) => i.slug === slug)?.imageUrl ?? null;
const why = computed(() => t(`taste.why${taste.value.key[0]!.toUpperCase()}${taste.value.key.slice(1)}`));
const justAdded = ref(false);

const root = ref<HTMLElement>();
const wheel = ref<HTMLElement>();
const bezel = ref<HTMLElement>();

// Shkala: 60 ta ingichka chiziq, ta'm joylarida uzunroq.
const TICKS = 60;
const MAJOR = TICKS / N;
// Yo'l pastdan boshlanadi (soat yo'nalishida), shunda hech bir so'z yo'lning boshi/oxirida kesilib qolmaydi:
// tepa — 50%, i-so'z — tepadan i·72° keyin.
const orbitPath = (r: number) => `M100,100 m0,${r} a${r},${r} 0 1,1 0,-${2 * r} a${r},${r} 0 1,1 0,${2 * r}`;
const wordOffset = (i: number) => `${(50 + (i / N) * 100) % 100}%`;

let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
const state = { r: -START * STEP };
let setBezel: ((v: number) => void) | undefined;
let busySpin = false;

const mod = (n: number) => ((n % N) + N) % N;
const indexAt = (r: number) => mod(Math.round(-r / STEP));

function paint() {
  setBezel?.(state.r);
  const n = indexAt(state.r);
  if (n !== live.value) {
    live.value = n;
    tick();
  }
}

function tick() {
  if (!motion || motion.reduced) return;
  navigator.vibrate?.(4);
  motion.gsap.fromTo(root.value!.querySelector('.tt-marker'), { scaleY: 1.6 }, { scaleY: 1, duration: 0.5, ease: 'expo.out', overwrite: 'auto' });
}

function settle(target: number, duration: number, ease = 'expo.out') {
  if (!motion) return;
  motion.gsap.to(state, {
    r: target,
    duration,
    ease,
    overwrite: true,
    onUpdate: paint,
    onComplete: () => {
      busySpin = false;
      commit();
    },
  });
}

/** Eng qisqa yo'l bilan i-ta'mga buradi. */
function choose(i: number) {
  if (busySpin) return;
  let d = mod(i - indexAt(state.r));
  if (d > N / 2) d -= N;
  if (!d) return;
  const target = Math.round(state.r / STEP) * STEP - d * STEP;
  commit(i);
  settle(target, 0.95);
}

// ── sudrash (inersiya bilan) ────────────────────────────────────────
let dragging = false;
let lastA = 0;
let lastT = 0;
let vel = 0;
let moved = 0;
let downWord: number | null = null;
const angleOf = (e: PointerEvent) => {
  const b = wheel.value!.getBoundingClientRect();
  return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI;
};
function down(e: PointerEvent) {
  if (busySpin || e.button > 0) return;
  const w = (e.target as Element).closest<SVGElement>('[data-word]');
  downWord = w ? Number(w.dataset.word) : null;
  dragging = true;
  moved = 0;
  vel = 0;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  lastA = angleOf(e);
  lastT = performance.now();
  motion?.gsap.killTweensOf(state);
  root.value?.classList.add('is-grab');
}
function move(e: PointerEvent) {
  if (!dragging) return;
  const a = angleOf(e);
  let d = a - lastA;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const now = performance.now();
  const dt = Math.max(8, now - lastT);
  vel = vel * 0.6 + (d / dt) * 0.4; // daraja / ms, silliqlangan
  lastA = a;
  lastT = now;
  moved += Math.abs(d);
  state.r += d;
  paint();
}
function up() {
  if (!dragging) return;
  dragging = false;
  root.value?.classList.remove('is-grab');
  // deyarli qimirlamagan bo'lsa — bu bosish: so'z ustida edi, o'shani tanlaymiz
  if (moved < 3 && downWord !== null) {
    snapBack();
    return choose(downWord);
  }
  if (performance.now() - lastT > 90) vel = 0; // to'xtab qo'yib yuborilgan
  const projected = state.r + vel * 260;
  const target = Math.round(projected / STEP) * STEP;
  settle(target, Math.min(1.6, 0.7 + Math.abs(target - state.r) / 260));
}
function snapBack() {
  state.r = Math.round(state.r / STEP) * STEP;
  paint();
}
function key(e: KeyboardEvent) {
  const map: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (e.key === 'Home') choose(0);
  else if (e.key === 'End') choose(N - 1);
  else if (map[e.key]) choose(mod(live.value + map[e.key]!));
  else return;
  e.preventDefault();
}

// ── "Meni hayron qoldir": g'ildirak ikki aylanib, sekinlashib to'xtaydi ──
function surprise() {
  if (!motion || busySpin) return;
  const cur = indexAt(state.r);
  let target = cur;
  while (target === cur) target = Math.floor(Math.random() * N);
  const d = mod(target - cur);
  busySpin = true;
  const base = Math.round(state.r / STEP) * STEP;
  settle(base - (d + N * 2) * STEP, motion.reduced ? 0.01 : 2.8, 'power4.out');
}

// ── taom almashishi (eskisi va yangisi bir vaqtda) ───────────────────
function commit(i = indexAt(state.r)) {
  if (i === shown.value) return;
  const prev = shown.value;
  let d = mod(i - prev);
  if (d > N / 2) d -= N;
  swap(prev, i, d >= 0 ? 1 : -1);
}

function swap(prev: number, next: number, dir: number) {
  const el = root.value!;
  if (!motion || motion.reduced) {
    shown.value = next;
    el.style.setProperty('--glow', TASTES.value[next]!.glow);
    motion?.gsap.set(el.querySelectorAll('.tt-plate'), { autoAlpha: 0 });
    motion?.gsap.set(el.querySelector(`.tt-plate[data-i="${next}"]`), { autoAlpha: 1 });
    return;
  }
  const { gsap } = motion;
  const outP = el.querySelector(`.tt-plate[data-i="${prev}"]`);
  const inP = el.querySelector(`.tt-plate[data-i="${next}"]`);
  // tez bosib o'tilsa, yarim yo'lda qolgan boshqa likopchalar ham yashirinadi
  el.querySelectorAll<HTMLElement>('.tt-plate').forEach((p) => {
    if (p !== outP && p !== inP) gsap.to(p, { autoAlpha: 0, duration: 0.3, overwrite: true });
  });
  gsap.to(el, { '--glow': TASTES.value[next]!.glow, duration: 1.4, ease: 'power2.inOut' });
  gsap.timeline()
    .set(outP, { zIndex: 1 }, 0)
    .to(outP, { rotate: -48 * dir, xPercent: -14 * dir, scale: 0.86, duration: 1, ease: 'power3.inOut', overwrite: true }, 0)
    .to(outP, { autoAlpha: 0, filter: 'blur(8px)', duration: 0.6, ease: 'power1.in' }, 0.25)
    .set(outP, { filter: 'none', zIndex: 0 })
    .set(inP, { zIndex: 2 }, 0)
    .fromTo(inP, { rotate: 48 * dir, xPercent: 14 * dir, scale: 0.86, autoAlpha: 0, filter: 'blur(8px)' }, { autoAlpha: 1, filter: 'blur(0px)', duration: 0.6, ease: 'power1.out', overwrite: true }, 0.05)
    .to(inP, { rotate: 0, xPercent: 0, scale: 1, duration: 1.1, ease: 'power3.inOut', clearProps: 'filter' }, 0.05)
    .fromTo(el.querySelector('.tt-plate-shadow'), { opacity: 0.4 }, { opacity: 1, duration: 1, ease: 'power3.out' }, 0.2)
    // karta matni: so'zlar niqob ostidan, qolgani xiralikdan
    .to(el.querySelectorAll('.tt-nw'), { yPercent: -110, duration: 0.3, stagger: 0.02, ease: 'power2.in' }, 0)
    .to(el.querySelectorAll('.tt-fade'), { autoAlpha: 0, y: -6, filter: 'blur(6px)', duration: 0.28, stagger: 0.02, ease: 'power2.in' }, 0)
    .add(() => {
      shown.value = next;
      nextTick(revealText);
    }, 0.32);
}

function revealText() {
  if (!motion) return;
  const { gsap } = motion;
  const el = root.value!;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(el.querySelectorAll('.tt-nw'), { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.05 }, 0)
    .fromTo(el.querySelectorAll('.tt-fade'), { autoAlpha: 0, y: 12, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.8, stagger: 0.06, clearProps: 'filter' }, 0.08)
    .fromTo(el.querySelectorAll('.tt-heat-bar i'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.08 }, 0.2);
}

function add(e: MouseEvent) {
  const d = dish.value;
  if (!d || !d.isAvailable || justAdded.value) return;
  cart.add({ id: d.id, slug: d.slug, price: d.price });
  justAdded.value = true;
  setTimeout(() => (justAdded.value = false), 1600);
  flyToCart(root.value?.querySelector(`.tt-plate[data-i="${shown.value}"] img`) ?? (e.currentTarget as Element), d.slug);
}

// ── 3D: g'ildirak sichqonchaga qarab ozgina egiladi, taom soyasi teskari siljiydi ──
let tilt: ((nx: number, ny: number) => void) | undefined;
function hover(e: PointerEvent) {
  if (!tilt || e.pointerType === 'touch') return;
  const b = root.value!.getBoundingClientRect();
  tilt((e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5);
}

const heatBars = [1, 2, 3];

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  const el = root.value!;
  setBezel = gsap.quickSetter(bezel.value!, 'rotation', 'deg') as (v: number) => void;
  setBezel(state.r);
  el.style.setProperty('--glow', TASTES.value[START]!.glow);
  gsap.set(el.querySelectorAll('.tt-plate'), { autoAlpha: 0 });
  gsap.set(el.querySelector(`.tt-plate[data-i="${START}"]`), { autoAlpha: 1, zIndex: 2 });

  if (!reduced && matchMedia('(pointer: fine)').matches) {
    const o = { duration: 1.4, ease: 'expo.out' };
    const wrap = el.querySelector('.tt-plate-wrap')!;
    const shadow = el.querySelector('.tt-plate-shadow')!;
    const rx = gsap.quickTo(wheel.value!, 'rotationX', o);
    const ry = gsap.quickTo(wheel.value!, 'rotationY', o);
    const px = gsap.quickTo(wrap, 'x', o);
    const py = gsap.quickTo(wrap, 'y', o);
    const sx = gsap.quickTo(shadow, 'x', o);
    const sy = gsap.quickTo(shadow, 'y', o);
    tilt = (nx, ny) => {
      rx(-ny * 9);
      ry(nx * 11);
      px(nx * 10);
      py(ny * 8);
      sx(-nx * 18);
      sy(14 - ny * 12);
    };
  }

  if (reduced) return;
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.tt-nw', { yPercent: 110 });
      gsap.set('.tt-fade, .tt-card', { autoAlpha: 0 });
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 66%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo('.tt-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.tt-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.05)
        .fromTo('.tt-lead', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.3)
        // halqalar chiziladi, shkala soat mili kabi aylanib to'ladi
        .fromTo('.tt-hair', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2, ease: 'power3.inOut', stagger: 0.15 }, 0.1)
        .fromTo('.tt-tick', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.012, ease: 'power1.out' }, 0.35)
        .fromTo(state, { r: state.r + 140 }, { r: state.r, duration: 2.4, ease: 'expo.out', onUpdate: () => setBezel?.(state.r) }, 0.3)
        .fromTo('.tt-word', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.2, stagger: 0.08 }, 0.7)
        .fromTo('.tt-inner-text', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.6 }, 1)
        .fromTo('.tt-marker-wrap', { y: -24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1 }, 1.2)
        .fromTo('.tt-window', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, ease: 'power2.out' }, 1.3)
        .fromTo('.tt-plate-wrap', { y: 50, scale: 0.85, autoAlpha: 0, filter: 'blur(16px)' }, { y: 0, scale: 1, autoAlpha: 1, filter: 'blur(0px)', duration: 1.6, clearProps: 'filter,transform' }, 0.6)
        .fromTo('.tt-plate-shadow', { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.4 }, 0.9)
        // karta: orqasidan arvoh nusxa ergashadi va unga qo'shilib ketadi
        .fromTo('.tt-ghost', { yPercent: 30, autoAlpha: 0.25 }, { yPercent: 0, autoAlpha: 0, duration: 1.4 }, 0.85)
        .fromTo('.tt-card', { yPercent: 16, autoAlpha: 0, rotateX: 12, filter: 'blur(10px)' }, { yPercent: 0, autoAlpha: 1, rotateX: 0, filter: 'blur(0px)', duration: 1.3, clearProps: 'filter' }, 0.8)
        .add(revealText, 1.1)
        .fromTo('.tt-cta', { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.08 }, 1.2);
    }, el);
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section ref="root" data-tone="light" class="tt grain relative overflow-hidden py-28 text-cream md:py-36" @pointermove="hover">
    <div class="tt-glow" aria-hidden="true" />

    <div class="relative z-[1] grid items-center gap-y-16 px-6 sm:px-[7vw] lg:grid-cols-[0.85fr_1.25fr_0.9fr] lg:gap-x-10">
      <!-- matn -->
      <div>
        <p class="tt-eyebrow eyebrow text-gold">{{ t('taste.eyebrow') }}</p>
        <SplitText :text="t('taste.title')" tag="h2" class="tt-title display mt-5 text-[clamp(2.6rem,4.4vw,4.4rem)] leading-[0.95]" />
        <p class="tt-lead mt-6 max-w-[22rem] text-[0.95rem] leading-relaxed text-cream/60">{{ t('taste.lead') }}</p>
        <div class="mt-9 flex flex-wrap items-center gap-4">
          <RButton class="tt-cta" :label="t('taste.surprise')" variant="outline-cream" icon="i-lucide-dices" :arrow="false" @click="surprise" />
        </div>
        <p class="tt-cta mt-5 flex items-center gap-2 text-xs text-cream/40"><UIcon name="i-lucide-move-horizontal" class="size-3.5 shrink-0" />{{ t('taste.hint') }}</p>
      </div>

      <!-- g'ildirak -->
      <div class="tt-stage">
        <div
          ref="wheel"
          class="tt-wheel"
          role="slider"
          tabindex="0"
          :aria-label="t('taste.dial')"
          :aria-valuemin="0"
          :aria-valuemax="N - 1"
          :aria-valuenow="live"
          :aria-valuetext="t(`taste.${TASTES[live]!.key}`)"
          @pointerdown="down"
          @pointermove="move"
          @pointerup="up"
          @pointercancel="up"
          @keydown="key"
        >
          <!-- qotib turgan qatlam: halqalar va tepadagi oltin "oyna" -->
          <svg viewBox="0 0 200 200" class="tt-fixed" aria-hidden="true">
            <circle class="tt-hair" cx="100" cy="100" r="98" pathLength="1" />
            <circle class="tt-hair tt-hair--in" cx="100" cy="100" r="61" pathLength="1" />
            <circle class="tt-window" cx="100" cy="100" r="88.5" pathLength="1" transform="rotate(-106 100 100)" />
          </svg>
          <div class="tt-marker-wrap" aria-hidden="true">
            <span class="tt-marker" />
          </div>

          <!-- aylanadigan bezel: shkala va ta'm nomlari -->
          <div ref="bezel" class="tt-bezel">
            <svg viewBox="0 0 200 200" class="tt-bezel-svg">
              <defs>
                <path :id="`${uid}-orbit`" :d="orbitPath(76)" />
                <path :id="`${uid}-inner`" :d="orbitPath(65)" />
              </defs>
              <line
                v-for="n in TICKS"
                :key="n"
                class="tt-tick"
                :class="{ 'is-major': (n - 1) % MAJOR === 0 }"
                x1="100"
                :y1="(n - 1) % MAJOR === 0 ? 4 : 6.5"
                x2="100"
                y2="9.5"
                :transform="`rotate(${(360 / TICKS) * (n - 1)} 100 100)`"
              />
              <text v-for="(ts, i) in TASTES" :key="ts.key" class="tt-word" :class="{ 'is-on': live === i }" :data-word="i" data-cursor="link">
                <textPath :href="`#${uid}-orbit`" :startOffset="wordOffset(i)" text-anchor="middle">{{ t(`taste.${ts.key}`) }}</textPath>
              </text>
              <text class="tt-inner-text" aria-hidden="true">
                <textPath :href="`#${uid}-inner`" startOffset="0%" textLength="398" lengthAdjust="spacing">RATATOUILLE · {{ t('taste.eyebrow').toUpperCase() }} · RATATOUILLE · {{ t('taste.eyebrow').toUpperCase() }} ·</textPath>
              </text>
            </svg>
          </div>

          <!-- o'rtadagi taom -->
          <span class="tt-plate-shadow" aria-hidden="true" />
          <div class="tt-plate-wrap">
            <div class="tt-plate-spin">
              <div v-for="(ts, i) in TASTES" :key="ts.key" class="tt-plate" :data-i="i">
                <img :src="dishImage(ts.slug, false, imageOf(ts.slug))" :class="{ 'is-photo': !isCutout(ts.slug) }" :alt="nameOf(ts.slug)" width="900" height="900" draggable="false" :loading="i === START ? 'eager' : 'lazy'" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- tushuntirish kartasi -->
      <div class="relative mx-auto w-full max-w-[26rem] [perspective:1200px]" aria-live="polite">
        <span class="tt-ghost" aria-hidden="true" />
        <article class="tt-card">
          <div class="tt-fade flex items-center justify-between text-[0.68rem] font-semibold tracking-[0.18em] uppercase">
            <span class="text-gold">{{ t(`taste.${taste.key}`) }}</span>
            <span class="text-cream/40 tabular-nums">{{ String(shown + 1).padStart(2, '0') }} / {{ String(N).padStart(2, '0') }}</span>
          </div>
          <h3 class="mt-5 font-serif text-[clamp(2rem,2.8vw,2.7rem)] leading-[1.02] font-semibold">
            <span v-for="(w, i) in name.split(' ')" :key="`${shown}-${i}`" class="tt-nw-mask"><span class="tt-nw">{{ w }}</span></span>
          </h3>
          <p class="tt-fade mt-4 text-[0.88rem] leading-relaxed text-cream/60">{{ why }}</p>

          <div class="tt-fade mt-6 flex items-end justify-between gap-4 border-t border-cream/10 pt-5">
            <div class="min-w-0 flex-1">
              <p class="text-[0.62rem] tracking-[0.16em] text-cream/40 uppercase">{{ t('taste.heat') }}</p>
              <div class="tt-heat-bar mt-3 max-w-[6rem]" :aria-label="`${t('taste.heat')}: ${Math.round(taste.heat)}/3`">
                <i v-for="n in heatBars" :key="n" :class="{ 'is-on': n <= Math.round(taste.heat) }" />
              </div>
            </div>
            <p v-if="dish" class="shrink-0 font-serif text-xl whitespace-nowrap italic tabular-nums">{{ formatPrice(dish.price, lang) }}</p>
          </div>

          <div class="tt-fade mt-6">
            <RButton class="w-full" :label="justAdded ? t('taste.added') : t('taste.add')" variant="cream" :icon="justAdded ? 'i-lucide-check' : 'i-lucide-shopping-bag'" :arrow="false" @click="add" />
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tt-plate img.is-photo {
  border-radius: 9999px;
  object-fit: cover;
  aspect-ratio: 1;
}

.tt {
  --glow: #e08a3c;
  background: #120e0d;
}
/* tanlangan ta'm rangidagi juda mayin nur — fon tirik, lekin ko'zga tashlanmaydi */
.tt-glow {
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(64rem, 130vw);
  aspect-ratio: 1;
  translate: -50% -50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--glow) 22%, transparent), transparent 72%);
  animation: tt-breathe 9s ease-in-out infinite;
  pointer-events: none;
}
@keyframes tt-breathe {
  50% { transform: scale(1.05); opacity: 0.8; }
}

.tt-stage {
  perspective: 1400px;
  display: grid;
  place-items: center;
}
.tt-wheel {
  --size: min(36rem, 72vw);
  @media (min-width: 1024px) {
    --size: min(36rem, 40vw);
  }
  position: relative;
  width: var(--size);
  aspect-ratio: 1;
  transform-style: preserve-3d;
  cursor: grab;
  touch-action: none;
  border-radius: 50%;
  outline: none;
  user-select: none;
}
.is-grab .tt-wheel { cursor: grabbing; }
.tt-wheel:focus-visible { box-shadow: 0 0 0 1px rgb(239 231 217 / 0.35); }

.tt-fixed,
.tt-bezel,
.tt-bezel-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.tt-bezel { will-change: transform; }

.tt-hair {
  fill: none;
  stroke: rgb(239 231 217 / 0.18);
  stroke-width: 0.3;
  stroke-dasharray: 1;
  transform: rotate(-90deg);
  transform-origin: 100px 100px;
}
.tt-hair--in { stroke: rgb(239 231 217 / 0.1); }
/* tepadagi oltin "oyna": tanlangan so'z ustidagi ingichka yoy */
.tt-window {
  fill: none;
  stroke: var(--color-gold);
  stroke-width: 0.45;
  stroke-linecap: round;
  stroke-dasharray: 0.088 0.912;
}

.tt-tick {
  stroke: rgb(239 231 217 / 0.2);
  stroke-width: 0.28;
}
.tt-tick.is-major {
  stroke: rgb(239 231 217 / 0.6);
  stroke-width: 0.4;
}

.tt-word {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: 9px;
  fill: rgb(239 231 217 / 0.3);
  cursor: pointer;
  transition: fill 0.6s var(--ease-out-expo);
}
.tt-word:hover { fill: rgb(239 231 217 / 0.6); }
.tt-word.is-on { fill: var(--color-cream); }

.tt-inner-text {
  font-size: 2.5px;
  font-weight: 600;
  fill: rgb(239 231 217 / 0.2);
}

.tt-marker-wrap {
  position: absolute;
  left: 50%;
  top: -3.5%;
  translate: -50% 0;
  display: grid;
  justify-items: center;
  pointer-events: none;
}
.tt-marker {
  display: block;
  width: 1px;
  height: calc(var(--size) * 0.06);
  background: linear-gradient(to bottom, transparent, var(--color-gold));
  transform-origin: 50% 100%;
}
.tt-marker-wrap::after {
  content: '';
  width: 5px;
  height: 5px;
  margin-top: 3px;
  border-radius: 50%;
  background: var(--color-gold);
  box-shadow: 0 0 12px 2px color-mix(in srgb, var(--color-gold) 55%, transparent);
}

/* taom: halqa ichida, mayin soya ustida, juda sekin aylanadi */
.tt-plate-shadow {
  position: absolute;
  left: 23%;
  top: 23%;
  width: 54%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(0 0 0 / 0.7), transparent 72%);
  transform: translate3d(0, 14px, 0);
  filter: blur(6px);
  pointer-events: none;
}
.tt-plate-wrap {
  position: absolute;
  inset: 21.5%;
  pointer-events: none;
}
.tt-plate-spin {
  position: relative;
  width: 100%;
  height: 100%;
  animation: tt-spin 140s linear infinite;
}
@keyframes tt-spin { to { transform: rotate(360deg); } }
.tt-plate {
  position: absolute;
  inset: 0;
}
.tt-plate img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
  filter: drop-shadow(0 18px 30px rgb(0 0 0 / 0.45));
}

/* karta: qorong'i shisha, ingichka chegara */
.tt-card,
.tt-ghost {
  border-radius: 1.75rem;
}
.tt-card {
  position: relative;
  padding: 1.75rem;
  background: linear-gradient(160deg, rgb(255 255 255 / 0.07), rgb(255 255 255 / 0.02));
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  backdrop-filter: blur(22px) saturate(150%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.12),
    inset 0 0 0 1px rgb(255 255 255 / 0.08),
    0 30px 60px -30px rgb(0 0 0 / 0.7);
  transform-origin: 50% 100%;
}
.tt-ghost {
  position: absolute;
  inset: 0;
  background: rgb(255 255 255 / 0.05);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
  opacity: 0;
  pointer-events: none;
}

.tt-nw-mask {
  display: inline-block;
  overflow: hidden;
  vertical-align: bottom;
  padding-bottom: 0.08em;
  margin-right: 0.25em;
}
.tt-nw { display: inline-block; }

.tt-heat-bar {
  display: flex;
  gap: 4px;
}
.tt-heat-bar i {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgb(239 231 217 / 0.12);
  transform-origin: 0 50%;
}
.tt-heat-bar i.is-on { background: var(--glow); }

@media (prefers-reduced-motion: reduce) {
  .tt-plate-spin,
  .tt-glow { animation: none; }
}
</style>
