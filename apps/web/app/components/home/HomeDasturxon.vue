<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';
import { dishImage } from '~/data/showcase';

/**
 * Dasturxon yozish. Mehmonlar sonini tanlaysiz — dasturxon kengayadi, har bir mehmonga
 * likopcha qo'yiladi. Taomni pastdagi qatordan dasturxonga tortasiz (yoki bosasiz):
 * likopcha havodan tushib, joyiga "o'tiradi". Qancha porsiya yetishini o'zimiz hisoblaymiz.
 * "Savatga qo'shish" bosilganda taomlar birin-ketin savatga uchadi, dasturxon yig'iladi.
 * Non va choynak — faqat bezak, buyurtmaga qo'shilmaydi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const cart = useCart();
const flyToCart = useFlyToCart();

const dishes = computed(() => menu.value.flatMap((c) => c.items).filter((i) => i.isAvailable));
const guests = ref(4);
const MAX_GUESTS = 12;
interface Placed {
  slug: string;
  qty: number;
}
const placed = ref<Placed[]>([]);
const byslug = computed(() => new Map(dishes.value.map((d) => [d.slug, d])));
const dishName = (slug: string) => {
  const d = byslug.value.get(slug);
  return d ? pickText(d.name, lang.value) : '';
};
const portions = computed(() => placed.value.reduce((n, p) => n + p.qty, 0));
const total = computed(() => placed.value.reduce((n, p) => n + p.qty * (byslug.value.get(p.slug)?.price ?? 0), 0));
const status = computed(() => {
  if (!portions.value) return 'empty';
  if (portions.value < guests.value) return 'need';
  if (portions.value < guests.value * 1.5) return 'enough';
  return 'plenty';
});
const fill = computed(() => Math.min(1, portions.value / guests.value));
const done = ref(false);
const busy = ref(false);
const ready = ref(false);

// dasturxondagi joylar: markazdan chetga qarab (foiz)
const SLOTS: [number, number][] = [
  [50, 58],
  [27, 50],
  [73, 50],
  [33, 80],
  [67, 80],
  [50, 34],
  [14, 72],
  [86, 72],
];
const slotOf = (i: number) => SLOTS[i % SLOTS.length]!;

// mehmon likopchalari dasturxon chetida, ellips bo'ylab
function seat(i: number, n: number) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { left: `${50 + Math.cos(a) * 47}%`, top: `${50 + Math.sin(a) * 45}%` };
}

const root = ref<HTMLElement>();
const cloth = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;

// ── jami narx "aylanib" yangilanadi ────────────────────────────────
const shownTotal = ref(0);
const counter = { v: 0 };
watch(total, (v) => {
  if (!motion || motion.reduced) {
    shownTotal.value = v;
    return;
  }
  motion.gsap.to(counter, { v, duration: 0.9, ease: 'expo.out', overwrite: true, onUpdate: () => (shownTotal.value = Math.round(counter.v)) });
});

function setGuests(n: number) {
  const next = Math.max(2, Math.min(MAX_GUESTS, n));
  if (next === guests.value) {
    // chegarada: stepper "yo'q" deb bosh chayqaydi
    motion?.gsap.fromTo(root.value!.querySelector('.dx-count'), { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
    return;
  }
  const dir = next > guests.value ? 1 : -1;
  guests.value = next;
  done.value = false;
  if (motion && !motion.reduced) {
    motion.gsap.fromTo(root.value!.querySelector('.dx-count-n'), { yPercent: 60 * dir, autoAlpha: 0, filter: 'blur(4px)' }, { yPercent: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out', clearProps: 'filter' });
  }
}

// ── taomni dasturxonga qo'yish ─────────────────────────────────────
async function put(slug: string, from?: Element | null) {
  if (busy.value) return;
  done.value = false;
  const line = placed.value.find((p) => p.slug === slug);
  if (line) {
    line.qty++;
    await nextTick();
    bump(slug);
  } else {
    placed.value.push({ slug, qty: 1 });
  }
  if (from) arc(from, slug);
}

/** Qatordan dasturxongacha kichik nusxa yoy bo'ylab uchadi (bosilganda). */
function arc(from: Element, slug: string) {
  if (!motion || motion.reduced) return;
  const target = root.value?.querySelector(`[data-plate="${slug}"]`);
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const img = ghost(slug, a);
  const { gsap } = motion;
  gsap.timeline({ onComplete: () => img.remove() })
    .to(img, { x: b.left + b.width / 2 - (a.left + a.width / 2), duration: 0.7, ease: 'power2.inOut' }, 0)
    .to(img, { y: b.top + b.height / 2 - (a.top + a.height / 2), duration: 0.7, ease: 'back.in(1.4)' }, 0)
    .to(img, { scale: 0.6, autoAlpha: 0, duration: 0.25, ease: 'power2.in' }, 0.5);
}

function ghost(slug: string, at: DOMRect) {
  const size = Math.min(at.width, 120);
  const img = document.createElement('img');
  img.src = dishImage(slug, true);
  img.alt = '';
  img.className = 'dx-ghost';
  Object.assign(img.style, {
    position: 'fixed',
    zIndex: '90',
    width: `${size}px`,
    height: `${size}px`,
    left: `${at.left + at.width / 2 - size / 2}px`,
    top: `${at.top + at.height / 2 - size / 2}px`,
    pointerEvents: 'none',
    filter: 'drop-shadow(0 18px 18px rgb(40 20 10 / .35))',
  });
  document.body.appendChild(img);
  return img;
}

function bump(slug: string) {
  if (!motion || motion.reduced) return;
  const el = root.value?.querySelector(`[data-plate="${slug}"]`);
  if (!el) return;
  const { gsap } = motion;
  gsap.timeline()
    .fromTo(el.querySelector('.dx-plate-img'), { y: -26 }, { y: 0, duration: 0.7, ease: 'bounce.out' })
    .fromTo(el.querySelector('.dx-badge'), { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'expo.out' }, 0.1);
}

function takeOne(slug: string) {
  if (busy.value) return;
  const line = placed.value.find((p) => p.slug === slug);
  if (!line) return;
  done.value = false;
  if (line.qty > 1) {
    line.qty--;
    if (motion && !motion.reduced) {
      const el = root.value?.querySelector(`[data-plate="${slug}"] .dx-plate-img`);
      motion.gsap.fromTo(el!, { y: -14, scale: 0.94 }, { y: 0, scale: 1, duration: 0.6, ease: 'expo.out' });
    }
  } else {
    placed.value = placed.value.filter((p) => p.slug !== slug);
  }
}

// TransitionGroup ilgaklari: likopcha havodan tushib o'tiradi, olinganda ko'tarilib yo'qoladi
function onEnter(el: Element, doneCb: () => void) {
  if (!motion || motion.reduced) return doneCb();
  const { gsap } = motion;
  gsap.timeline({ onComplete: doneCb })
    .fromTo(el.querySelector('.dx-plate-img'), { y: -140, scale: 1.25, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, scale: 1, autoAlpha: 1, filter: 'blur(0px)', duration: 0.9, ease: 'expo.out', clearProps: 'filter' }, 0)
    .fromTo(el.querySelector('.dx-plate-shadow'), { scale: 0.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.9, ease: 'expo.out' }, 0)
    .fromTo(el.querySelector('.dx-ripple'), { scale: 0.4, autoAlpha: 0.7 }, { scale: 1.8, autoAlpha: 0, duration: 0.9, ease: 'expo.out' }, 0.32)
    .fromTo(el.querySelector('.dx-badge'), { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(2)' }, 0.45);
}
function onLeave(el: Element, doneCb: () => void) {
  if (!motion || motion.reduced) return doneCb();
  motion.gsap.timeline({ onComplete: doneCb })
    .to(el.querySelector('.dx-plate-img'), { y: -60, scale: 0.9, autoAlpha: 0, filter: 'blur(6px)', duration: 0.45, ease: 'power2.in' }, 0)
    .to(el.querySelectorAll('.dx-plate-shadow, .dx-badge'), { autoAlpha: 0, duration: 0.3 }, 0);
}

// ── sudrash ────────────────────────────────────────────────────────
let drag: { slug: string; el: HTMLImageElement; sx: number; sy: number; moved: boolean; card: HTMLElement; id: number } | null = null;
const over = ref(false);

function down(e: PointerEvent, slug: string) {
  if (busy.value || e.button !== 0) return;
  const card = e.currentTarget as HTMLElement;
  drag = { slug, el: null as unknown as HTMLImageElement, sx: e.clientX, sy: e.clientY, moved: false, card, id: e.pointerId };
  card.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.sx;
  const dy = e.clientY - drag.sy;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    const img = drag.card.querySelector('img')!;
    drag.el = ghost(drag.slug, img.getBoundingClientRect());
    drag.card.classList.add('is-lifted');
    motion?.gsap.fromTo(drag.el, { scale: 1 }, { scale: 1.15, duration: 0.4, ease: 'expo.out' });
  }
  // nusxa barmoq ortidan ozgina kechikib, harakat yo'nalishiga egilib ergashadi
  motion?.gsap.to(drag.el, { x: dx, y: dy, rotate: Math.max(-14, Math.min(14, (e.movementX || 0) * 1.4)), duration: 0.25, ease: 'power3.out', overwrite: 'auto' });
  over.value = inside(e);
}
function inside(e: PointerEvent) {
  const r = cloth.value!.getBoundingClientRect();
  return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
}
async function up(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  d.card.classList.remove('is-lifted');
  over.value = false;
  if (!d.moved) {
    put(d.slug, d.card.querySelector('img'));
    return;
  }
  if (inside(e)) {
    d.el.remove();
    put(d.slug);
  } else if (motion) {
    // dasturxondan tashqarida qo'yib yuborilsa — joyiga qaytadi
    motion.gsap.to(d.el, { x: 0, y: 0, rotate: 0, scale: 1, duration: 0.6, ease: 'expo.out', onComplete: () => d.el.remove() });
  } else d.el.remove();
}
function cancel() {
  if (!drag) return;
  drag.el?.remove();
  drag.card.classList.remove('is-lifted');
  drag = null;
  over.value = false;
}

function cardKey(e: KeyboardEvent, slug: string) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    put(slug, (e.currentTarget as HTMLElement).querySelector('img'));
  }
}

function clear() {
  if (busy.value || !placed.value.length) return;
  placed.value = [];
  done.value = false;
}

// ── savatga: taomlar birin-ketin uchadi, dasturxon yig'iladi ─────────
async function checkout() {
  if (busy.value || !placed.value.length) return;
  busy.value = true;
  const lines = placed.value.slice();
  for (const p of lines) {
    const d = byslug.value.get(p.slug);
    if (d) cart.add({ id: d.id, slug: d.slug, price: d.price }, p.qty);
  }
  const flights = lines.map((p, i) => flyToCart(root.value?.querySelector(`[data-plate="${p.slug}"] img`), p.slug, i * 0.12));
  if (motion && !motion.reduced) {
    motion.gsap.timeline()
      .to(cloth.value!.querySelectorAll('.dx-plate'), { autoAlpha: 0, duration: 0.3, stagger: 0.12 }, 0.1)
      .to(cloth.value!, { scaleY: 0.04, autoAlpha: 0.4, duration: 0.55, ease: 'power3.in' }, 0.25 + lines.length * 0.12)
      .to(cloth.value!, { scaleY: 1, autoAlpha: 1, duration: 1.1, ease: 'expo.out' }, '>+0.15');
  }
  await Promise.all(flights);
  placed.value = [];
  done.value = true;
  busy.value = false;
}

// ── 3D: dasturxon sichqonchaga qarab ozgina buriladi ─────────────────
let tiltX: ((v: number) => void) | undefined;
let tiltY: ((v: number) => void) | undefined;
function hover(e: PointerEvent) {
  if (!tiltX || e.pointerType === 'touch' || drag) return;
  const r = root.value!.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  tiltX(54 - ny * 6);
  tiltY!(nx * 8);
}

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  const el = root.value!;
  window.addEventListener('blur', cancel);
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    tiltX = gsap.quickTo('.dx-plane', 'rotationX', { duration: 1.4, ease: 'expo.out' });
    tiltY = gsap.quickTo('.dx-plane', 'rotation', { duration: 1.4, ease: 'expo.out' });
  }
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.dx-plane', { rotationX: 54 });
      if (reduced) {
        ready.value = true;
        return;
      }
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 66%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo('.dx-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.dx-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.05)
        .fromTo('.dx-lead', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.3)
        // dasturxon yuqori chetidan pastga qarab yoziladi
        .fromTo('.dx-cloth', { scaleY: 0, autoAlpha: 0 }, { scaleY: 1, autoAlpha: 1, duration: 1.5, ease: 'expo.inOut' }, 0.2)
        .fromTo('.dx-cloth-shadow', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1 }, 1)
        .add(() => (ready.value = true), 1.1)
        .fromTo('.dx-deco', { y: -40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.12 }, 1.25)
        .fromTo('.dx-panel', { y: 30, autoAlpha: 0, filter: 'blur(10px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1.1, clearProps: 'filter' }, 0.5)
        .fromTo('.dx-card', { y: 50, autoAlpha: 0, rotate: (i) => (i % 2 ? 4 : -4) }, { y: 0, autoAlpha: 1, rotate: 0, duration: 1.1, stagger: 0.07 }, 0.8)
        .fromTo('.dx-hint', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, 1.4);
    }, el);
  });
});
onBeforeUnmount(() => {
  ctx?.revert();
  window.removeEventListener('blur', cancel);
});
</script>

<template>
  <section ref="root" data-tone="dark" class="dx relative overflow-hidden bg-cream py-28 text-ink md:py-36" @pointermove="hover">
    <div class="grid items-start gap-y-14 px-6 sm:px-[7vw] lg:grid-cols-[0.85fr_1.4fr] lg:gap-x-14">
      <!-- matn + hisob -->
      <div class="lg:sticky lg:top-28">
        <p class="dx-eyebrow eyebrow text-wine">{{ t('dastur.eyebrow') }}</p>
        <SplitText :text="t('dastur.title')" tag="h2" class="dx-title display mt-5 text-[clamp(2.6rem,4.6vw,4.6rem)] leading-[0.95]" />
        <p class="dx-lead mt-6 max-w-[24rem] text-[0.95rem] leading-relaxed text-ink/65">{{ t('dastur.lead') }}</p>

        <div class="dx-panel mt-10 max-w-[25rem] rounded-[1.75rem] p-6">
          <!-- mehmonlar -->
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold tracking-[0.16em] text-ink/55 uppercase">{{ t('dastur.guests') }}</span>
            <div class="dx-count flex items-center gap-1">
              <button type="button" class="dx-step" :aria-label="`${t('dastur.guests')} −1`" data-cursor="link" @click="setGuests(guests - 1)">
                <UIcon name="i-lucide-minus" class="size-4" />
              </button>
              <span class="w-[5.5rem] overflow-hidden text-center font-serif text-2xl tabular-nums" aria-live="polite">
                <span class="dx-count-n inline-block">{{ t('dastur.guestsN', { n: guests }) }}</span>
              </span>
              <button type="button" class="dx-step" :aria-label="`${t('dastur.guests')} +1`" data-cursor="link" @click="setGuests(guests + 1)">
                <UIcon name="i-lucide-plus" class="size-4" />
              </button>
            </div>
          </div>

          <!-- porsiya o'lchagichi -->
          <div class="mt-6">
            <div class="dx-meter" :class="`is-${status}`" :style="{ '--fill': fill }">
              <span class="dx-meter-bar" />
              <span v-for="n in guests" :key="n" class="dx-meter-tick" :style="{ left: `${(n / guests) * 100}%` }" />
            </div>
            <div class="mt-3 flex items-center justify-between text-sm">
              <Transition name="dx-swap" mode="out-in">
                <span :key="status + portions" class="dx-status font-medium" :class="`is-${status}`" aria-live="polite">
                  <template v-if="status === 'empty'">{{ t('dastur.empty') }}</template>
                  <template v-else-if="status === 'need'">{{ t('dastur.need', { n: guests - portions }) }}</template>
                  <template v-else>{{ t(`dastur.${status}`) }}</template>
                </span>
              </Transition>
              <span class="text-ink/50 tabular-nums">{{ t('dastur.portions', { n: portions }) }}</span>
            </div>
          </div>

          <div class="mt-6 flex items-end justify-between border-t border-ink/10 pt-5">
            <div>
              <p class="text-xs tracking-[0.16em] text-ink/50 uppercase">{{ t('dastur.total') }}</p>
              <p class="mt-1 font-serif text-3xl tabular-nums">{{ formatPrice(shownTotal, lang) }}</p>
            </div>
            <div class="text-right">
              <p class="text-xs tracking-[0.16em] text-ink/50 uppercase">{{ t('dastur.perGuest') }}</p>
              <p class="mt-1 font-serif text-lg text-ink/70 italic tabular-nums">{{ formatPrice(Math.round(shownTotal / guests), lang) }}</p>
            </div>
          </div>

          <div class="mt-6 flex flex-wrap items-center gap-3">
            <RButton
              :label="done ? t('dastur.done') : t('dastur.ready')"
              variant="wine"
              :icon="done ? 'i-lucide-check' : 'i-lucide-shopping-bag'"
              :arrow="false"
              :class="{ 'pointer-events-none opacity-40': !placed.length && !done }"
              :aria-disabled="!placed.length"
              @click="checkout"
            />
            <button v-if="placed.length" type="button" class="dx-clear" data-cursor="link" @click="clear">
              <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
              {{ t('dastur.clear') }}
            </button>
          </div>
        </div>
      </div>

      <!-- dasturxon -->
      <div>
        <div class="dx-stage">
          <div class="dx-plane">
            <span class="dx-cloth-shadow" aria-hidden="true" />
            <div ref="cloth" class="dx-cloth" :class="{ 'is-over': over }" :style="{ '--g': guests }">
              <span class="dx-border" aria-hidden="true" />
              <!-- mehmonlar o'rni -->
              <span
                v-for="n in MAX_GUESTS"
                :key="`s${n}`"
                class="dx-seat"
                :class="{ 'is-on': ready && n <= guests }"
                :style="{ ...seat(n - 1, guests), transitionDelay: `${(n - 1) * 0.035}s` }"
                aria-hidden="true"
              />
              <!-- bezak: non va choynak (buyurtmaga kirmaydi) -->
              <span class="dx-deco dx-non" aria-hidden="true" />
              <span class="dx-deco dx-tea" aria-hidden="true"><span /></span>

              <TransitionGroup :css="false" @enter="onEnter" @leave="onLeave">
                <button
                  v-for="(p, i) in placed"
                  :key="p.slug"
                  type="button"
                  class="dx-plate"
                  :data-plate="p.slug"
                  :style="{ left: `${slotOf(i)[0]}%`, top: `${slotOf(i)[1]}%` }"
                  :aria-label="`${dishName(p.slug)} × ${p.qty}. ${t('dastur.remove')}`"
                  data-cursor="link"
                  @click="takeOne(p.slug)"
                >
                  <span class="dx-plate-shadow" />
                  <span class="dx-ripple" />
                  <span class="dx-plate-stand">
                    <img class="dx-plate-img" :src="dishImage(p.slug, true)" alt="" draggable="false" />
                    <span class="dx-badge">×{{ p.qty }}</span>
                  </span>
                </button>
              </TransitionGroup>

              <p v-if="!placed.length" class="dx-empty">{{ done ? t('dastur.done') : t('dastur.drag') }}</p>
            </div>
          </div>
        </div>

        <!-- taomlar qatori -->
        <p class="dx-hint mt-4 flex items-center justify-center gap-2 text-xs text-ink/45">
          <UIcon name="i-lucide-hand" class="size-3.5" />
          {{ t('dastur.drag') }}
        </p>
        <ul class="dx-rail mt-6" role="list">
          <li v-for="d in dishes" :key="d.id">
            <div
              class="dx-card"
              role="button"
              tabindex="0"
              :aria-label="`${pickText(d.name, lang)} — ${t('dastur.add')}`"
              data-cursor="link"
              @pointerdown="down($event, d.slug)"
              @pointermove="move"
              @pointerup="up"
              @pointercancel="cancel"
              @keydown="cardKey($event, d.slug)"
            >
              <span class="dx-card-in">
                <img :src="dishImage(d.slug, true)" :alt="pickText(d.name, lang)" draggable="false" />
                <span class="mt-2 block truncate text-sm font-semibold">{{ pickText(d.name, lang) }}</span>
                <span class="block text-xs text-ink/55 tabular-nums">{{ formatPrice(d.price, lang) }}</span>
                <span v-if="placed.find((p) => p.slug === d.slug)" class="dx-card-n">{{ placed.find((p) => p.slug === d.slug)!.qty }}</span>
              </span>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dx-panel {
  background: rgb(255 252 246 / 0.62);
  backdrop-filter: blur(18px) saturate(1.4);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.8),
    0 0 0 1px rgb(59 30 22 / 0.07),
    0 30px 60px -30px rgb(59 30 22 / 0.3);
}
.dx-step {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 999px;
  background: rgb(59 30 22 / 0.06);
  transition: background 0.4s var(--ease-out-expo), scale 0.4s var(--ease-out-expo);
}
.dx-step:hover {
  background: rgb(59 30 22 / 0.12);
}
.dx-step:active {
  scale: 0.88;
}

/* porsiya o'lchagichi: har mehmonga bitta bo'linma */
.dx-meter {
  --fill: 0;
  --c: #b4573c;
  position: relative;
  height: 0.5rem;
  border-radius: 999px;
  background: rgb(59 30 22 / 0.08);
  overflow: hidden;
}
.dx-meter.is-enough {
  --c: #5f8a4a;
}
.dx-meter.is-plenty {
  --c: #c69a3e;
}
.dx-meter-bar {
  position: absolute;
  inset: 0;
  transform-origin: left;
  scale: var(--fill) 1;
  border-radius: inherit;
  background: linear-gradient(90deg, color-mix(in srgb, var(--c) 70%, #fff), var(--c));
  transition: scale 0.9s var(--ease-out-expo), background 0.6s;
}
.dx-meter-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
  background: var(--color-cream);
}
.dx-meter-tick:last-child {
  display: none;
}
.dx-status.is-need {
  color: #a24a30;
}
.dx-status.is-enough {
  color: #4c7439;
}
.dx-status.is-plenty {
  color: #9c7426;
}
.dx-swap-enter-active,
.dx-swap-leave-active {
  transition: opacity 0.35s var(--ease-out-expo), translate 0.35s var(--ease-out-expo), filter 0.35s;
}
.dx-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
  filter: blur(4px);
}
.dx-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
  filter: blur(4px);
}
.dx-clear {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.6rem 0.9rem;
  border-radius: 999px;
  font-size: 0.8rem;
  color: rgb(59 30 22 / 0.6);
  transition: color 0.3s, background 0.3s;
}
.dx-clear:hover {
  color: var(--color-ink);
  background: rgb(59 30 22 / 0.06);
}
.dx-clear:hover :deep(span) {
  rotate: -200deg;
  transition: rotate 0.6s var(--ease-out-expo);
}

/* ── 3D sahna ─────────────────────────────────────────────── */
.dx-stage {
  perspective: 1400px;
  perspective-origin: 50% 20%;
  height: clamp(20rem, 38vw, 30rem);
  display: grid;
  place-items: center;
}
.dx-plane {
  position: relative;
  transform-style: preserve-3d;
  will-change: transform;
}
.dx-cloth {
  --g: 4;
  position: relative;
  width: calc(min(46rem, 86vw) * (0.62 + var(--g) * 0.032));
  max-width: min(46rem, 86vw, 100%);
  aspect-ratio: 1.7;
  border-radius: 1.2rem;
  transform-origin: 50% 0;
  transform-style: preserve-3d;
  transition: width 0.9s var(--ease-out-expo), box-shadow 0.4s;
  /* to'q qizil atlas + oltin hoshiya + mayda ikat naqshi */
  background:
    radial-gradient(ellipse at 50% 40%, rgb(255 220 190 / 0.16), transparent 65%),
    repeating-linear-gradient(90deg, rgb(255 255 255 / 0.025) 0 2px, transparent 2px 14px),
    repeating-linear-gradient(0deg, rgb(0 0 0 / 0.03) 0 1px, transparent 1px 9px),
    linear-gradient(160deg, #8e2a22, #6d1d18 55%, #5a1713);
  box-shadow: inset 0 0 0 1px rgb(255 220 170 / 0.15), inset 0 -20px 40px rgb(0 0 0 / 0.25);
}
.dx-cloth.is-over {
  box-shadow: inset 0 0 0 2px rgb(232 201 140 / 0.9), inset 0 0 60px rgb(232 201 140 / 0.3);
}
.dx-border {
  position: absolute;
  inset: 4.5%;
  border-radius: 0.8rem;
  pointer-events: none;
  border: 2px solid transparent;
  background:
    repeating-linear-gradient(45deg, #e3bd78 0 4px, transparent 4px 12px) border-box;
  mask:
    linear-gradient(#000 0 0) padding-box exclude,
    linear-gradient(#000 0 0) border-box;
  opacity: 0.7;
}
.dx-cloth-shadow {
  position: absolute;
  inset: 4% -2% -6%;
  border-radius: 2rem;
  background: rgb(59 30 22 / 0.35);
  filter: blur(30px);
  transform: translateZ(-30px);
}
.dx-seat {
  position: absolute;
  width: 9%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(circle, #fbf6ee 52%, #e9dfd0 54%, #f6efe3 66%, #d8ccba 68%);
  box-shadow: 0 6px 10px rgb(0 0 0 / 0.3);
  scale: 0;
  opacity: 0;
  transition:
    left 0.9s var(--ease-out-expo),
    top 0.9s var(--ease-out-expo),
    scale 0.7s cubic-bezier(0.34, 1.56, 0.64, 1),
    opacity 0.4s;
}
.dx-seat.is-on {
  scale: 1;
  opacity: 1;
}
.dx-non {
  position: absolute;
  left: 50%;
  top: 22%;
  width: 11%;
  aspect-ratio: 1;
  margin: -5.5% 0 0 -5.5%;
  border-radius: 50%;
  background:
    radial-gradient(circle, transparent 30%, rgb(90 45 15 / 0.35) 31% 33%, transparent 34%),
    repeating-conic-gradient(from 0deg, rgb(90 45 15 / 0.25) 0 3deg, transparent 3deg 30deg),
    radial-gradient(circle at 45% 40%, #e9b770, #c47f37 60%, #8f5420);
  box-shadow: 0 8px 12px rgb(0 0 0 / 0.35);
}
.dx-tea {
  position: absolute;
  right: 9%;
  top: 20%;
  width: 6%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff, #dfe8f0 50%, #8fa6bd);
  box-shadow: 0 6px 10px rgb(0 0 0 / 0.3);
}
.dx-tea > span {
  position: absolute;
  inset: 30%;
  border-radius: 50%;
  background: radial-gradient(circle, #2457a6, #173a72);
}
.dx-empty {
  position: absolute;
  left: 50%;
  top: 58%;
  translate: -50% -50%;
  width: 70%;
  text-align: center;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: clamp(1rem, 1.6vw, 1.35rem);
  color: rgb(251 246 238 / 0.55);
  pointer-events: none;
}

/* likopcha dasturxonga yotqizilgan, rasm esa tomoshabinga qarab "tik turadi" */
.dx-plate {
  position: absolute;
  width: 22%;
  aspect-ratio: 1;
  translate: -50% -50%;
  transform-style: preserve-3d;
  transition: left 0.8s var(--ease-out-expo), top 0.8s var(--ease-out-expo);
}
.dx-plate-shadow {
  position: absolute;
  inset: 22% 10% 8%;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.5);
  filter: blur(10px);
}
.dx-ripple {
  position: absolute;
  inset: 10%;
  border-radius: 50%;
  border: 2px solid rgb(232 201 140 / 0.8);
  opacity: 0;
}
.dx-plate-stand {
  position: absolute;
  inset: 0;
  transform-origin: 50% 85%;
  transform: rotateX(-54deg) translateY(-18%);
  transform-style: preserve-3d;
}
.dx-plate-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 10px 10px rgb(0 0 0 / 0.3));
}
.dx-plate-stand {
  transition: scale 0.5s var(--ease-out-expo);
}
.dx-plate:hover .dx-plate-stand {
  scale: 1.06;
}
.dx-plate:focus-visible {
  outline: 2px solid #e8c98c;
  outline-offset: 4px;
  border-radius: 50%;
}
.dx-badge {
  position: absolute;
  right: 4%;
  top: 6%;
  min-width: 1.9rem;
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--color-ink);
  background: rgb(251 246 238 / 0.85);
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.25);
  font-variant-numeric: tabular-nums;
}

/* taomlar qatori */
.dx-rail {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
  gap: 0.9rem;
}
.dx-card {
  position: relative;
  display: block;
  touch-action: none;
  user-select: none;
  cursor: grab;
  outline: none;
}
.dx-card-in {
  position: relative;
  display: block;
  padding: 0.9rem 0.9rem 1rem;
  border-radius: 1.4rem;
  background: rgb(255 252 246 / 0.7);
  box-shadow: 0 0 0 1px rgb(59 30 22 / 0.07), 0 14px 30px -18px rgb(59 30 22 / 0.35);
  transition:
    translate 0.6s var(--ease-out-expo),
    box-shadow 0.6s var(--ease-out-expo),
    opacity 0.3s;
}
.dx-card:hover .dx-card-in,
.dx-card:focus-visible .dx-card-in {
  translate: 0 -6px;
  box-shadow: 0 0 0 1px rgb(59 30 22 / 0.1), 0 24px 40px -18px rgb(59 30 22 / 0.45);
}
.dx-card:focus-visible .dx-card-in {
  box-shadow: 0 0 0 2px var(--color-wine), 0 24px 40px -18px rgb(59 30 22 / 0.45);
}
.dx-card.is-lifted .dx-card-in {
  opacity: 0.35;
}
.dx-card img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  pointer-events: none;
  transition: rotate 0.8s var(--ease-out-expo), scale 0.8s var(--ease-out-expo);
}
.dx-card:hover img {
  rotate: -12deg;
  scale: 1.06;
}
.dx-card-n {
  position: absolute;
  right: 0.6rem;
  top: 0.6rem;
  display: grid;
  place-items: center;
  min-width: 1.5rem;
  height: 1.5rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--color-cream);
  background: var(--color-wine);
}
@media (max-width: 767px) {
  .dx-stage {
    height: 15rem;
  }
  .dx-cloth {
    width: 100%;
    max-width: 100%;
  }
  .dx-rail {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.6rem;
  }
  .dx-card-in {
    padding: 0.6rem 0.6rem 0.75rem;
  }
  .dx-plate {
    width: 26%;
  }
}
</style>
