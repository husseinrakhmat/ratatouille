<script setup lang="ts">
/**
 * Savat paneli — har sahifadan header'dagi savat tugmasi orqali ochiladi.
 * Qatorlar navbat bilan suzib kiradi, olib tashlangan qator yon tomonga sirpanib "yig'iladi",
 * jami summa yangi qiymatga sanab boradi. Rasmiylashtirish tugmasi /checkout sahifasiga olib boradi.
 */
import type { MenuItem } from '@ratatouille/shared';
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const open = useCartOpen();
const cart = useCart();
const { data: menu } = useMenu();
const localePath = useLocalePath();
const route = useRoute();

const byId = computed(() => {
  const m = new Map<string, MenuItem>();
  for (const c of menu.value ?? []) for (const i of c.items) m.set(i.id, i);
  return m;
});
const rows = computed(() =>
  cart.lines.value.map((l) => {
    const it = byId.value.get(l.id);
    return { ...l, name: it ? pickText(it.name, lang.value) : l.slug, src: it ? menuImage(it, true) : null, price: it?.price ?? l.price };
  }),
);
const subtotal = computed(() => rows.value.reduce((n, r) => n + r.price * r.qty, 0));
const shownTotal = ref(0);

const root = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const visible = ref(false);

watch(subtotal, (v) => {
  if (!import.meta.client) return;
  const { gsap, reduced } = useMotion();
  const o = { v: shownTotal.value };
  gsap.to(o, { v, duration: reduced ? 0 : 0.8, ease: 'expo.out', onUpdate: () => (shownTotal.value = o.v) });
});

const q = (sel: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(sel)] : []);

async function show() {
  const { gsap, lenis, reduced } = useMotion();
  shownTotal.value = subtotal.value;
  visible.value = true;
  lenis.stop();
  await nextTick();
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'expo.out' }})
    .fromTo(q('.cart-backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.5 * d, ease: 'power2.out' }, 0)
    .fromTo(panel.value!, { xPercent: 105, scale: 0.96, transformOrigin: '100% 0%' }, { xPercent: 0, scale: 1, duration: 1 * d }, 0)
    .fromTo(q('[data-c]'), { x: 40, opacity: 0, filter: 'blur(6px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.05, duration: 0.8 * d, clearProps: 'filter' }, 0.2)
    .fromTo(q('.empty-plate circle'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, stagger: 0.12, duration: 1.4 * d, ease: 'power2.inOut' }, 0.25);
  root.value?.querySelector<HTMLElement>('.cart-close')?.focus({ preventScroll: true });
}

function hide() {
  if (!visible.value) return;
  const { gsap, lenis, reduced } = useMotion();
  const d = reduced ? 0.01 : 1;
  gsap.timeline({
    defaults: { ease: 'expo.inOut', overwrite: 'auto' },
    onComplete: () => {
      visible.value = false;
      lenis.start();
    },
  })
    .to(q('[data-c]'), { x: 30, opacity: 0, stagger: 0.02, duration: 0.3 * d, ease: 'power2.in' }, 0)
    .to(panel.value!, { xPercent: 105, duration: 0.75 * d }, 0.08)
    .to(q('.cart-backdrop'), { opacity: 0, duration: 0.45 * d }, 0.3);
}

watch(open, (v) => (v ? show() : hide()));
watch(visible, (v) => {
  if (!v) open.value = false;
});
watch(() => route.fullPath, () => (open.value = false));

/** Qator chiqib ketishi: yon tomonga sirpanadi, balandligi yig'iladi. */
function onLeave(el: Element, done: () => void) {
  const { gsap, reduced } = useMotion();
  if (reduced) return done();
  const h = (el as HTMLElement).offsetHeight;
  gsap.timeline({ onComplete: done })
    .to(el, { x: 80, opacity: 0, duration: 0.35, ease: 'power2.in' })
    .fromTo(el, { height: h }, { height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, duration: 0.4, ease: 'expo.inOut' });
}
function onEnter(el: Element, done: () => void) {
  const { gsap, reduced } = useMotion();
  if (reduced || !visible.value) return done();
  gsap.fromTo(el, { x: 50, opacity: 0, filter: 'blur(6px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', duration: 0.7, ease: 'expo.out', clearProps: 'filter', onComplete: done });
}

function goMenu() {
  open.value = false;
  if (!route.path.endsWith('/menu')) setTimeout(() => navigateTo(localePath('/menu')), 450);
}

function goCheckout() {
  open.value = false;
  if (!route.path.endsWith('/checkout')) setTimeout(() => navigateTo(localePath('/checkout')), 380);
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && visible.value) open.value = false;
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" ref="root" class="cart-root" role="dialog" aria-modal="true" :aria-label="t('cart.title')">
      <div class="cart-backdrop" @click="open = false" />
      <aside ref="panel" class="cart-panel">
        <header class="flex items-center justify-between px-7 pt-7 pb-4">
          <div data-c>
            <h2 class="font-serif text-[2.2rem] leading-none text-ink">{{ t('cart.title') }}</h2>
            <p class="mt-1.5 text-xs tracking-[0.18em] text-ink/50 uppercase">{{ t('cart.items', { n: cart.count.value }) }}</p>
          </div>
          <button type="button" class="cart-close" :aria-label="t('menu.close')" data-cursor="link" data-c @click="open = false">
            <UIcon name="i-lucide-x" class="size-4" />
          </button>
        </header>

        <div v-if="rows.length" class="flex-1 overflow-y-auto px-4" data-lenis-prevent>
          <TransitionGroup tag="ul" :css="false" class="grid gap-1" @enter="onEnter" @leave="onLeave">
            <li v-for="r in rows" :key="r.id" class="line" data-c>
              <span class="w-16 shrink-0"><MenuPlate :src="r.src" :name="r.name" small /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-serif text-xl leading-tight text-ink">{{ r.name }}</p>
                <p class="mt-0.5 text-xs text-ink/50 tabular-nums">{{ formatPrice(r.price, lang) }}</p>
              </div>
              <div class="mini-step">
                <button type="button" :aria-label="t('menu.less')" data-cursor="link" @click="cart.setQty(r.id, r.qty - 1)"><UIcon name="i-lucide-minus" class="size-3.5" /></button>
                <span class="w-6 overflow-hidden text-center text-sm font-semibold tabular-nums">
                  <Transition name="roll" mode="out-in"><span :key="r.qty" class="block">{{ r.qty }}</span></Transition>
                </span>
                <button type="button" :aria-label="t('menu.more')" data-cursor="link" @click="cart.setQty(r.id, r.qty + 1)"><UIcon name="i-lucide-plus" class="size-3.5" /></button>
              </div>
              <button type="button" class="remove" :aria-label="`${t('cart.remove')}: ${r.name}`" data-cursor="link" @click="cart.setQty(r.id, 0)">
                <UIcon name="i-lucide-trash-2" class="size-4" />
              </button>
            </li>
          </TransitionGroup>
        </div>

        <div v-else class="flex flex-1 flex-col items-center justify-center px-10 text-center">
          <svg class="empty-plate" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" pathLength="1" />
            <circle cx="60" cy="60" r="36" pathLength="1" />
            <circle cx="60" cy="60" r="20" pathLength="1" />
          </svg>
          <p data-c class="mt-6 font-serif text-3xl text-ink">{{ t('cart.empty') }}</p>
          <p data-c class="mt-2 max-w-[18rem] text-sm leading-relaxed text-ink/60">{{ t('cart.emptyHint') }}</p>
          <div data-c class="mt-7">
            <RButton :label="t('cart.toMenu')" variant="wine" size="md" @click="goMenu" />
          </div>
        </div>

        <footer v-if="rows.length" class="border-t border-ink/10 px-7 pt-5 pb-7">
          <div data-c class="flex items-baseline justify-between">
            <span class="text-xs tracking-[0.2em] text-ink/55 uppercase">{{ t('cart.subtotal') }}</span>
            <span class="font-serif text-3xl text-wine italic tabular-nums">{{ formatPrice(shownTotal, lang) }}</span>
          </div>
          <button data-c type="button" class="checkout" :aria-describedby="'cart-soon'" data-cursor="link" @click="goCheckout">
            {{ t('cart.checkout') }}
          </button>
          <p id="cart-soon" data-c class="mt-3 flex items-center justify-center gap-2 text-xs text-ink/55">
            <span class="soon-dot" aria-hidden="true" />{{ t('cart.soon') }}
          </p>
          <button data-c type="button" class="mx-auto mt-3 block text-xs tracking-[0.16em] text-ink/45 uppercase underline-offset-4 hover:text-wine hover:underline" data-cursor="link" @click="cart.clear()">
            {{ t('cart.clear') }}
          </button>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.cart-root { position: fixed; inset: 0; z-index: 85; }
.cart-backdrop {
  position: absolute;
  inset: 0;
  background: rgb(30 14 12 / 0.34);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}
.cart-panel {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  width: min(28rem, calc(100vw - 1.5rem));
  border-radius: 2.25rem;
  overflow: hidden;
  background: linear-gradient(180deg, rgb(250 246 239 / 0.92), rgb(239 231 217 / 0.88));
  -webkit-backdrop-filter: blur(30px) saturate(170%);
  backdrop-filter: blur(30px) saturate(170%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.95),
    inset 0 0 0 1px rgb(255 255 255 / 0.6),
    0 40px 120px -30px rgb(20 6 6 / 0.6);
}
.cart-close {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.6);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9);
  transition: rotate 0.6s var(--ease-out-expo), background-color 0.3s;
}
.cart-close:hover { rotate: 90deg; background: #fff; }
.line {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.7rem 0.75rem;
  border-radius: 1.25rem;
  overflow: hidden;
  transition: background-color 0.4s;
}
.line:hover { background: rgb(255 255 255 / 0.55); }
.mini-step { display: flex; align-items: center; height: 2.25rem; border-radius: 9999px; background: rgb(255 255 255 / 0.7); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); }
.mini-step button { display: grid; place-items: center; width: 2rem; height: 100%; border-radius: 9999px; transition: background-color 0.3s; }
.mini-step button:hover { background: rgb(42 26 23 / 0.07); }
.remove { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: 9999px; color: rgb(42 26 23 / 0.4); transition: color 0.3s, background-color 0.3s, rotate 0.5s var(--ease-out-expo); }
.remove:hover { color: #a23a22; background: rgb(176 52 32 / 0.08); rotate: -12deg; }
.checkout {
  width: 100%;
  height: 3.5rem;
  margin-top: 1.1rem;
  border-radius: 9999px;
  background: var(--color-ink);
  color: var(--color-cream);
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  transition: background-color 0.5s, scale 0.5s var(--ease-out-expo), letter-spacing 0.6s var(--ease-out-expo);
}
.checkout:hover { background: var(--color-wine); letter-spacing: 0.14em; }
.checkout:active { scale: 0.97; }
.soon-dot { width: 0.45rem; height: 0.45rem; border-radius: 9999px; background: var(--color-gold); animation: soon 1.8s ease-in-out infinite; }
@keyframes soon { 50% { opacity: 0.3; transform: scale(0.7); } }
.empty-plate { width: 8.5rem; height: 8.5rem; }
.empty-plate circle { fill: none; stroke: rgb(106 26 28 / 0.4); stroke-width: 1; stroke-dasharray: 1; }
.empty-plate circle:nth-child(2) { stroke: rgb(200 155 90 / 0.7); }
.roll-enter-active, .roll-leave-active { transition: transform 0.35s var(--ease-out-expo), opacity 0.2s; }
.roll-enter-from { transform: translateY(100%); opacity: 0; }
.roll-leave-to { transform: translateY(-100%); opacity: 0; }
</style>
