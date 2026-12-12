<script setup lang="ts">
/**
 * Taom oynasi (o'ng tomondagi shisha varaq). Ochilganda likopcha kartadan aylanib
 * varaqqa "uchib" o'tadi, matn qatlam-qatlam xiralikdan chiqadi. Yopilganda likopcha
 * o'z kartasiga qaytadi. "Shu bo'limdan yana" bosilsa likopcha aylanib almashadi.
 */
import type { MenuItem } from '@ratatouille/shared';
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

const props = defineProps<{ item: MenuItem | null; from: HTMLElement | null; lang: Locale; category: string; similar: MenuItem[]; drink: boolean }>();
const emit = defineEmits<{ close: []; swap: [item: MenuItem] }>();
const { t } = useI18n();
const cart = useCart();
const fly = useFlyToCart();

const shown = ref<MenuItem | null>(null);
const qty = ref(1);
const added = ref(false);
const root = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const plate = ref<HTMLElement>();
const closeBtn = ref<HTMLButtonElement>();
let busy = false;
let addedTimer: ReturnType<typeof setTimeout> | undefined;
let origin: HTMLElement | null = null;

const name = computed(() => (shown.value ? pickText(shown.value.name, props.lang) : ''));
const desc = computed(() => (shown.value?.description ? pickText(shown.value.description, props.lang) : ''));
const weight = computed(() => (shown.value?.weight ? t(props.drink ? 'menu.ml' : 'menu.grams', { n: shown.value.weight }) : ''));
const total = computed(() => (shown.value ? formatPrice(shown.value.price * qty.value, props.lang) : ''));
const inCart = computed(() => (shown.value ? cart.qtyOf(shown.value.id) : 0));
const TAG_ICON: Record<string, string> = { spicy: 'i-lucide-flame', vegetarian: 'i-lucide-leaf', new: 'i-lucide-sparkles', popular: 'i-lucide-heart' };

const q = (sel: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(sel)] : []);

/** Likopchani `el` to'rtburchagidan varaqdagi joyiga (yoki teskari) uchiradi. */
function flightFrom(el: HTMLElement | null) {
  if (!el || !plate.value) return null;
  const a = el.getBoundingClientRect();
  const b = plate.value.getBoundingClientRect();
  if (!b.width || a.bottom < 0 || a.top > innerHeight) return null;
  return { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: a.width / b.width };
}

async function openSheet() {
  const { gsap, lenis, reduced } = useMotion();
  shown.value = props.item;
  qty.value = 1;
  added.value = false;
  origin = props.from;
  lenis.stop();
  await nextTick();
  const d = reduced ? 0.01 : 1;
  const f = flightFrom(origin);
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: () => { busy = false; } });
  busy = true;
  tl.fromTo(q('.sheet-backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.6 * d, ease: 'power2.out' }, 0)
    .fromTo(panel.value!, { xPercent: 108, rotationY: -14, transformPerspective: 1600, transformOrigin: '100% 50%' }, { xPercent: 0, rotationY: 0, duration: 1.05 * d }, 0.02);
  if (f) {
    if (origin) gsap.set(origin, { autoAlpha: 0 });
    tl.fromTo(plate.value!, { x: f.x, y: f.y, scale: f.scale, rotation: -150 }, { x: 0, y: 0, scale: 1, rotation: 0, duration: 1.15 * d, ease: 'expo.inOut' }, 0);
  } else {
    tl.fromTo(plate.value!, { scale: 0.6, rotation: -120, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 1.2 * d }, 0.25);
  }
  tl.fromTo(q('[data-s]'), { y: 26, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.055, duration: 0.9 * d, clearProps: 'filter' }, 0.38);
  closeBtn.value?.focus({ preventScroll: true });
}

function close() {
  if (busy || !shown.value) return;
  busy = true;
  const { gsap, lenis, reduced } = useMotion();
  const d = reduced ? 0.01 : 1;
  const f = flightFrom(origin);
  const tl = gsap.timeline({
    defaults: { ease: 'expo.inOut' },
    onComplete: () => {
      if (origin) gsap.set(origin, { autoAlpha: 1 });
      shown.value = null;
      busy = false;
      lenis.start();
      emit('close');
    },
  });
  tl.to(q('[data-s]'), { y: -12, opacity: 0, stagger: 0.02, duration: 0.3 * d, ease: 'power2.in' }, 0);
  if (f) tl.to(plate.value!, { x: f.x, y: f.y, scale: f.scale, rotation: 150, duration: 0.95 * d }, 0.05);
  else tl.to(plate.value!, { scale: 0.6, rotation: 120, opacity: 0, duration: 0.6 * d, ease: 'power2.in' }, 0);
  tl.to(panel.value!, { xPercent: 108, rotationY: -10, duration: 0.85 * d }, 0.12)
    .to(q('.sheet-backdrop'), { opacity: 0, duration: 0.5 * d, ease: 'power2.inOut' }, 0.45);
}

/** "Shu bo'limdan yana": likopcha aylanib chiqadi, yangisi aylanib kiradi. */
function swapTo(it: MenuItem) {
  if (busy) return;
  busy = true;
  const { gsap, reduced } = useMotion();
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'power3.in' } })
    .to(plate.value!, { xPercent: -70, rotation: -140, opacity: 0, duration: 0.5 * d }, 0)
    .to(q('[data-s]'), { y: -14, opacity: 0, filter: 'blur(6px)', stagger: 0.02, duration: 0.3 * d }, 0)
    .add(async () => {
      if (origin) gsap.set(origin, { autoAlpha: 1 });
      origin = null;
      emit('swap', it);
      shown.value = it;
      qty.value = 1;
      added.value = false;
      await nextTick();
      root.value?.querySelector('.sheet-scroll')?.scrollTo({ top: 0 });
      gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: () => { busy = false; } })
        .fromTo(plate.value!, { xPercent: 70, rotation: 140, opacity: 0 }, { xPercent: 0, rotation: 0, opacity: 1, duration: 1 * d }, 0)
        .fromTo(q('[data-s]'), { y: 22, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.045, duration: 0.8 * d, clearProps: 'filter' }, 0.12);
    });
}

function step(dlt: number) {
  qty.value = Math.min(99, Math.max(1, qty.value + dlt));
}

function addToCart() {
  const it = shown.value;
  if (!it || !it.isAvailable) return;
  cart.add({ id: it.id, slug: it.slug, price: it.price }, qty.value);
  fly(plate.value, it.slug, 0, menuImage(it, true));
  added.value = true;
  clearTimeout(addedTimer);
  addedTimer = setTimeout(() => (added.value = false), 1600);
  const { gsap, reduced } = useMotion();
  if (!reduced) gsap.fromTo(q('.sheet-add'), { scale: 1 }, { keyframes: [{ scale: 0.95, duration: 0.1 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.4)' }] });
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && shown.value) close();
}

watch(
  () => props.item,
  (it, prev) => {
    if (it && !prev && !shown.value) openSheet();
  },
);
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  clearTimeout(addedTimer);
  if (shown.value) useMotion().lenis.start();
});
</script>

<template>
  <Teleport to="body">
    <div v-if="shown" ref="root" class="sheet-root" role="dialog" aria-modal="true" :aria-label="name">
      <div class="sheet-backdrop" @click="close" />
      <aside ref="panel" class="sheet-panel">
        <button ref="closeBtn" type="button" class="sheet-close" :aria-label="t('menu.close')" data-cursor="link" @click="close">
          <UIcon name="i-lucide-x" class="size-4" />
        </button>

        <div class="sheet-scroll" data-lenis-prevent>
          <div class="sheet-stage">
            <span class="stage-halo" aria-hidden="true" />
            <div ref="plate" class="sheet-plate">
              <MenuPlate :src="menuImage(shown)" :name="name" eager />
            </div>
          </div>

          <div class="px-8 pb-8 sm:px-10">
            <p data-s class="text-[0.7rem] font-semibold tracking-[0.28em] text-wine/70 uppercase">{{ category }}</p>
            <h2 data-s class="mt-2 font-serif text-[2.9rem] leading-[0.95] font-medium text-ink">{{ name }}</h2>

            <div data-s class="mt-4 flex flex-wrap items-center gap-2">
              <span v-for="tag in shown.tags" :key="tag" class="chip" :class="`chip-${tag}`">
                <UIcon :name="TAG_ICON[tag] ?? 'i-lucide-dot'" class="size-3.5" />{{ t(`menu.${tag}`) }}
              </span>
              <span v-if="weight" class="chip chip-plain tabular-nums"><UIcon name="i-lucide-scale" class="size-3.5" />{{ weight }}</span>
            </div>

            <p v-if="desc" data-s class="mt-5 text-[1.02rem] leading-relaxed text-ink/70">{{ desc }}</p>

            <div data-s class="mt-7 flex items-end justify-between gap-4 border-t border-ink/10 pt-6">
              <div>
                <p class="font-serif text-3xl text-wine italic tabular-nums">{{ formatPrice(shown.price, lang) }}</p>
                <p v-if="inCart" class="mt-1 text-xs tracking-wide text-ink/50">{{ t('menu.inCart', { n: inCart }) }}</p>
              </div>
              <div class="stepper" :aria-label="t('menu.add')">
                <button type="button" :aria-label="t('menu.less')" :disabled="qty <= 1" data-cursor="link" @click="step(-1)"><UIcon name="i-lucide-minus" class="size-4" /></button>
                <span class="w-8 overflow-hidden text-center text-lg font-semibold tabular-nums">
                  <Transition name="roll" mode="out-in"><span :key="qty" class="block">{{ qty }}</span></Transition>
                </span>
                <button type="button" :aria-label="t('menu.more')" data-cursor="link" @click="step(1)"><UIcon name="i-lucide-plus" class="size-4" /></button>
              </div>
            </div>

            <button
              data-s
              type="button"
              class="sheet-add"
              :class="{ 'is-added': added }"
              :disabled="!shown.isAvailable"
              data-cursor="link"
              @click="addToCart"
            >
              <Transition name="add-swap" mode="out-in">
                <span v-if="!shown.isAvailable" key="off">{{ t('menu.unavailable') }}</span>
                <span v-else-if="added" key="ok" class="flex items-center gap-2"><UIcon name="i-lucide-check" class="size-4" />{{ t('menu.added') }}</span>
                <span v-else key="add" class="flex items-center gap-2"><UIcon name="i-lucide-shopping-bag" class="size-4" />{{ t('menu.add') }} · <span class="tabular-nums">{{ total }}</span></span>
              </Transition>
            </button>

            <div v-if="similar.length" data-s class="mt-10">
              <p class="text-[0.7rem] font-semibold tracking-[0.24em] text-ink/50 uppercase">{{ t('menu.similar') }}</p>
              <ul class="mt-3 grid gap-1">
                <li v-for="it in similar" :key="it.id">
                  <button type="button" class="sim" data-cursor="link" @click="swapTo(it)">
                    <span class="w-12 shrink-0"><MenuPlate :src="menuImage(it, true)" :name="pickText(it.name, lang)" small /></span>
                    <span class="flex-1 text-left font-serif text-xl text-ink">{{ pickText(it.name, lang) }}</span>
                    <span class="text-sm text-ink/55 tabular-nums">{{ formatPrice(it.price, lang) }}</span>
                    <UIcon name="i-lucide-arrow-up-right" class="sim-arrow size-4 text-wine" />
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.sheet-root { position: fixed; inset: 0; z-index: 80; }
.sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgb(30 14 12 / 0.38);
  -webkit-backdrop-filter: blur(10px) saturate(120%);
  backdrop-filter: blur(10px) saturate(120%);
}
.sheet-panel {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  bottom: 0.75rem;
  width: min(34rem, calc(100vw - 1.5rem));
  border-radius: 2.25rem;
  overflow: hidden;
  background: linear-gradient(180deg, rgb(250 246 239 / 0.9), rgb(239 231 217 / 0.86));
  -webkit-backdrop-filter: blur(30px) saturate(170%);
  backdrop-filter: blur(30px) saturate(170%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.95),
    inset 0 0 0 1px rgb(255 255 255 / 0.6),
    0 40px 120px -30px rgb(20 6 6 / 0.6);
}
.sheet-scroll { height: 100%; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.sheet-close {
  position: absolute;
  top: 1.1rem;
  right: 1.1rem;
  z-index: 3;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.6);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 8px 18px -10px rgb(42 26 23 / 0.5);
  color: var(--color-ink);
  transition: rotate 0.6s var(--ease-out-expo), background-color 0.3s;
}
.sheet-close:hover { rotate: 90deg; background: #fff; }
.sheet-stage { position: relative; display: grid; place-items: center; padding: 3.2rem 0 1.4rem; }
.stage-halo {
  position: absolute;
  width: 78%;
  aspect-ratio: 1;
  border-radius: 9999px;
  background: radial-gradient(circle, rgb(200 155 90 / 0.32), transparent 65%);
  filter: blur(8px);
}
.sheet-plate { position: relative; width: min(22rem, 70%); will-change: transform; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 2rem;
  padding: 0 0.8rem;
  border-radius: 9999px;
  font-size: 0.78rem;
  font-weight: 600;
  background: rgb(42 26 23 / 0.06);
  color: rgb(42 26 23 / 0.75);
}
.chip-spicy { background: rgb(176 52 32 / 0.1); color: #a23a22; }
.chip-vegetarian { background: rgb(74 122 66 / 0.12); color: #3f6b38; }
.chip-new { background: rgb(200 155 90 / 0.2); color: #8a6326; }
.chip-popular { background: rgb(106 26 28 / 0.09); color: var(--color-wine); }
.stepper {
  display: flex;
  align-items: center;
  height: 3rem;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.65);
  box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.1);
}
.stepper button { display: grid; place-items: center; width: 3rem; height: 100%; border-radius: 9999px; transition: background-color 0.3s, opacity 0.3s; }
.stepper button:hover:not(:disabled) { background: rgb(42 26 23 / 0.07); }
.stepper button:disabled { opacity: 0.3; }
.sheet-add {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 3.6rem;
  margin-top: 1.1rem;
  border-radius: 9999px;
  background: var(--color-ink);
  color: var(--color-cream);
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  box-shadow: 0 18px 34px -16px rgb(42 26 23 / 0.7);
  transition: background-color 0.5s var(--ease-out-expo);
}
.sheet-add:hover:not(:disabled) { background: var(--color-wine); }
.sheet-add.is-added { background: #3f6b38; }
.sheet-add:disabled { opacity: 0.45; }
.sim {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  padding: 0.55rem 0.7rem;
  border-radius: 1.1rem;
  transition: background-color 0.4s;
}
.sim:hover { background: rgb(255 255 255 / 0.6); }
.sim-arrow { opacity: 0; transform: translate(-6px, 6px); transition: opacity 0.4s, transform 0.5s var(--ease-out-expo); }
.sim:hover .sim-arrow { opacity: 1; transform: none; }
.add-swap-enter-active, .add-swap-leave-active { transition: opacity 0.22s ease, transform 0.35s var(--ease-out-expo); }
.add-swap-enter-from { opacity: 0; transform: translateY(60%); }
.add-swap-leave-to { opacity: 0; transform: translateY(-60%); }
.roll-enter-active, .roll-leave-active { transition: transform 0.35s var(--ease-out-expo), opacity 0.2s; }
.roll-enter-from { transform: translateY(100%); opacity: 0; }
.roll-leave-to { transform: translateY(-100%); opacity: 0; }
</style>
