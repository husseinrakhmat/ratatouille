<script setup lang="ts">
/**
 * Buyurtma berish (/checkout).
 *  Chapda — to'rt qadamli shisha forma. Chetidagi oltin ip qadamlar to'ldirilgani sari
 *  pastga "tikiladi". Qanday olish kartalari ostida yorug'lik sirpanadi, manzil maydoni
 *  faqat yetkazib berishda ochiladi, vaqt oraliqlari kunlar bo'yicha oqib almashadi.
 *  O'ngda — yopishqoq chek: server narxni hisoblaydi (sayt narx yubormaydi), raqamlar
 *  yangi qiymatga sanab boradi, yetkazib berish minimumi oltin chiziq bilan ko'rinadi.
 *  Yuborilgach — CheckoutFinale: likopchalar chekdan uchib dasturxonga yig'iladi.
 */
import type { MenuItem, OrderQuote, OrderType } from '@ratatouille/shared';
import { canOrderNow, orderSlots } from '@ratatouille/shared';
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';
import type { FinalePlate } from '~/components/checkout/CheckoutFinale.vue';

const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const localePath = useLocalePath();
const { public: config } = useRuntimeConfig();
useSeoMeta({
  title: () => `${t('checkout.eyebrow')} — Ratatouille`,
  description: () => t('checkout.seoDesc'),
  robots: 'noindex',
});

const cart = useCart();
const { data: menu } = await useMenu();
const byId = computed(() => {
  const m = new Map<string, MenuItem>();
  for (const c of menu.value ?? []) for (const i of c.items) m.set(i.id, i);
  return m;
});

// ── Forma holati ─────────────────────────────────────────────────
const ready = ref(false);
const settings = useSettings();
const ord = computed(() => settings.value.ordering);
const typeOn = (id: OrderType) => (id === 'pickup' ? ord.value.pickup : id === 'delivery' ? ord.value.delivery : true);
const type = ref<OrderType>('pickup');
const name = ref('');
const phone = ref(''); // faqat 9 ta raqam
const address = ref('');
const note = ref('');
const touched = reactive({ name: false, phone: false, address: false });

const TYPES: { id: OrderType; icon: string; label: string; hint: string }[] = [
  { id: 'pickup', icon: 'i-lucide-shopping-bag', label: 'checkout.pickup', hint: 'checkout.pickupHint' },
  { id: 'delivery', icon: 'i-lucide-bike', label: 'checkout.delivery', hint: 'checkout.deliveryHint' },
  { id: 'dine_in', icon: 'i-lucide-utensils-crossed', label: 'checkout.dineIn', hint: 'checkout.dineInHint' },
];

const phoneView = computed(() => {
  const d = phone.value;
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
});
function onPhone(e: Event) {
  const el = e.target as HTMLInputElement;
  phone.value = el.value.replace(/\D/g, '').replace(/^998/, '').slice(0, 9);
  el.value = phoneView.value;
}

const errors = computed(() => ({
  name: name.value.trim().length < 2 ? t('checkout.errName') : '',
  phone: phone.value.length !== 9 ? t('checkout.errPhone') : '',
  address: type.value === 'delivery' && address.value.trim().length < 5 ? t('checkout.errAddress') : '',
}));
const shownErr = (k: keyof typeof touched) => (touched[k] ? errors.value[k] : '');
const contactOk = computed(() => !errors.value.name && !errors.value.phone && !errors.value.address);

// ── Vaqt ─────────────────────────────────────────────────────────
const now = ref(Date.now());
const slots = computed(() => orderSlots(settings.value, now.value));
const isOpen = computed(() => canOrderNow(settings.value, now.value));
const days = computed(() => (['today', 'tomorrow'] as const).filter((d) => slots.value.some((s) => s.day === d)));
const day = ref<'today' | 'tomorrow'>('today');
const when = ref<string>('asap');
const daySlots = computed(() => slots.value.filter((s) => s.day === day.value));

// ── Chek: server narxi ───────────────────────────────────────────
const quote = ref<OrderQuote | null>(null);
const removedCount = ref(0);
const rows = computed(() =>
  cart.lines.value.map((l) => {
    const it = byId.value.get(l.id);
    const q = quote.value?.lines.find((x) => x.menuItemId === l.id);
    return {
      id: l.id,
      qty: l.qty,
      name: it ? pickText(it.name, lang.value) : q ? pickText(q.name, lang.value) : l.slug,
      src: it ? menuImage(it, true) : null,
      price: q?.unitPrice ?? it?.price ?? l.price,
    };
  }),
);
const subtotal = computed(() => rows.value.reduce((n, r) => n + r.price * r.qty, 0));
const fee = computed(() => (type.value === 'delivery' ? ord.value.deliveryFee : 0));
const total = computed(() => subtotal.value + fee.value);
const short = computed(() => (type.value === 'delivery' ? Math.max(0, ord.value.minDelivery - subtotal.value) : 0));
const minPct = computed(() => (ord.value.minDelivery ? Math.min(1, subtotal.value / ord.value.minDelivery) : 1));
// Sozlamada o'chirilgan usul tanlangan bo'lib qolmasin
watch(() => [ord.value.pickup, ord.value.delivery], () => {
  if (!typeOn(type.value)) type.value = (['pickup', 'delivery', 'dine_in'] as const).find(typeOn) ?? 'dine_in';
}, { immediate: true });

let quoteTimer: ReturnType<typeof setTimeout> | undefined;
async function fetchQuote() {
  const items = cart.lines.value.map((l) => ({ menuItemId: l.id, quantity: Math.min(50, l.qty) }));
  if (!items.length) return;
  try {
    const q = await $fetch<OrderQuote>('/orders/quote', { baseURL: config.apiUrl, method: 'POST', body: { type: type.value, items } });
    quote.value = q;
    if (q.unavailable.length) {
      removedCount.value = q.unavailable.length;
      for (const id of q.unavailable) cart.setQty(id, 0);
    }
  } catch {
    /* narxni mahalliy menyudan ko'rsatib turamiz; yuborishda server baribir tekshiradi */
  }
}
watch([() => JSON.stringify(cart.lines.value), type], () => {
  if (!ready.value) return;
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(fetchQuote, 350);
});

// Raqamlar yangi qiymatga sanab boradi
const shown = reactive({ subtotal: 0, fee: 0, total: 0 });
function roll(key: keyof typeof shown, v: number) {
  if (!import.meta.client || !ready.value) return void (shown[key] = v);
  const { gsap, reduced } = useMotion();
  const o = { v: shown[key] };
  gsap.to(o, { v, duration: reduced ? 0 : 0.9, ease: 'expo.out', overwrite: true, onUpdate: () => (shown[key] = Math.round(o.v)) });
}
watch(subtotal, (v) => roll('subtotal', v));
watch(fee, (v) => roll('fee', v));
watch(total, (v) => roll('total', v));

// ── Qadamlar ipi ─────────────────────────────────────────────────
const progress = computed(() => {
  let n = 1; // qanday olish doim tanlangan
  if (contactOk.value) n++;
  if (when.value) n++;
  if (contactOk.value && when.value) n++;
  return n / 4;
});

// ── Harakatlar ───────────────────────────────────────────────────
const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string, el: ParentNode | undefined = root.value) => (el ? [...el.querySelectorAll<HTMLElement>(s)] : []);

function placeGlide(instant = false) {
  if (!motion || !root.value) return;
  const card = root.value.querySelector<HTMLElement>(`.tcard[data-type="${type.value}"]`);
  const glide = root.value.querySelector<HTMLElement>('.t-glide');
  if (!card || !glide) return;
  motion.gsap.to(glide, { x: card.offsetLeft, width: card.offsetWidth, height: card.offsetHeight, duration: instant || motion.reduced ? 0 : 0.85, ease: 'expo.out' });
}
function pickType(id: OrderType, e: MouseEvent) {
  if (type.value === id) return;
  if (!typeOn(id)) return shake((e.currentTarget as HTMLElement) ?? null);
  type.value = id;
  nextTick(() => placeGlide());
  if (!motion || motion.reduced) return;
  const ico = (e.currentTarget as HTMLElement).querySelector('.t-ico');
  motion.gsap.fromTo(ico, { rotation: -14, scale: 0.8 }, { rotation: 0, scale: 1, duration: 0.9, ease: 'elastic.out(1, 0.45)' });
}

/** Manzil maydoni balandligi bilan ochiladi va yopiladi — sahifa sakramaydi. */
function addrEnter(el: Element, done: () => void) {
  if (!motion || motion.reduced) return done();
  const h = (el as HTMLElement).scrollHeight;
  motion.gsap.timeline({ onComplete: done })
    .fromTo(el, { height: 0, opacity: 0 }, { height: h, opacity: 1, duration: 0.7, ease: 'expo.out', clearProps: 'height' })
    .fromTo(el.querySelector('.field'), { y: -14, filter: 'blur(6px)' }, { y: 0, filter: 'blur(0px)', duration: 0.7, ease: 'expo.out', clearProps: 'filter' }, 0.05);
}
function addrLeave(el: Element, done: () => void) {
  if (!motion || motion.reduced) return done();
  motion.gsap.to(el, { height: 0, opacity: 0, duration: 0.45, ease: 'expo.inOut', onComplete: done });
}

function pickDay(d: 'today' | 'tomorrow') {
  if (day.value === d) return;
  const dir = d === 'tomorrow' ? 1 : -1;
  const chips = q('.slot-chip');
  if (!motion || motion.reduced) return void (day.value = d);
  motion.gsap.to(chips, {
    x: -30 * dir,
    opacity: 0,
    stagger: 0.012,
    duration: 0.22,
    ease: 'power2.in',
    onComplete: () => {
      day.value = d;
      nextTick(() => motion!.gsap.fromTo(q('.slot-chip'), { x: 34 * dir, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.014, duration: 0.6, ease: 'expo.out' }));
    },
  });
}
function pickWhen(v: string, e?: MouseEvent) {
  when.value = v;
  if (!e || !motion || motion.reduced) return;
  motion.gsap.fromTo(e.currentTarget, { scale: 0.92 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.5)' });
}

function bump(e: MouseEvent) {
  if (!motion || motion.reduced) return;
  const row = (e.currentTarget as HTMLElement).closest('.rc-line');
  motion.gsap.fromTo(row?.querySelector('.rc-thumb') ?? null, { rotation: -25 }, { rotation: 0, duration: 0.9, ease: 'expo.out' });
}
function onRowLeave(el: Element, done: () => void) {
  if (!motion || motion.reduced) return done();
  const h = (el as HTMLElement).offsetHeight;
  motion.gsap.timeline({ onComplete: done })
    .to(el, { x: 60, opacity: 0, duration: 0.32, ease: 'power2.in' })
    .fromTo(el, { height: h }, { height: 0, paddingTop: 0, paddingBottom: 0, duration: 0.4, ease: 'expo.inOut' });
}

// ── Yuborish ─────────────────────────────────────────────────────
const sending = ref(false);
const serverError = ref('');
const done = ref<{ code: string; number: number; plates: FinalePlate[] } | null>(null);

function shake(el: Element | null) {
  if (!el || !motion || motion.reduced) return;
  motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -10, 9, -7, 5, -2, 0] }, duration: 0.55, ease: 'none' });
}

async function submit() {
  if (sending.value) return;
  touched.name = touched.phone = touched.address = true;
  serverError.value = '';
  if (!contactOk.value) {
    await nextTick();
    const bad = root.value?.querySelector<HTMLElement>('.field.has-err');
    if (bad) {
      motion?.lenis.scrollTo(bad, { offset: -200, duration: 1.1 });
      shake(bad);
      bad.querySelector<HTMLInputElement>('input, textarea')?.focus({ preventScroll: true });
    }
    return;
  }
  if (ord.value.paused) return shake(root.value?.querySelector('.co-paused') ?? null);
  if (!typeOn(type.value)) return shake(root.value?.querySelector('.tcard.is-on') ?? null);
  if (short.value > 0) return shake(root.value?.querySelector('.rc-min') ?? null);

  sending.value = true;
  try {
    const res = await $fetch<{ code: string; number: number }>('/orders', {
      baseURL: config.apiUrl,
      method: 'POST',
      body: {
        type: type.value,
        customerName: name.value.trim(),
        phone: `+998${phone.value}`,
        address: type.value === 'delivery' ? address.value.trim() : undefined,
        note: note.value.trim() || undefined,
        scheduledFor: when.value === 'asap' ? undefined : when.value,
        items: cart.lines.value.map((l) => ({ menuItemId: l.id, quantity: Math.min(50, l.qty) })),
      },
    });
    // Likopchalar chekdagi o'z joyidan uchib chiqadi — joylarini hozir o'lchab olamiz
    const thumbs = q('.rc-thumb');
    const plates: FinalePlate[] = rows.value.map((r, i) => ({ key: r.id, src: r.src, name: r.name, qty: r.qty, from: thumbs[i]?.getBoundingClientRect() ?? null }));
    motion?.lenis.stop();
    done.value = { code: res.code, number: res.number, plates };
    cart.clear();
  } catch {
    serverError.value = t('checkout.errServer');
    shake(root.value?.querySelector('.submit') ?? null);
  } finally {
    sending.value = false;
  }
}

function track() {
  if (!done.value) return;
  motion?.lenis.start();
  navigateTo(localePath(`/order/${done.value.code}`));
}

// ── Kirish ───────────────────────────────────────────────────────
let ctx: ReturnType<typeof import('gsap').gsap.context> | undefined;
let clock: ReturnType<typeof setInterval> | undefined;

function entrance() {
  if (!motion || !root.value) return;
  const { gsap, reduced } = motion;
  ctx = gsap.context(() => {
    const d = reduced ? 0.01 : 1;
    gsap.set(q('[data-reveal]'), { opacity: 1 });
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .fromTo(q('.co-eyebrow-line'), { scaleX: 0 }, { scaleX: 1, duration: 1.2 * d, ease: 'expo.inOut' }, 0)
      .fromTo(q('.co-eyebrow-text'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.3em', opacity: 1, duration: 1.3 * d }, 0.1)
      .fromTo(q('.co-title .split-char'), { yPercent: 118, rotationX: -80, opacity: 0, transformOrigin: '50% 100%' }, { yPercent: 0, rotationX: 0, opacity: 1, stagger: 0.022, duration: 1.3 * d }, 0.15)
      .fromTo(q('.co-lead'), { y: 18, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1 * d, clearProps: 'filter' }, 0.6)
      .fromTo(q('.thread-track'), { scaleY: 0 }, { scaleY: 1, duration: 1.6 * d, ease: 'expo.inOut' }, 0.5)
      .fromTo(q('.step'), { y: 60, opacity: 0, rotationX: -14, transformPerspective: 1200, transformOrigin: '50% 0%' }, { y: 0, opacity: 1, rotationX: 0, stagger: 0.12, duration: 1.3 * d, clearProps: 'transform' }, 0.55)
      .fromTo(q('.step-num'), { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, stagger: 0.12, duration: 1 * d, ease: 'back.out(2)' }, 0.75)
      .fromTo(q('.tcard'), { y: 26, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, stagger: 0.07, duration: 1 * d }, 0.85)
      .add(() => placeGlide(true), 0.85)
      .fromTo(q('.t-glide'), { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.9 * d }, 1.15)
      .fromTo(q('.receipt'), { y: 80, opacity: 0, rotation: 2.5, transformOrigin: '50% 0%' }, { y: 0, opacity: 1, rotation: 0, duration: 1.5 * d }, 0.45)
      .fromTo(q('.receipt [data-r]'), { y: 14, opacity: 0, filter: 'blur(5px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.05, duration: 0.8 * d, clearProps: 'filter' }, 0.8)
      .fromTo(q('.rc-thumb'), { rotation: -140, scale: 0.6 }, { rotation: 0, scale: 1, stagger: 0.06, duration: 1.3 * d }, 0.85);
    if (!reduced) {
      // Chek sichqonchaga qarab juda ozgina egiladi — qog'oz stolda yotgandek
      const rc = q('.receipt')[0];
      if (!rc) return;
      const rx = gsap.quickTo(rc, 'rotationY', { duration: 1, ease: 'power3.out' });
      const ry = gsap.quickTo(rc, 'rotationX', { duration: 1, ease: 'power3.out' });
      rc.addEventListener('pointermove', (e) => {
        const b = rc.getBoundingClientRect();
        rx(((e.clientX - b.left) / b.width - 0.5) * 6);
        ry(-((e.clientY - b.top) / b.height - 0.5) * 4);
      });
      rc.addEventListener('pointerleave', () => {
        rx(0);
        ry(0);
      });
    }
  }, root.value);
}

const tone = useHeaderTone();
const title = useHeaderTitle();
const chapter = useStoryChapter();
onMounted(async () => {
  tone.value = 'dark';
  title.value = '';
  chapter.value = 3;
  motion = useMotion();
  if (!isOpen.value) when.value = slots.value[0]?.iso ?? '';
  day.value = days.value[0] ?? 'today';
  shown.subtotal = subtotal.value;
  shown.fee = fee.value;
  shown.total = total.value;
  ready.value = true;
  clock = setInterval(() => (now.value = Date.now()), 60_000);
  fetchQuote();
  await nextTick();
  onIntroDone(entrance);
  addEventListener('resize', onResize);
});
const onResize = () => placeGlide(true);
onBeforeUnmount(() => {
  ctx?.revert();
  clearTimeout(quoteTimer);
  clearInterval(clock);
  removeEventListener('resize', onResize);
  motion?.lenis.start();
});
</script>

<template>
  <main ref="root" class="co-page relative min-h-svh overflow-x-clip text-ink">
    <div v-if="ready && (rows.length || done)" class="mx-auto grid max-w-[1320px] gap-12 px-6 pt-36 pb-28 md:px-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16 xl:grid-cols-[minmax(0,1fr)_27rem]">
      <!-- ── Forma ─────────────────────────────────────────── -->
      <div>
        <p class="flex items-center gap-4" data-reveal>
          <span class="co-eyebrow-line h-px w-14 origin-left bg-wine/60" />
          <span class="co-eyebrow-text text-[0.72rem] font-semibold tracking-[0.3em] text-wine uppercase">{{ t('checkout.eyebrow') }}</span>
        </p>
        <SplitText :text="t('checkout.title')" tag="h1" chars class="co-title mt-6 block font-serif text-[clamp(3rem,5.6vw,5.8rem)] leading-[0.92] font-medium text-ink [perspective:800px]" data-reveal />
        <p class="co-lead mt-5 max-w-[30rem] text-[1.05rem] leading-relaxed text-ink/65" data-reveal>{{ t('checkout.lead') }}</p>

        <Transition name="paused">
          <p v-if="ord.paused" class="co-paused mt-8" role="status"><span class="co-paused-ic"><UIcon name="i-lucide-flame-kindling" class="size-4" /></span>{{ t('hours.paused') }}</p>
        </Transition>
        <form class="relative mt-14 pl-14" novalidate @submit.prevent="submit">
          <!-- Oltin ip: qadamlar to'lgani sari pastga tikiladi -->
          <span class="thread-track" aria-hidden="true"><span class="thread-fill" :style="{ transform: `scaleY(${progress})` }" /></span>

          <!-- 1. Qanday olasiz -->
          <section class="step" data-reveal>
            <span class="step-num">1</span>
            <h2 class="step-title">{{ t('checkout.step1') }}</h2>
            <div class="relative mt-5 grid grid-cols-3 gap-3" role="radiogroup" :aria-label="t('checkout.step1')">
              <span class="t-glide" aria-hidden="true" />
              <button
                v-for="tp in TYPES"
                :key="tp.id"
                type="button"
                role="radio"
                class="tcard"
                :class="{ 'is-on': type === tp.id, 'is-off': !typeOn(tp.id) }"
                :aria-disabled="!typeOn(tp.id)"
                :data-type="tp.id"
                :aria-checked="type === tp.id"
                data-cursor="link"
                @click="pickType(tp.id, $event)"
              >
                <span class="t-ico"><UIcon :name="tp.icon" class="size-5" /></span>
                <span class="mt-5 block font-serif text-[1.45rem] leading-tight">{{ t(tp.label) }}</span>
                <span class="mt-1 block text-[0.78rem] leading-snug opacity-65">{{ typeOn(tp.id) ? t(tp.hint, { fee: formatPrice(ord.deliveryFee, lang) }) : t('hours.typeOff') }}</span>
                <span class="t-check" aria-hidden="true"><UIcon name="i-lucide-check" class="size-3" /></span>
              </button>
            </div>
          </section>

          <!-- 2. Kim uchun -->
          <section class="step" data-reveal>
            <span class="step-num" :class="{ 'is-done': contactOk }">2</span>
            <h2 class="step-title">{{ t('checkout.step2') }}</h2>
            <div class="mt-5 grid gap-3 md:grid-cols-2">
              <label class="field" :class="{ 'has-err': shownErr('name'), 'has-val': name }">
                <span class="field-label">{{ t('checkout.name') }}</span>
                <input v-model="name" type="text" autocomplete="given-name" maxlength="80" :aria-invalid="!!shownErr('name')" @blur="touched.name = true" />
                <Transition name="err"><span v-if="shownErr('name')" class="field-err">{{ shownErr('name') }}</span></Transition>
              </label>
              <label class="field field-phone" :class="{ 'has-err': shownErr('phone'), 'has-val': true }">
                <span class="field-label">{{ t('checkout.phone') }}</span>
                <span class="flex items-center">
                  <span class="cc">+998</span>
                  <input :value="phoneView" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="90 123 45 67" :aria-invalid="!!shownErr('phone')" @input="onPhone" @blur="touched.phone = true" />
                </span>
                <span class="phone-dots" aria-hidden="true"><span v-for="i in 9" :key="i" :class="{ on: phone.length >= i }" /></span>
                <Transition name="err"><span v-if="shownErr('phone')" class="field-err">{{ shownErr('phone') }}</span></Transition>
              </label>
            </div>
            <Transition :css="false" @enter="addrEnter" @leave="addrLeave">
              <div v-if="type === 'delivery'" class="overflow-hidden">
                <label class="field mt-3" :class="{ 'has-err': shownErr('address'), 'has-val': address }">
                  <span class="field-label">{{ t('checkout.address') }}</span>
                  <input v-model="address" type="text" autocomplete="street-address" maxlength="300" :placeholder="t('checkout.addressHint')" :aria-invalid="!!shownErr('address')" @blur="touched.address = true" />
                  <Transition name="err"><span v-if="shownErr('address')" class="field-err">{{ shownErr('address') }}</span></Transition>
                </label>
              </div>
            </Transition>
          </section>

          <!-- 3. Qachon -->
          <section class="step" data-reveal>
            <span class="step-num" :class="{ 'is-done': !!when }">3</span>
            <h2 class="step-title">{{ t('checkout.step3') }}</h2>
            <button v-if="isOpen" type="button" class="asap mt-5" :class="{ 'is-on': when === 'asap' }" data-cursor="link" @click="pickWhen('asap', $event)">
              <span class="asap-pulse" aria-hidden="true" />
              <span class="font-serif text-[1.35rem]">{{ t('checkout.asap') }}</span>
              <span class="ml-auto text-sm opacity-60 tabular-nums">{{ t('checkout.asapHint', { n: ord.leadMin }) }}</span>
            </button>
            <p v-else class="mt-5 flex items-center gap-2.5 text-sm text-wine"><UIcon name="i-lucide-moon" class="size-4" />{{ t('checkout.closedNow') }}</p>

            <div class="mt-5 flex items-center gap-2">
              <button v-for="d in days" :key="d" type="button" class="day-tab" :class="{ 'is-on': day === d }" data-cursor="link" @click="pickDay(d)">{{ t(`checkout.${d}`) }}</button>
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="s in daySlots"
                :key="s.iso"
                type="button"
                class="slot-chip tabular-nums"
                :class="{ 'is-on': when === s.iso }"
                :aria-pressed="when === s.iso"
                data-cursor="link"
                @click="pickWhen(s.iso, $event)"
              >
                {{ s.label }}
              </button>
            </div>
          </section>

          <!-- 4. Izoh -->
          <section class="step" data-reveal>
            <span class="step-num" :class="{ 'is-done': contactOk && !!when }">4</span>
            <h2 class="step-title">{{ t('checkout.step4') }}</h2>
            <label class="field mt-5" :class="{ 'has-val': note }">
              <span class="field-label">{{ t('checkout.step4') }}</span>
              <textarea v-model="note" rows="3" maxlength="500" :placeholder="t('checkout.notePh')" />
              <span class="note-count tabular-nums">{{ note.length }}/500</span>
            </label>
          </section>
        </form>
      </div>

      <!-- ── Chek ──────────────────────────────────────────── -->
      <aside class="relative">
        <div class="receipt lg:sticky lg:top-28" data-reveal>
          <div class="flex items-baseline justify-between" data-r>
            <h2 class="font-serif text-[2rem] leading-none">{{ t('checkout.summary') }}</h2>
            <span class="text-xs tracking-[0.18em] text-ink/45 uppercase">{{ t('cart.items', { n: cart.count.value }) }}</span>
          </div>
          <Transition name="err">
            <p v-if="removedCount" class="mt-4 flex items-center gap-2 rounded-2xl bg-wine/8 px-3.5 py-2.5 text-xs text-wine" data-r>
              <UIcon name="i-lucide-info" class="size-4 shrink-0" />{{ t('checkout.removed', { n: removedCount }) }}
            </p>
          </Transition>

          <TransitionGroup tag="ul" :css="false" class="rc-list mt-5" data-lenis-prevent @leave="onRowLeave">
            <li v-for="r in rows" :key="r.id" class="rc-line" data-r>
              <span class="rc-thumb"><MenuPlate :src="r.src" :name="r.name" small /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-serif text-[1.15rem] leading-tight">{{ r.name }}</p>
                <p class="mt-0.5 text-xs text-ink/45 tabular-nums">{{ formatPrice(r.price, lang) }}</p>
              </div>
              <div class="mini-step">
                <button type="button" :aria-label="t('menu.less')" data-cursor="link" @click="cart.setQty(r.id, r.qty - 1)"><UIcon name="i-lucide-minus" class="size-3" /></button>
                <span class="w-5 overflow-hidden text-center text-sm font-semibold tabular-nums">
                  <Transition name="roll" mode="out-in"><span :key="r.qty" class="block">{{ r.qty }}</span></Transition>
                </span>
                <button type="button" :aria-label="t('menu.more')" data-cursor="link" @click="cart.setQty(r.id, r.qty + 1); bump($event)"><UIcon name="i-lucide-plus" class="size-3" /></button>
              </div>
            </li>
          </TransitionGroup>

          <div class="rc-perf mt-5" aria-hidden="true" data-r />

          <dl class="mt-5 grid gap-2.5 text-sm" data-r>
            <div class="flex justify-between"><dt class="text-ink/55">{{ t('checkout.subtotal') }}</dt><dd class="tabular-nums">{{ formatPrice(shown.subtotal, lang) }}</dd></div>
            <div class="flex justify-between">
              <dt class="text-ink/55">{{ t('checkout.deliveryFee') }}</dt>
              <dd class="tabular-nums">
                <Transition name="roll" mode="out-in"><span :key="fee" class="block">{{ fee ? formatPrice(shown.fee, lang) : t('checkout.free') }}</span></Transition>
              </dd>
            </div>
          </dl>

          <Transition :css="false" @enter="addrEnter" @leave="addrLeave">
            <div v-if="type === 'delivery'" class="overflow-hidden">
              <div class="rc-min mt-4" :class="{ 'is-met': !short }">
                <span class="rc-min-bar"><span :style="{ transform: `scaleX(${minPct})` }" /></span>
                <Transition name="err"><p v-if="short" class="mt-2 text-xs text-wine">{{ t('checkout.minWarn', { n: formatPrice(short, lang) }) }}</p></Transition>
              </div>
            </div>
          </Transition>

          <div class="mt-5 flex items-baseline justify-between border-t border-dashed border-ink/20 pt-5" data-r>
            <span class="text-xs tracking-[0.2em] text-ink/55 uppercase">{{ t('checkout.total') }}</span>
            <span class="font-serif text-[2.4rem] leading-none text-wine italic tabular-nums">{{ formatPrice(shown.total, lang) }}</span>
          </div>

          <button type="button" class="submit" :class="{ 'is-sending': sending }" :disabled="sending" data-cursor="link" data-r @click="submit">
            <span class="submit-sheen" aria-hidden="true" />
            <Transition name="roll" mode="out-in">
              <span v-if="!sending" key="a" class="relative flex items-center justify-center gap-3">
                {{ t('checkout.submit') }}<span class="h-4 w-px bg-cream/30" />{{ formatPrice(shown.total, lang) }}
              </span>
              <span v-else key="b" class="relative flex items-center justify-center gap-2">
                {{ t('checkout.sending') }}<span class="dots"><i /><i /><i /></span>
              </span>
            </Transition>
          </button>
          <Transition name="err"><p v-if="serverError" class="mt-3 text-center text-xs text-wine" role="alert">{{ serverError }}</p></Transition>
          <p class="mt-3 flex items-center justify-center gap-2 text-xs text-ink/50" data-r><UIcon name="i-lucide-wallet" class="size-3.5" />{{ t('checkout.payNote') }}</p>
          <NuxtLink :to="localePath('/menu')" class="mx-auto mt-2 block w-fit text-xs tracking-[0.14em] text-ink/40 uppercase underline-offset-4 hover:text-wine hover:underline" data-cursor="link" data-r>
            ← {{ t('checkout.edit') }}
          </NuxtLink>
        </div>
      </aside>
    </div>

    <!-- Bo'sh savat -->
    <div v-else-if="ready" class="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center px-6 text-center">
      <svg class="empty-plate" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" pathLength="1" />
        <circle cx="60" cy="60" r="36" pathLength="1" />
        <circle cx="60" cy="60" r="20" pathLength="1" />
      </svg>
      <h1 class="mt-8 font-serif text-5xl">{{ t('checkout.emptyTitle') }}</h1>
      <p class="mt-3 text-ink/60">{{ t('checkout.emptyText') }}</p>
      <div class="mt-8"><RButton :label="t('checkout.toMenu')" to="/menu" variant="wine" /></div>
    </div>

    <CheckoutFinale v-if="done" :plates="done.plates" :number="done.number" :code="done.code" @track="track" />
  </main>
</template>

<style scoped>
.co-page { background: radial-gradient(120% 70% at 85% 0%, rgb(255 251 244) 0%, transparent 60%), var(--color-cream); }

/* Oltin ip */
.thread-track { position: absolute; top: 0.4rem; bottom: 2rem; left: 1.05rem; width: 1px; background: rgb(42 26 23 / 0.12); transform-origin: 50% 0; }
.thread-fill { position: absolute; inset: 0; background: linear-gradient(180deg, var(--color-gold), var(--color-wine)); transform-origin: 50% 0; transition: transform 1.1s var(--ease-out-expo); }

.step { position: relative; padding-bottom: 3.25rem; }
.step-num {
  position: absolute;
  top: -0.15rem;
  left: -3.45rem;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 9999px;
  font-family: var(--font-serif);
  font-size: 1.05rem;
  font-style: italic;
  color: var(--color-wine);
  background: var(--color-cream);
  box-shadow: inset 0 0 0 1px rgb(106 26 28 / 0.25);
  transition: background-color 0.6s, color 0.6s, box-shadow 0.6s;
}
.step-num.is-done, .step:first-of-type .step-num { color: var(--color-cream); background: var(--color-wine); box-shadow: 0 0 0 5px rgb(106 26 28 / 0.08); }
.step-title { font-family: var(--font-serif); font-size: clamp(1.7rem, 2.3vw, 2.2rem); line-height: 1; }

/* Qanday olish kartalari */
.t-glide {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 1.6rem;
  background: var(--color-ink);
  box-shadow: 0 24px 50px -24px rgb(42 26 23 / 0.75);
  pointer-events: none;
}
.tcard {
  position: relative;
  z-index: 1;
  padding: 1.25rem 1.25rem 1.35rem;
  border-radius: 1.6rem;
  text-align: left;
  color: var(--color-ink);
  background: rgb(255 255 255 / 0.5);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85), 0 1px 0 rgb(42 26 23 / 0.04);
  transition: color 0.55s var(--ease-out-expo), background-color 0.55s, translate 0.5s var(--ease-out-expo);
}
.tcard:hover { translate: 0 -3px; }
.tcard.is-on { color: var(--color-cream); background: transparent; box-shadow: none; }
.t-ico { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); transition: background-color 0.5s; }
.tcard.is-on .t-ico { background: rgb(239 231 217 / 0.12); color: var(--color-gold); }
.t-check { position: absolute; top: 1rem; right: 1rem; display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 9999px; background: var(--color-gold); color: var(--color-ink); scale: 0; transition: scale 0.6s var(--ease-out-back, cubic-bezier(0.34, 1.56, 0.64, 1)); }
.tcard.is-on .t-check { scale: 1; }

/* Maydonlar */
.field {
  position: relative;
  display: block;
  padding: 0.85rem 1.15rem 0.8rem;
  border-radius: 1.25rem;
  background: rgb(255 255 255 / 0.55);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9);
  transition: box-shadow 0.4s, background-color 0.4s;
}
.field:focus-within { background: rgb(255 255 255 / 0.85); box-shadow: inset 0 0 0 1px rgb(200 155 90 / 0.7), 0 0 0 4px rgb(200 155 90 / 0.14); }
.field.has-err { box-shadow: inset 0 0 0 1px rgb(162 58 34 / 0.55), 0 0 0 4px rgb(162 58 34 / 0.08); }
.field-label { display: block; font-size: 0.66rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(42 26 23 / 0.5); }
.field input, .field textarea { width: 100%; margin-top: 0.25rem; background: transparent; font-size: 1.05rem; color: var(--color-ink); outline: none; resize: none; }
.field input::placeholder, .field textarea::placeholder { color: rgb(42 26 23 / 0.3); }
.field-err { display: block; margin-top: 0.35rem; font-size: 0.75rem; color: #a23a22; }
.cc { margin-right: 0.6rem; padding-right: 0.6rem; margin-top: 0.25rem; border-right: 1px solid rgb(42 26 23 / 0.15); font-size: 1.05rem; color: rgb(42 26 23 / 0.5); }
.field-phone input { letter-spacing: 0.04em; }
.phone-dots { position: absolute; right: 1.1rem; top: 1.05rem; display: flex; gap: 3px; }
.phone-dots span { width: 4px; height: 4px; border-radius: 9999px; background: rgb(42 26 23 / 0.12); transition: background-color 0.3s, scale 0.4s var(--ease-out-expo); }
.phone-dots span.on { background: var(--color-gold); scale: 1.25; }
.note-count { position: absolute; right: 1.1rem; top: 0.9rem; font-size: 0.66rem; color: rgb(42 26 23 / 0.35); }

/* Vaqt */
.asap {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  padding: 1rem 1.25rem;
  border-radius: 1.4rem;
  text-align: left;
  background: rgb(255 255 255 / 0.5);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85);
  transition: background-color 0.5s var(--ease-out-expo), color 0.5s;
}
.asap.is-on { background: var(--color-ink); color: var(--color-cream); }
.asap-pulse { position: relative; width: 0.6rem; height: 0.6rem; border-radius: 9999px; background: #5aa469; }
.asap-pulse::after { content: ''; position: absolute; inset: -5px; border-radius: inherit; border: 1px solid #5aa469; animation: ping 2s var(--ease-out-expo) infinite; }
@keyframes ping { from { opacity: 0.9; scale: 0.5; } to { opacity: 0; scale: 1.6; } }
.day-tab { padding: 0.45rem 0.95rem; border-radius: 9999px; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: rgb(42 26 23 / 0.5); transition: color 0.4s, background-color 0.4s; }
.day-tab.is-on { color: var(--color-wine); background: rgb(106 26 28 / 0.08); }
.slot-chip {
  min-width: 4.4rem;
  padding: 0.55rem 0.85rem;
  border-radius: 0.95rem;
  font-size: 0.9rem;
  background: rgb(255 255 255 / 0.45);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85);
  transition: background-color 0.45s var(--ease-out-expo), color 0.45s, box-shadow 0.45s, translate 0.4s var(--ease-out-expo);
}
.slot-chip:hover { translate: 0 -2px; box-shadow: inset 0 0 0 1px rgb(200 155 90 / 0.6); }
.slot-chip.is-on { background: var(--color-wine); color: var(--color-cream); box-shadow: 0 10px 22px -12px rgb(106 26 28 / 0.9); }

/* Chek */
.receipt {
  position: relative;
  padding: 1.9rem 1.75rem 1.6rem;
  border-radius: 1.75rem 1.75rem 0.4rem 0.4rem;
  background: linear-gradient(180deg, #fffdf8, #fbf6ec);
  box-shadow: 0 1px 0 rgb(255 255 255) inset, 0 50px 90px -50px rgb(42 26 23 / 0.55), 0 0 0 1px rgb(42 26 23 / 0.05);
  transform-style: preserve-3d;
}
/* Tishli pastki chet — haqiqiy chek qog'ozidek */
.receipt::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -9px;
  height: 10px;
  background: radial-gradient(circle at 9px -2px, transparent 8px, #fbf6ec 8.5px) -9px 0 / 18px 10px repeat-x;
  filter: drop-shadow(0 4px 3px rgb(42 26 23 / 0.06));
}
.rc-list { display: grid; gap: 0.15rem; max-height: 19rem; overflow-y: auto; margin-right: -0.6rem; padding-right: 0.6rem; }
.rc-line { display: flex; align-items: center; gap: 0.85rem; padding: 0.5rem 0.4rem; border-radius: 1rem; overflow: hidden; transition: background-color 0.4s; }
.rc-line:hover { background: rgb(42 26 23 / 0.035); }
.rc-thumb { width: 3.25rem; flex-shrink: 0; }
.rc-perf { height: 1px; background-image: linear-gradient(90deg, rgb(42 26 23 / 0.25) 50%, transparent 0); background-size: 8px 1px; }
.mini-step { display: flex; align-items: center; height: 2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.05); }
.mini-step button { display: grid; place-items: center; width: 1.8rem; height: 100%; border-radius: 9999px; transition: background-color 0.3s; }
.mini-step button:hover { background: rgb(42 26 23 / 0.08); }
.rc-min-bar { display: block; height: 3px; border-radius: 9999px; background: rgb(42 26 23 / 0.08); overflow: hidden; }
.rc-min-bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--color-gold), #e0b979); transform-origin: 0 50%; transition: transform 1s var(--ease-out-expo); }
.rc-min.is-met .rc-min-bar span { background: #5aa469; }

.submit {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 3.75rem;
  margin-top: 1.25rem;
  border-radius: 9999px;
  background: var(--color-ink);
  color: var(--color-cream);
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  box-shadow: 0 22px 40px -22px rgb(42 26 23 / 0.9);
  transition: scale 0.5s var(--ease-out-expo), background-color 0.5s;
}
.submit:hover { background: var(--color-wine); }
.submit:active { scale: 0.97; }
.submit-sheen { position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / 0.18) 50%, transparent 65%); translate: -120% 0; }
.submit:hover .submit-sheen { translate: 120% 0; transition: translate 1.1s var(--ease-out-expo); }
.submit.is-sending .submit-sheen { animation: sheen 1.2s linear infinite; }
@keyframes sheen { to { translate: 120% 0; } }
.dots { display: inline-flex; gap: 3px; }
.dots i { width: 4px; height: 4px; border-radius: 9999px; background: currentColor; animation: dot 1s ease-in-out infinite; }
.dots i:nth-child(2) { animation-delay: 0.15s; }
.dots i:nth-child(3) { animation-delay: 0.3s; }
@keyframes dot { 50% { translate: 0 -4px; opacity: 0.4; } }

.empty-plate { width: 9rem; height: 9rem; }
.empty-plate circle { fill: none; stroke: rgb(106 26 28 / 0.4); stroke-width: 1; }
.empty-plate circle:nth-child(2) { stroke: rgb(200 155 90 / 0.7); }

.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
.roll-enter-active, .roll-leave-active { transition: transform 0.35s var(--ease-out-expo), opacity 0.2s; }
.roll-enter-from { transform: translateY(100%); opacity: 0; }
.roll-leave-to { transform: translateY(-100%); opacity: 0; }
.tcard.is-off { opacity: 0.45; filter: grayscale(0.6); cursor: not-allowed; }
.co-paused { display: flex; align-items: center; gap: 0.8rem; max-width: 36rem; padding: 0.9rem 1.1rem; border-radius: 1.2rem; font-size: 0.92rem; line-height: 1.4; color: var(--color-cream); background: linear-gradient(120deg, #7a2122, var(--color-wine)); box-shadow: 0 18px 34px -20px rgb(106 26 28 / 0.9); }
.co-paused-ic { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; flex-shrink: 0; border-radius: 9999px; background: rgb(255 255 255 / 0.14); animation: flick 2.4s ease-in-out infinite; }
@keyframes flick { 50% { transform: scale(1.08) rotate(-6deg); } }
.paused-enter-active { transition: opacity 0.6s, translate 0.8s var(--ease-out-expo); }
.paused-enter-from { opacity: 0; translate: 0 -10px; }
@media (prefers-reduced-motion: reduce) { .co-paused-ic { animation: none; } }
</style>
