<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';
import { dishImage } from '~/data/showcase';
import { TASTES, SWEEP, angleOf } from '~/data/taste';

/**
 * Ta'm murvati. Cho'yan plita ustida mis murvat: uni barmoq yoki sichqoncha bilan burasiz,
 * har bo'linmada "chiq" etib to'xtaydi. Murvat atrofidagi gaz olovi tanlangan taomning
 * qizg'inligiga qarab ko'tariladi, shkala yoyi rangga to'ladi.
 * Taom almashganda eskisi qorong'ilikka cho'kadi, yangisi bug' ichidan ko'tariladi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const cart = useCart();
const flyToCart = useFlyToCart();

const items = computed(() => menu.value.flatMap((c) => c.items));
const idx = ref(3);
const shown = ref(3);
const taste = computed(() => TASTES[shown.value]!);
const dish = computed(() => items.value.find((i) => i.slug === taste.value.slug));
const name = computed(() => (dish.value ? pickText(dish.value.name, lang.value) : ''));
const why = computed(() => t(`taste.why${taste.value.key[0]!.toUpperCase()}${taste.value.key.slice(1)}`));
const justAdded = ref(false);

const root = ref<HTMLElement>();
const knob = ref<HTMLElement>();
const dial = ref<HTMLElement>();
const FLAMES = 34;
const TICKS = 41;

let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
const rot = { a: angleOf(3) };
let setRot: ((v: number) => void) | undefined;
let spinning = false;
let swapping = false;

// ── shkala yoyi: -120° dan murvat burchagigacha rang bilan to'ladi ──────
const arcLen = ref(0);
function paint(a: number) {
  setRot?.(a);
  arcLen.value = Math.max(0, Math.min(1, (a + SWEEP / 2) / SWEEP)) * (SWEEP / 360);
}

function nearest(a: number) {
  const step = SWEEP / (TASTES.length - 1);
  return Math.max(0, Math.min(TASTES.length - 1, Math.round((a + SWEEP / 2) / step)));
}

function tick(i: number) {
  if (!motion || !root.value) return;
  navigator.vibrate?.(6);
  const label = root.value.querySelector(`[data-label="${i}"] > span`);
  motion.gsap.fromTo(label, { scale: 1.25 }, { scale: 1, duration: 0.6, ease: 'expo.out', overwrite: 'auto' });
  motion.gsap.fromTo(knob.value!, { scale: 0.97 }, { scale: 1, duration: 0.45, ease: 'expo.out', overwrite: 'auto' });
}

function snapTo(i: number, duration = 0.8) {
  if (!motion) return;
  motion.gsap.to(rot, { a: angleOf(i), duration, ease: 'expo.out', overwrite: true, onUpdate: () => paint(rot.a) });
}

function choose(i: number) {
  if (spinning) return;
  if (i !== idx.value) {
    idx.value = i;
    tick(i);
  }
  snapTo(i);
}

// ── sudrash ─────────────────────────────────────────────────────────
let dragging = false;
let startPointer = 0;
let startAngle = 0;
const pointerAngle = (e: PointerEvent) => {
  const r = dial.value!.getBoundingClientRect();
  return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
};
function down(e: PointerEvent) {
  if (spinning) return;
  dragging = true;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  startPointer = pointerAngle(e);
  startAngle = rot.a;
  motion?.gsap.killTweensOf(rot);
  root.value?.classList.add('is-grab');
}
function move(e: PointerEvent) {
  if (!dragging) return;
  let d = pointerAngle(e) - startPointer;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const limit = SWEEP / 2;
  let a = startAngle + d;
  // chegaradan o'tganda kauchukdek qarshilik qiladi
  if (a > limit) a = limit + (a - limit) * 0.2;
  if (a < -limit) a = -limit + (a + limit) * 0.2;
  rot.a = a;
  paint(a);
  const n = nearest(a);
  if (n !== idx.value) {
    idx.value = n;
    tick(n);
  }
}
function up() {
  if (!dragging) return;
  dragging = false;
  root.value?.classList.remove('is-grab');
  snapTo(idx.value);
}
function key(e: KeyboardEvent) {
  const map: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  if (e.key === 'Home') choose(0);
  else if (e.key === 'End') choose(TASTES.length - 1);
  else if (map[e.key]) choose(Math.max(0, Math.min(TASTES.length - 1, idx.value + map[e.key]!)));
  else return;
  e.preventDefault();
}

// ── "Meni hayron qoldir": murvat bir necha bo'linmadan sekinlashib o'tadi ──
function surprise() {
  if (!motion || spinning) return;
  const { gsap } = motion;
  spinning = true;
  let target = idx.value;
  while (target === idx.value) target = Math.floor(Math.random() * TASTES.length);
  const path: number[] = [];
  let cur = idx.value;
  for (let k = 0; k < 6; k++) {
    let n = cur;
    while (n === cur) n = Math.floor(Math.random() * TASTES.length);
    path.push(n);
    cur = n;
  }
  if (path[path.length - 1] !== target) path.push(target);
  const tl = gsap.timeline({
    onComplete: () => {
      spinning = false;
      swap();
    },
  });
  path.forEach((n, k) => {
    const d = 0.14 + k * k * 0.03;
    tl.to(rot, { a: angleOf(n), duration: d, ease: k === path.length - 1 ? 'expo.out' : 'power2.inOut', onUpdate: () => paint(rot.a) })
      .add(() => {
        idx.value = n;
        tick(n);
      });
  });
}

// ── taom almashishi ─────────────────────────────────────────────────
watch(idx, () => {
  if (!spinning) swap();
});

async function swap() {
  if (!motion || swapping || idx.value === shown.value) return;
  swapping = true;
  const { gsap } = motion;
  const el = root.value!;
  const next = TASTES[idx.value]!;
  gsap.to(el, { '--glow': next.glow, '--heat': next.heat, duration: 1.2, ease: 'power2.out' });
  await new Promise<void>((done) => {
    gsap.timeline({ onComplete: done, defaults: { ease: 'power2.in' } })
      .to(el.querySelector('.tt-plate'), { y: 50, scale: 0.9, autoAlpha: 0, filter: 'blur(14px) brightness(0.4)', duration: 0.4 }, 0)
      .to(el.querySelectorAll('.tt-nw'), { yPercent: -110, duration: 0.3, stagger: 0.02 }, 0)
      .to(el.querySelectorAll('.tt-fade'), { autoAlpha: 0, y: -8, filter: 'blur(6px)', duration: 0.3 }, 0);
  });
  shown.value = idx.value;
  await nextTick();
  reveal();
  swapping = false;
  if (idx.value !== shown.value) swap();
}

function reveal(delay = 0) {
  if (!motion) return;
  const { gsap } = motion;
  const el = root.value!;
  gsap.timeline({ delay, defaults: { ease: 'expo.out' } })
    .fromTo(el.querySelector('.tt-plate'), { y: 80, scale: 0.88, autoAlpha: 0, filter: 'blur(18px) brightness(0.4)' }, { y: 0, scale: 1, autoAlpha: 1, filter: 'blur(0px) brightness(1)', duration: 1.3, clearProps: 'filter' }, 0)
    .fromTo(el.querySelectorAll('.tt-steam path'), { strokeDashoffset: 1, y: 20, autoAlpha: 0.6 }, { strokeDashoffset: 0, y: -40, autoAlpha: 0, duration: 2.2, stagger: 0.18, ease: 'power1.out' }, 0.2)
    .fromTo(el.querySelectorAll('.tt-nw'), { yPercent: 110 }, { yPercent: 0, duration: 1, stagger: 0.05 }, 0.2)
    .fromTo(el.querySelectorAll('.tt-fade'), { autoAlpha: 0, y: 14, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.07, clearProps: 'filter' }, 0.35);
}

function add(e: MouseEvent) {
  const d = dish.value;
  if (!d || !d.isAvailable || justAdded.value) return;
  cart.add({ id: d.id, slug: d.slug, price: d.price });
  justAdded.value = true;
  setTimeout(() => (justAdded.value = false), 1600);
  flyToCart(root.value?.querySelector('.tt-plate img') ?? (e.currentTarget as Element), d.slug);
}

// ── 3D: plita sichqonchaga qarab ozgina egiladi, soya teskari siljiydi ──
let tiltX: ((v: number) => void) | undefined;
let tiltY: ((v: number) => void) | undefined;
function hover(e: PointerEvent) {
  if (!tiltX || e.pointerType === 'touch') return;
  const r = root.value!.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  tiltX(-ny * 10);
  tiltY?.(nx * 12);
  root.value!.style.setProperty('--sx', `${-nx * 26}px`);
  root.value!.style.setProperty('--sy', `${18 - ny * 16}px`);
}

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  setRot = gsap.quickSetter(knob.value!, 'rotation', 'deg') as (v: number) => void;
  paint(rot.a);
  const el = root.value!;
  el.style.setProperty('--glow', TASTES[idx.value]!.glow);
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    tiltX = gsap.quickTo(dial.value!, 'rotationX', { duration: 1.2, ease: 'expo.out' });
    tiltY = gsap.quickTo(dial.value!, 'rotationY', { duration: 1.2, ease: 'expo.out' });
  }
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.tt-plate, .tt-fade', { autoAlpha: 0 });
      gsap.set('.tt-nw', { yPercent: 110 });
      gsap.set(el, { '--heat': 0 });
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 68%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo('.tt-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.tt-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.05)
        .fromTo('.tt-lead', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.3)
        .fromTo('.tt-ring', { scale: 0.6, rotate: -50, autoAlpha: 0, filter: 'blur(12px)' }, { scale: 1, rotate: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1.6, clearProps: 'filter' }, 0.15)
        .fromTo('.tt-label', { '--rp': 0, autoAlpha: 0 }, { '--rp': 1, autoAlpha: 1, duration: 1.3, stagger: 0.07 }, 0.45)
        .fromTo(knob.value!, { y: -70, scale: 1.25, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 1.1 }, 0.55)
        .fromTo('.tt-knob-shadow', { scale: 1.5, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.1 }, 0.55)
        // gaz yonadi: olov noldan "guv" etib ko'tariladi
        .to(el, { '--heat': TASTES[idx.value]!.heat, duration: 1.4, ease: 'power3.out' }, 1.15)
        .fromTo('.tt-flames', { scale: 0.7, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 1.15)
        .fromTo('.tt-arc', { '--arc': 0 }, { '--arc': 1, duration: 1.4, ease: 'expo.inOut' }, 1.1)
        .add(() => reveal(), 0.9)
        .fromTo('.tt-cta', { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.08 }, 1.3);
    }, el);
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section ref="root" data-tone="light" class="tt grain relative overflow-hidden py-28 text-cream md:py-36" @pointermove="hover">
    <div class="tt-glow" aria-hidden="true" />

    <div class="relative z-[1] grid items-center gap-y-16 px-6 sm:px-[7vw] lg:grid-cols-[0.9fr_1.15fr_0.95fr] lg:gap-x-10">
      <!-- matn -->
      <div class="lg:self-start lg:pt-10">
        <p class="tt-eyebrow eyebrow text-gold">{{ t('taste.eyebrow') }}</p>
        <SplitText :text="t('taste.title')" tag="h2" class="tt-title display mt-5 text-[clamp(2.6rem,4.6vw,4.6rem)] leading-[0.95]" />
        <p class="tt-lead mt-6 max-w-[22rem] text-[0.95rem] leading-relaxed text-cream/65">{{ t('taste.lead') }}</p>
        <div class="mt-9 flex flex-wrap items-center gap-4">
          <RButton class="tt-cta" :label="t('taste.surprise')" variant="outline-cream" icon="i-lucide-dices" :arrow="false" @click="surprise" />
        </div>
        <p class="tt-cta mt-5 text-xs text-cream/40">{{ t('taste.hint') }}</p>
      </div>

      <!-- murvat -->
      <div class="tt-stage">
        <div ref="dial" class="tt-dial">
          <div class="tt-ring">
            <svg viewBox="0 0 200 200" class="tt-scale" aria-hidden="true">
              <circle class="tt-track" cx="100" cy="100" r="92" pathLength="1" transform="rotate(150 100 100)" />
              <circle class="tt-arc" cx="100" cy="100" r="92" pathLength="1" transform="rotate(150 100 100)" :style="{ '--len': arcLen }" />
              <line v-for="n in TICKS" :key="n" x1="100" y1="2" x2="100" :y2="(n - 1) % 10 === 0 ? 11 : 7" class="tt-tick" :class="{ 'is-lit': (n - 1) / (TICKS - 1) <= arcLen / (SWEEP / 360) + 0.001 }" :transform="`rotate(${-SWEEP / 2 + (SWEEP / (TICKS - 1)) * (n - 1)} 100 100)`" />
            </svg>
            <button
              v-for="(ts, i) in TASTES"
              :key="ts.key"
              type="button"
              class="tt-label"
              :class="{ 'is-on': idx === i }"
              :data-label="i"
              :style="{ '--a': `${angleOf(i)}deg` }"
              tabindex="-1"
              data-cursor="link"
              @click="choose(i)"
            >
              <span>{{ t(`taste.${ts.key}`) }}</span>
            </button>
          </div>

          <div class="tt-flames" aria-hidden="true">
            <span v-for="n in FLAMES" :key="n" class="tt-flame" :style="{ '--t': `${(360 / FLAMES) * n}deg`, '--d': `${(n * 37) % 100 / 100}` }" />
          </div>

          <span class="tt-knob-shadow" aria-hidden="true" />
          <div
            ref="knob"
            class="tt-knob"
            role="slider"
            tabindex="0"
            :aria-label="t('taste.dial')"
            :aria-valuemin="0"
            :aria-valuemax="TASTES.length - 1"
            :aria-valuenow="idx"
            :aria-valuetext="t(`taste.${TASTES[idx]!.key}`)"
            data-cursor="link"
            @pointerdown="down"
            @pointermove="move"
            @pointerup="up"
            @pointercancel="up"
            @keydown="key"
          >
            <span class="tt-knob-grip" />
            <span class="tt-knob-cap" />
            <span class="tt-knob-mark" />
          </div>
        </div>
      </div>

      <!-- taom -->
      <div class="tt-result text-center lg:text-left" aria-live="polite">
        <div class="tt-plate-zone">
          <svg viewBox="0 0 120 80" class="tt-steam" aria-hidden="true">
            <path d="M40 78 C 30 60, 52 52, 40 34 S 46 8, 38 0" pathLength="1" />
            <path d="M60 78 C 70 58, 48 48, 62 30 S 54 10, 62 0" pathLength="1" />
            <path d="M80 78 C 72 62, 92 50, 80 34 S 86 12, 78 0" pathLength="1" />
          </svg>
          <div class="tt-plate">
            <img :src="dishImage(taste.slug)" :alt="name" />
          </div>
        </div>
        <p class="tt-fade eyebrow mt-4 text-gold">{{ t(`taste.${taste.key}`) }}</p>
        <h3 class="mt-3 font-serif text-[clamp(2rem,3vw,2.9rem)] leading-none font-semibold">
          <span v-for="(w, i) in name.split(' ')" :key="`${shown}-${i}`" class="tt-nw-mask"><span class="tt-nw">{{ w }}</span></span>
        </h3>
        <p class="tt-fade mx-auto mt-4 max-w-[20rem] text-sm leading-relaxed text-cream/65 lg:mx-0">{{ why }}</p>
        <div class="tt-fade mt-6 flex items-center justify-center gap-5 lg:justify-start">
          <span class="flex items-center gap-1" :aria-label="`${t('taste.heat')}: ${Math.round(taste.heat)}/3`">
            <UIcon v-for="n in 3" :key="n" name="i-lucide-flame" class="size-4" :class="n <= Math.round(taste.heat) ? 'text-[var(--glow)]' : 'text-cream/20'" />
          </span>
          <span v-if="dish" class="font-serif text-xl italic tabular-nums">{{ formatPrice(dish.price, lang) }}</span>
        </div>
        <div class="tt-fade mt-7 flex justify-center lg:justify-start">
          <RButton :label="justAdded ? t('taste.added') : t('taste.add')" variant="cream" :icon="justAdded ? 'i-lucide-check' : 'i-lucide-shopping-bag'" :arrow="false" @click="add" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tt {
  --glow: #e08a3c;
  --heat: 0;
  --sx: 0px;
  --sy: 18px;
  background: #171110;
}
/* plita ustidagi iliq nur: tanlangan ta'm rangida, sekin "nafas oladi" */
.tt-glow {
  position: absolute;
  left: 50%;
  top: 52%;
  width: min(70rem, 140vw);
  aspect-ratio: 1;
  translate: -50% -50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--glow) 34%, transparent), transparent 70%);
  opacity: calc(0.35 + var(--heat) * 0.15);
  animation: tt-breathe 6s ease-in-out infinite;
  pointer-events: none;
}
@keyframes tt-breathe {
  50% { transform: scale(1.06); opacity: calc(0.3 + var(--heat) * 0.12); }
}

.tt-stage {
  perspective: 1200px;
  display: grid;
  place-items: center;
}
.tt-dial {
  --size: min(30rem, 64vw);
  --label-r: calc(var(--size) * 0.56);
  position: relative;
  width: var(--size);
  aspect-ratio: 1;
  transform-style: preserve-3d;
}
.tt-ring,
.tt-scale {
  position: absolute;
  inset: 0;
}
.tt-scale {
  overflow: visible;
}
.tt-track,
.tt-arc {
  fill: none;
  stroke-width: 1.2;
}
.tt-track {
  stroke: rgb(239 231 217 / 0.12);
  stroke-dasharray: 0.6667 1;
}
.tt-arc {
  --arc: 1;
  stroke: var(--glow);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-dasharray: calc(var(--len) * var(--arc)) 1;
  filter: drop-shadow(0 0 6px var(--glow));
  transition: stroke 0.6s;
}
.tt-tick {
  stroke: rgb(239 231 217 / 0.22);
  stroke-width: 1;
  transition: stroke 0.4s;
}
.tt-tick.is-lit {
  stroke: var(--glow);
}

.tt-label {
  --rp: 1;
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) rotate(var(--a)) translateY(calc(-1 * var(--label-r) * var(--rp))) rotate(calc(-1 * var(--a)));
  padding: 0.35rem 0.7rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgb(239 231 217 / 0.42);
  white-space: nowrap;
  transition: color 0.5s var(--ease-out-expo), background 0.5s var(--ease-out-expo);
}
.tt-label > span {
  display: inline-block;
}
.tt-label:hover {
  color: var(--color-cream);
}
.tt-label.is-on {
  color: var(--color-cream);
  background: color-mix(in srgb, var(--glow) 22%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--glow) 55%, transparent);
}

/* gaz olovi: ko'k asos, uchi to'q sariq; balandligi --heat ga bog'liq */
.tt-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tt-flame {
  position: absolute;
  left: 50%;
  bottom: 50%;
  width: calc(var(--size) * 0.03);
  height: calc(var(--size) * (0.018 + var(--heat) * 0.03));
  margin-left: calc(var(--size) * -0.015);
  transform-origin: 50% 100%;
  transform: rotate(var(--t)) translateY(calc(var(--size) * -0.2));
  border-radius: 50% 50% 42% 42% / 72% 72% 28% 28%;
  background: linear-gradient(to top, #5aa2ff 0%, #2f6bff 35%, rgb(255 150 60 / calc(var(--heat) * 0.33)) 70%, transparent 100%);
  filter: blur(1.2px);
  mix-blend-mode: screen;
  opacity: calc(0.55 + var(--heat) * 0.15);
  animation: tt-flicker calc(0.11s + var(--d) * 0.12s) ease-in-out calc(var(--d) * -1s) infinite alternate;
}
@keyframes tt-flicker {
  from { scale: 0.92 0.84; }
  to { scale: 1.05 1.08; }
}

.tt-knob-shadow {
  position: absolute;
  left: calc(30% + var(--sx));
  top: calc(30% + var(--sy));
  width: 40%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.6);
  filter: blur(18px);
  transition: left 0.8s var(--ease-out-expo), top 0.8s var(--ease-out-expo);
}
.tt-knob {
  position: absolute;
  left: 30%;
  top: 30%;
  width: 40%;
  aspect-ratio: 1;
  border-radius: 50%;
  cursor: grab;
  touch-action: none;
  outline: none;
  /* mis: aylana bo'ylab ishqalangan metall + yuqoridan yorug'lik */
  background:
    radial-gradient(circle at 35% 28%, rgb(255 246 226 / 0.55), transparent 42%),
    conic-gradient(from 10deg, #8a6432, #e6c891, #9b7440, #f2dcab, #7d5a2c, #d9b779, #8a6432, #efd5a0, #8a6432);
  box-shadow:
    inset 0 2px 3px rgb(255 240 210 / 0.55),
    inset 0 -6px 12px rgb(60 35 10 / 0.55),
    0 0 0 calc(var(--size) * 0.012) #2a1d14,
    0 0 0 calc(var(--size) * 0.016) rgb(232 201 140 / 0.25);
}
.is-grab .tt-knob {
  cursor: grabbing;
}
.tt-knob:focus-visible {
  box-shadow:
    inset 0 2px 3px rgb(255 240 210 / 0.55),
    inset 0 -6px 12px rgb(60 35 10 / 0.55),
    0 0 0 calc(var(--size) * 0.012) #2a1d14,
    0 0 0 calc(var(--size) * 0.03) color-mix(in srgb, var(--glow) 70%, transparent);
}
/* tutqich qirralari */
.tt-knob-grip {
  position: absolute;
  inset: 9%;
  border-radius: 50%;
  background: repeating-conic-gradient(from 0deg, rgb(60 35 10 / 0.28) 0 2deg, transparent 2deg 9deg);
  mask: radial-gradient(circle, transparent 62%, #000 63%);
}
.tt-knob-cap {
  position: absolute;
  inset: 24%;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 30%, #f6e2b5, #b08a50 60%, #7a5629);
  box-shadow: inset 0 -3px 6px rgb(50 30 8 / 0.5), 0 2px 4px rgb(0 0 0 / 0.35);
}
.tt-knob-mark {
  position: absolute;
  left: 50%;
  top: 6%;
  width: 4%;
  height: 16%;
  translate: -50% 0;
  border-radius: 4px;
  background: var(--color-cream);
  box-shadow: 0 0 10px var(--glow), 0 0 2px #fff;
}

.tt-plate-zone {
  position: relative;
  width: min(19rem, 70vw);
  aspect-ratio: 1;
  margin: 0 auto;
}
@media (min-width: 1024px) {
  .tt-plate-zone {
    margin: 0;
  }
}
.tt-plate img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 24px 30px rgb(0 0 0 / 0.55)) drop-shadow(0 0 40px color-mix(in srgb, var(--glow) 35%, transparent));
}
.tt-steam {
  position: absolute;
  left: 50%;
  bottom: 62%;
  width: 60%;
  translate: -50% 0;
  overflow: visible;
  z-index: 2;
}
.tt-steam path {
  fill: none;
  stroke: rgb(255 248 236 / 0.5);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 1;
  filter: blur(3px);
  opacity: 0;
}
.tt-nw-mask {
  display: inline-block;
  overflow: hidden;
  padding-bottom: 0.08em;
  margin-right: 0.22em;
  vertical-align: bottom;
}
.tt-nw {
  display: inline-block;
}
@media (prefers-reduced-motion: reduce) {
  .tt-flame,
  .tt-glow {
    animation: none;
  }
}
</style>
