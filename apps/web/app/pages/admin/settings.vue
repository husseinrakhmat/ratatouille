<script setup lang="ts">
/**
 * Restoran pasporti — sozlamalar.
 *  - Ish vaqti: har bir kun 24 soatlik chiziq; oltin bo'lakning chetlarini sudrab
 *    ochilish/yopilishni 15 daqiqa qadam bilan o'zgartirasiz, o'rtasidan ushlab butun bo'lakni surasiz.
 *    Bugungi qatorda "hozir" chizig'i yuradi.
 *  - Maxsus yopiq kunlar: kalendarda bosib belgilanadi (muhr bosilgandek).
 *  - Buyurtmalar: "Oshxona to'ldi" pauzasi — butun karta vino rangiga o'tadi.
 *  - O'ngda "mijoz shunday ko'radi" kartasi har o'zgarishda yangilanadi.
 *  - O'zgarish bo'lsa pastdan saqlash paneli ko'tariladi (nechta o'zgarish, bekor qilish).
 */
import { restaurantSettings, isOpenAt, tashkentParts, toMin, minToHHMM, type RestaurantSettings } from '@ratatouille/shared';
import { messages } from '@ratatouille/shared/i18n/messages';
import { toCyrillic, type Locale } from '@ratatouille/shared/i18n';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Sozlamalar — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();
const live = useSettings();

const WD = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];
const LANGS: { k: Locale; label: string }[] = [
  { k: 'uz', label: "O'zbek" },
  { k: 'uz-Cyrl', label: 'Ўзбек' },
  { k: 'ru', label: 'Русский' },
  { k: 'en', label: 'English' },
];
const tUz = (k: string, p: Record<string, unknown> = {}) => {
  const v = k.split('.').reduce<unknown>((o, x) => (o as Record<string, unknown>)?.[x], messages.uz) as string;
  return String(v ?? k).replace(/\{(\w+)\}/g, (_, n) => String(p[n] ?? ''));
};

const form = ref<RestaurantSettings | null>(null);
const base = ref('');
const loaded = ref(false);
const state = ref<'idle' | 'saving' | 'done'>('idle');
const error = ref('');
const now = ref(Date.now());
const phoneDigits = ref('');
const addrLang = ref<Locale>('uz');

function hydrate(s: RestaurantSettings) {
  const copy = JSON.parse(JSON.stringify(s)) as RestaurantSettings;
  copy.contact.address = { 'uz-Cyrl': '', ru: '', en: '', ...copy.contact.address };
  form.value = copy;
  phoneDigits.value = copy.contact.phone?.slice(4) ?? '';
  base.value = JSON.stringify(normalized());
}
/** Saqlanadigan ko'rinish: bo'sh tarjimalar va havolalar null/olib tashlanadi. */
function normalized(): RestaurantSettings | null {
  if (!form.value) return null;
  // JSON orqali nusxa: har bir ichki maydon o'qiladi, shuning uchun o'zgarishlar soni va preview jonli yangilanadi
  const f = JSON.parse(JSON.stringify(form.value)) as RestaurantSettings;
  f.contact.phone = phoneDigits.value.length === 9 ? `+998${phoneDigits.value}` : null;
  f.contact.address = Object.fromEntries(Object.entries(f.contact.address).filter(([, v]) => v && v.trim())) as RestaurantSettings['contact']['address'];
  for (const k of ['mapUrl', 'instagram', 'telegram'] as const) f.contact[k] = f.contact[k]?.trim() || null;
  return f;
}
const changes = computed(() => {
  if (!form.value) return 0;
  const a = JSON.parse(base.value) as RestaurantSettings;
  const b = normalized()!;
  let n = 0;
  b.week.forEach((d, i) => (JSON.stringify(d) !== JSON.stringify(a.week[i]) ? n++ : 0));
  if (JSON.stringify(a.closedDates) !== JSON.stringify(b.closedDates)) n++;
  for (const sec of ['ordering', 'reservations', 'contact'] as const)
    for (const k of Object.keys(b[sec]) as (keyof (typeof b)[typeof sec])[]) if (JSON.stringify(a[sec][k]) !== JSON.stringify(b[sec][k])) n++;
  return n;
});
const validation = computed(() => {
  const n = normalized();
  if (!n) return '';
  if (phoneDigits.value && phoneDigits.value.length !== 9) return "Telefon raqami to'liq emas";
  const r = restaurantSettings.safeParse(n);
  return r.success ? '' : (r.error.issues[0]?.message ?? "Ma'lumotda xato bor");
});

async function load() {
  try {
    hydrate(await $fetch<RestaurantSettings>('/settings', { baseURL: useRuntimeConfig().public.apiUrl, query: { t: Date.now() } }));
  } catch {
    hydrate(live.value);
    error.value = "Sozlamalarni serverdan o'qib bo'lmadi — standart qiymatlar ko'rsatilmoqda.";
  }
  loaded.value = true;
  await nextTick();
  entrance();
}

// ── Ish vaqti chizig'i ──
const DAY = 24 * 60;
const pctOf = (m: number) => `${(m / DAY) * 100}%`;
const todayIdx = computed(() => tashkentParts(now.value).weekday);
const nowPct = computed(() => pctOf(tashkentParts(now.value).minutes));
let drag: { i: number; mode: 'open' | 'close' | 'move'; x0: number; o0: number; c0: number; w: number } | null = null;
function grab(i: number, mode: 'open' | 'close' | 'move', e: PointerEvent) {
  const d = form.value!.week[i]!;
  if (d.closed) return;
  const track = (e.currentTarget as HTMLElement).closest('.track') as HTMLElement;
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
  drag = { i, mode, x0: e.clientX, o0: toMin(d.open), c0: toMin(d.close), w: track.getBoundingClientRect().width };
}
function moveDrag(e: PointerEvent) {
  if (!drag || !form.value) return;
  const dm = Math.round((((e.clientX - drag.x0) / drag.w) * DAY) / 15) * 15;
  const d = form.value.week[drag.i]!;
  let o = drag.o0, c = drag.c0;
  if (drag.mode === 'open') o = Math.min(Math.max(0, drag.o0 + dm), c - 60);
  else if (drag.mode === 'close') c = Math.max(Math.min(DAY - 15, drag.c0 + dm), o + 60);
  else {
    const len = drag.c0 - drag.o0;
    o = Math.min(Math.max(0, drag.o0 + dm), DAY - 15 - len);
    c = o + len;
  }
  d.open = minToHHMM(o);
  d.close = minToHHMM(c);
}
function endDrag() {
  if (!drag) return;
  const el = q(`.row[data-i="${drag.i}"] .bar`)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { scaleY: 1.25 }, { scaleY: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
  drag = null;
}
function nudge(i: number, which: 'open' | 'close', d: number) {
  const day = form.value!.week[i]!;
  const o = toMin(day.open), c = toMin(day.close);
  if (which === 'open') day.open = minToHHMM(Math.min(Math.max(0, o + d), c - 60));
  else day.close = minToHHMM(Math.max(Math.min(DAY - 15, c + d), o + 60));
}
function toggleDay(i: number) {
  const d = form.value!.week[i]!;
  d.closed = !d.closed;
  const el = q(`.row[data-i="${i}"] .bar`)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { scaleX: d.closed ? 1 : 0.2, opacity: d.closed ? 1 : 0 }, { scaleX: 1, opacity: 1, duration: 0.7, ease: 'expo.out' });
}
async function copyToAll(i: number) {
  const src = form.value!.week[i]!;
  form.value!.week = form.value!.week.map(() => ({ ...src }));
  await nextTick();
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.row .bar'), { scaleX: 0.6, opacity: 0.4 }, { scaleX: 1, opacity: 1, stagger: 0.05, duration: 0.8, ease: 'expo.out' });
}

// ── Yopiq kunlar kalendari ──
const calMonth = ref(tashkentParts(Date.now()).date.slice(0, 7));
const calDays = computed(() => {
  const first = new Date(`${calMonth.value}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const len = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: len }, (_, i) => `${calMonth.value}-${String(i + 1).padStart(2, '0')}`)];
});
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const calTitle = computed(() => `${MONTHS[Number(calMonth.value.slice(5)) - 1]} ${calMonth.value.slice(0, 4)}`);
const todayKey = computed(() => tashkentParts(now.value).date);
async function shiftMonth(d: number) {
  const [y, m] = calMonth.value.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1 + d, 1));
  if (motion && !motion.reduced) await motion.gsap.to(q('.cal-grid'), { x: -24 * d, opacity: 0, duration: 0.18, ease: 'power2.in' });
  calMonth.value = t.toISOString().slice(0, 7);
  await nextTick();
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.cal-grid'), { x: 30 * d, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease: 'expo.out' });
}
function toggleDate(k: string, e: MouseEvent) {
  if (k < todayKey.value) return;
  const list = form.value!.closedDates;
  const on = list.includes(k);
  form.value!.closedDates = on ? list.filter((x) => x !== k) : [...list, k].sort();
  const stamp = (e.currentTarget as HTMLElement).querySelector('.stamp');
  if (!on && stamp && motion && !motion.reduced) motion.gsap.fromTo(stamp, { scale: 2, rotation: -40, opacity: 0 }, { scale: 1, rotation: -12, opacity: 1, duration: 0.5, ease: 'back.out(2.2)' });
}
const upcomingClosed = computed(() => form.value?.closedDates.filter((d) => d >= todayKey.value) ?? []);
const prettyDate = (k: string) => `${Number(k.slice(8))}-${MONTHS[Number(k.slice(5, 7)) - 1]!.toLowerCase()}`;

// ── Pauza ──
function togglePause() {
  const o = form.value!.ordering;
  o.paused = !o.paused;
  const card = q('.pause')[0];
  if (card && motion && !motion.reduced) motion.gsap.fromTo(card, { scale: 0.97 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.5)' });
}
function onPhone(e: Event) {
  phoneDigits.value = (e.target as HTMLInputElement).value.replace(/\D/g, '').replace(/^998/, '').slice(0, 9);
}
const phoneView = computed(() => {
  const d = phoneDigits.value;
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
});
function autoCyr() {
  form.value!.contact.address['uz-Cyrl'] = toCyrillic(form.value!.contact.address.uz);
}

// ── Ko'rinish (mijoz kartasi) ──
const preview = computed(() => normalized() ?? live.value);
const previewOpen = computed(() => isOpenAt(preview.value, now.value));
const previewHours = computed(() => hoursSummary(preview.value, tUz));

// ── Saqlash ──
async function save() {
  if (state.value !== 'idle') return;
  if (validation.value) return void shake('.dock');
  state.value = 'saving';
  error.value = '';
  try {
    const saved = await api<RestaurantSettings>('/admin/settings', { method: 'PUT', body: normalized()! });
    state.value = 'done';
    hydrate(saved);
    refreshNuxtData('settings');
    setTimeout(() => (state.value = 'idle'), 1400);
  } catch (e) {
    state.value = 'idle';
    const d = (e as { data?: { message?: string | string[] }; statusCode?: number }).data?.message;
    error.value = (e as { statusCode?: number }).statusCode === 403 ? "Sozlamalarni faqat restoran egasi o'zgartira oladi." : ((Array.isArray(d) ? d[0] : d) ?? "Saqlab bo'lmadi — internetni tekshiring.");
    shake('.dock');
  }
}
function revert() {
  hydrate(JSON.parse(base.value));
}

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);
function shake(sel: string) {
  const el = q(sel)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 3, 0] }, duration: 0.5 });
}
function entrance() {
  if (!motion || motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.card'), { y: 44, opacity: 0, rotationX: -8, transformPerspective: 1000 }, { y: 0, opacity: 1, rotationX: 0, stagger: 0.08, duration: 1.1, clearProps: 'transform' }, 0)
    .fromTo(q('.row'), { x: -24, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.8 }, 0.2)
    .fromTo(q('.row .bar'), { scaleX: 0 }, { scaleX: 1, stagger: 0.05, duration: 1.2, transformOrigin: '0% 50%' }, 0.35)
    .fromTo(q('.pv'), { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 1.1 }, 0.25);
}
watch(changes, (n, o) => {
  const dock = q('.dock')[0];
  if (!dock || !motion || motion.reduced) return;
  if (n && !o) motion.gsap.fromTo(dock, { yPercent: 160 }, { yPercent: 0, duration: 0.8, ease: 'expo.out' });
  if (n && o && n !== o) motion.gsap.fromTo(q('.dock-n'), { yPercent: n > o ? 60 : -60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.4, ease: 'expo.out' });
});

let timer: ReturnType<typeof setInterval> | undefined;
const onKey = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    if (changes.value) save();
  }
};
onMounted(() => {
  motion = useMotion();
  load();
  timer = setInterval(() => (now.value = Date.now()), 30_000);
  addEventListener('pointermove', moveDrag);
  addEventListener('pointerup', endDrag);
  addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  removeEventListener('pointermove', moveDrag);
  removeEventListener('pointerup', endDrag);
  removeEventListener('keydown', onKey);
});
onBeforeRouteLeave(() => (changes.value ? confirm("Saqlanmagan o'zgarishlar bor. Baribir chiqasizmi?") : true));
const hoursTicks = [0, 6, 12, 18, 24];
</script>

<template>
  <AdminShell title="Sozlamalar" eyebrow="Restoran pasporti">
    <div ref="root" class="pb-28">
      <Transition name="err"><p v-if="error" class="mb-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ error }}</p></Transition>
      <div v-if="!loaded" class="grid gap-5"><div v-for="n in 3" :key="n" class="skel" /></div>

      <div v-else-if="form" class="grid grid-cols-[minmax(0,1fr)_21rem] items-start gap-6">
        <div class="grid gap-5">
          <!-- Ish vaqti -->
          <section class="card">
            <header class="card-h">
              <div><p class="eyebrow-s">Ish vaqti</p><h2 class="card-t">Haftalik soatlar</h2></div>
              <p class="text-xs text-ink/45">Oltin bo'lakning chetlarini sudrang · 15 daqiqa qadam</p>
            </header>
            <div class="ticks"><span /><div class="relative h-4"><span v-for="h in hoursTicks" :key="h" class="tick" :style="{ left: pctOf(h * 60) }">{{ String(h).padStart(2, '0') }}:00</span></div><span /></div>
            <div v-for="(d, i) in form.week" :key="i" class="row" :class="{ off: d.closed, today: i === todayIdx }" :data-i="i">
              <div class="row-l">
                <b>{{ WD[i] }}</b>
                <small v-if="i === todayIdx">bugun</small>
              </div>
              <div class="track">
                <span v-if="i === todayIdx" class="now" :style="{ left: nowPct }" />
                <div v-if="!d.closed" class="bar" :style="{ left: pctOf(toMin(d.open)), width: `calc(${pctOf(toMin(d.close))} - ${pctOf(toMin(d.open))})` }" @pointerdown.self="grab(i, 'move', $event)">
                  <button type="button" class="h h-l" :aria-label="`${WD[i]} ochilish ${d.open}`" @pointerdown.stop="grab(i, 'open', $event)" @keydown.left.prevent="nudge(i, 'open', -15)" @keydown.right.prevent="nudge(i, 'open', 15)" />
                  <span class="bar-t tabular-nums">{{ d.open }} – {{ d.close }}</span>
                  <button type="button" class="h h-r" :aria-label="`${WD[i]} yopilish ${d.close}`" @pointerdown.stop="grab(i, 'close', $event)" @keydown.left.prevent="nudge(i, 'close', -15)" @keydown.right.prevent="nudge(i, 'close', 15)" />
                </div>
                <div v-else class="bar rest">Dam olish kuni</div>
              </div>
              <div class="row-r">
                <button type="button" role="switch" class="sw" :class="{ on: !d.closed }" :aria-checked="!d.closed" :aria-label="`${WD[i]} ishlaydi`" @click="toggleDay(i)"><i /></button>
                <button type="button" class="ghost-i" title="Shu soatni barcha kunlarga" aria-label="Shu soatni barcha kunlarga qo'llash" @click="copyToAll(i)"><UIcon name="i-lucide-copy-check" class="size-3.5" /></button>
              </div>
            </div>
          </section>

          <div class="grid grid-cols-2 gap-5">
            <!-- Yopiq kunlar -->
            <section class="card">
              <header class="card-h"><div><p class="eyebrow-s">Bayram va maxsus kunlar</p><h2 class="card-t">Yopiq sanalar</h2></div></header>
              <div class="mb-3 flex items-center justify-between">
                <button type="button" class="ghost-i" aria-label="Oldingi oy" @click="shiftMonth(-1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
                <span class="font-serif text-lg">{{ calTitle }}</span>
                <button type="button" class="ghost-i" aria-label="Keyingi oy" @click="shiftMonth(1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
              </div>
              <div class="cal-head"><span v-for="w in ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']" :key="w">{{ w }}</span></div>
              <div class="cal-grid">
                <template v-for="(k, i) in calDays" :key="i">
                  <span v-if="!k" />
                  <button v-else type="button" class="cd" :class="{ past: k < todayKey, now: k === todayKey, closed: form.closedDates.includes(k), weekoff: form.week[(new Date(`${k}T00:00:00Z`).getUTCDay() + 6) % 7]!.closed }" :disabled="k < todayKey" :aria-pressed="form.closedDates.includes(k)" @click="toggleDate(k, $event)">
                    {{ Number(k.slice(8)) }}<span class="stamp" aria-hidden="true" />
                  </button>
                </template>
              </div>
              <div class="mt-3 flex flex-wrap gap-1.5">
                <span v-for="k in upcomingClosed" :key="k" class="chip-x">{{ prettyDate(k) }}<button type="button" :aria-label="`${prettyDate(k)} ni olib tashlash`" @click="form.closedDates = form.closedDates.filter((x) => x !== k)"><UIcon name="i-lucide-x" class="size-3" /></button></span>
                <span v-if="!upcomingClosed.length" class="text-xs text-ink/40">Kunni bosib yopiq deb belgilang</span>
              </div>
            </section>

            <!-- Buyurtmalar -->
            <section class="card pause-wrap">
              <button type="button" class="pause" :class="{ on: form.ordering.paused }" :aria-pressed="form.ordering.paused" @click="togglePause">
                <span class="pause-ic"><UIcon :name="form.ordering.paused ? 'i-lucide-flame-kindling' : 'i-lucide-chef-hat'" class="size-5" /></span>
                <span class="text-left">
                  <b class="block font-serif text-xl leading-tight">{{ form.ordering.paused ? "Oshxona to'ldi — pauza" : 'Buyurtmalar ochiq' }}</b>
                  <small class="opacity-70">{{ form.ordering.paused ? 'Sayt yangi onlayn buyurtma qabul qilmaydi' : "Bosing — vaqtincha to'xtatish" }}</small>
                </span>
              </button>
              <div class="mt-4 grid gap-2.5">
                <label class="opt"><span><UIcon name="i-lucide-shopping-bag" class="size-4 text-gold" />Olib ketish</span><button type="button" role="switch" class="sw" :class="{ on: form.ordering.pickup }" :aria-checked="form.ordering.pickup" @click="form.ordering.pickup = !form.ordering.pickup"><i /></button></label>
                <label class="opt"><span><UIcon name="i-lucide-bike" class="size-4 text-gold" />Yetkazib berish</span><button type="button" role="switch" class="sw" :class="{ on: form.ordering.delivery }" :aria-checked="form.ordering.delivery" @click="form.ordering.delivery = !form.ordering.delivery"><i /></button></label>
              </div>
              <div class="mt-4 grid grid-cols-2 gap-3">
                <label><span class="lbl">Yetkazish narxi</span><span class="num"><input v-model.number="form.ordering.deliveryFee" type="number" min="0" step="1000" :disabled="!form.ordering.delivery" /><i>so'm</i></span></label>
                <label><span class="lbl">Minimal summa</span><span class="num"><input v-model.number="form.ordering.minDelivery" type="number" min="0" step="5000" :disabled="!form.ordering.delivery" /><i>so'm</i></span></label>
              </div>
              <label class="mt-4 block">
                <span class="lbl flex justify-between">Tayyorlash vaqti <b class="text-ink tabular-nums">~{{ form.ordering.leadMin }} daqiqa</b></span>
                <input v-model.number="form.ordering.leadMin" type="range" min="10" max="120" step="5" class="rng" :style="{ '--p': (form.ordering.leadMin - 10) / 110 }" />
              </label>
            </section>
          </div>

          <div class="grid grid-cols-2 gap-5">
            <!-- Band qilish -->
            <section class="card">
              <header class="card-h">
                <div><p class="eyebrow-s">Zal</p><h2 class="card-t">Stol band qilish</h2></div>
                <button type="button" role="switch" class="sw" :class="{ on: form.reservations.enabled }" :aria-checked="form.reservations.enabled" aria-label="Onlayn band qilish" @click="form.reservations.enabled = !form.reservations.enabled"><i /></button>
              </header>
              <div class="grid gap-3" :class="{ 'opacity-40': !form.reservations.enabled }">
                <div class="opt"><span>Eng ko'p mehmon</span><span class="stepper"><button type="button" aria-label="Kamaytirish" @click="form.reservations.maxParty = Math.max(1, form.reservations.maxParty - 1)">−</button><b class="tabular-nums">{{ form.reservations.maxParty }}</b><button type="button" aria-label="Ko'paytirish" @click="form.reservations.maxParty = Math.min(30, form.reservations.maxParty + 1)">+</button></span></div>
                <div class="opt"><span>Necha kun oldindan</span><span class="stepper"><button type="button" aria-label="Kamaytirish" @click="form.reservations.daysAhead = Math.max(1, form.reservations.daysAhead - 1)">−</button><b class="tabular-nums">{{ form.reservations.daysAhead }}</b><button type="button" aria-label="Ko'paytirish" @click="form.reservations.daysAhead = Math.min(60, form.reservations.daysAhead + 1)">+</button></span></div>
                <label class="block">
                  <span class="lbl flex justify-between">Oxirgi stol <b class="text-ink tabular-nums">yopilishdan {{ form.reservations.lastSeatingMin }} daq oldin</b></span>
                  <input v-model.number="form.reservations.lastSeatingMin" type="range" min="0" max="180" step="15" class="rng" :style="{ '--p': form.reservations.lastSeatingMin / 180 }" />
                </label>
              </div>
            </section>

            <!-- Aloqa -->
            <section class="card">
              <header class="card-h"><div><p class="eyebrow-s">Mehmonlar uchun</p><h2 class="card-t">Aloqa</h2></div></header>
              <label class="block"><span class="lbl">Telefon</span><span class="num"><i class="!ml-0 !mr-1">+998</i><input :value="phoneView" inputmode="tel" placeholder="90 123 45 67" class="text-left!" @input="onPhone" /></span></label>
              <div class="mt-3">
                <span class="lbl">Manzil</span>
                <div class="mini-tabs mt-1.5"><button v-for="l in LANGS" :key="l.k" type="button" :class="{ on: addrLang === l.k }" @click="addrLang = l.k">{{ l.label }}</button></div>
                <input v-model="form.contact.address[addrLang]" class="inp mt-1.5" maxlength="200" :placeholder="addrLang === 'uz' ? 'Masalan: Toshkent, Amir Temur ko‘chasi 15' : form.contact.address.uz" />
                <button v-if="addrLang === 'uz-Cyrl' && form.contact.address.uz" type="button" class="mini mt-1.5" @click="autoCyr"><UIcon name="i-lucide-languages" class="size-3.5" />Lotinchadan o'girish</button>
              </div>
              <label class="mt-3 block"><span class="lbl">Xarita havolasi</span><input v-model="form.contact.mapUrl" class="inp mt-1.5" placeholder="https://yandex.uz/maps/…" /></label>
              <div class="mt-3 grid grid-cols-2 gap-2">
                <label><span class="lbl">Instagram</span><input v-model="form.contact.instagram" class="inp mt-1.5" placeholder="https://instagram.com/…" /></label>
                <label><span class="lbl">Telegram</span><input v-model="form.contact.telegram" class="inp mt-1.5" placeholder="https://t.me/…" /></label>
              </div>
            </section>
          </div>
        </div>

        <!-- Mijoz ko'rinishi -->
        <aside class="pv">
          <p class="eyebrow-s px-1">Mijoz shunday ko'radi</p>
          <div class="pv-card">
            <span class="pv-chip"><i :class="previewOpen ? 'is-open' : 'is-closed'" />{{ previewOpen ? 'Hozir ochiq' : 'Hozir yopiq' }}</span>
            <p class="mt-5 text-[0.62rem] tracking-[0.24em] uppercase opacity-50">Ish vaqti</p>
            <p class="mt-1 font-serif text-[1.45rem] leading-snug">{{ previewHours }}</p>
            <p class="mt-4 text-[0.62rem] tracking-[0.24em] uppercase opacity-50">Manzil</p>
            <p class="mt-1 font-serif text-[1.3rem] leading-snug">{{ preview.contact.address.uz || '—' }}</p>
            <template v-if="preview.contact.phone">
              <p class="mt-4 text-[0.62rem] tracking-[0.24em] uppercase opacity-50">Telefon</p>
              <p class="mt-1 font-serif text-[1.3rem] tabular-nums">{{ prettyTel(preview.contact.phone) }}</p>
            </template>
            <div class="pv-rule" />
            <ul class="grid gap-1.5 text-[0.8rem]">
              <li v-if="preview.ordering.paused" class="pv-warn"><UIcon name="i-lucide-flame-kindling" class="size-3.5" />Onlayn buyurtma to'xtatilgan</li>
              <li><UIcon :name="preview.ordering.pickup ? 'i-lucide-check' : 'i-lucide-x'" class="size-3.5" />Olib ketish</li>
              <li><UIcon :name="preview.ordering.delivery ? 'i-lucide-check' : 'i-lucide-x'" class="size-3.5" />Yetkazish · {{ sum(preview.ordering.deliveryFee) }}, {{ sum(preview.ordering.minDelivery) }} dan</li>
              <li><UIcon :name="preview.reservations.enabled ? 'i-lucide-check' : 'i-lucide-x'" class="size-3.5" />Stol band qilish · {{ preview.reservations.maxParty }} kishigacha</li>
            </ul>
          </div>
        </aside>
      </div>

      <!-- Saqlash paneli -->
      <div v-show="changes > 0 || state !== 'idle'" class="dock" :class="state">
        <span class="dock-dot" />
        <span class="flex-1 text-sm">
          <template v-if="state === 'done'">Saqlandi — sayt yangilandi</template>
          <template v-else-if="validation"><span class="text-[#ffb4a2]">{{ validation }}</span></template>
          <template v-else><b class="dock-n inline-block tabular-nums">{{ changes }}</b> ta o'zgarish saqlanmagan</template>
        </span>
        <button v-if="state === 'idle'" type="button" class="dock-ghost" @click="revert">Bekor qilish</button>
        <button type="button" class="dock-save" :disabled="state !== 'idle' || !!validation" @click="save">
          <span v-if="state === 'idle'">Saqlash <kbd>⌘S</kbd></span>
          <span v-else-if="state === 'saving'" class="spin" />
          <svg v-else viewBox="0 0 24 24" class="tick-i"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </button>
      </div>
    </div>
  </AdminShell>
</template>

<style scoped>
.card { padding: 1.4rem 1.5rem 1.5rem; border-radius: 1.7rem; background: linear-gradient(180deg, rgb(255 255 255 / 0.72), rgb(255 255 255 / 0.5)); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 24px 40px -30px rgb(42 26 23 / 0.5); }
.card-h { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; margin-bottom: 1.1rem; }
.eyebrow-s { font-size: 0.6rem; font-weight: 600; letter-spacing: 0.24em; text-transform: uppercase; color: var(--color-wine); }
.card-t { margin-top: 0.2rem; font-family: var(--font-serif); font-size: 1.7rem; line-height: 1; }
.lbl { display: block; font-size: 0.6rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }

.ticks { display: grid; grid-template-columns: 8.5rem 1fr 4.6rem; margin-bottom: 0.3rem; }
.tick { position: absolute; translate: -50% 0; font-size: 0.6rem; color: rgb(42 26 23 / 0.35); }
.row { display: grid; grid-template-columns: 8.5rem 1fr 4.6rem; align-items: center; gap: 0; height: 3rem; border-top: 1px solid rgb(42 26 23 / 0.06); }
.row-l { display: flex; flex-direction: column; line-height: 1.1; }
.row-l b { font-family: var(--font-serif); font-size: 1.15rem; font-weight: 400; }
.row-l small { font-size: 0.6rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--color-wine); }
.row.off .row-l b { color: rgb(42 26 23 / 0.4); }
.track { position: relative; height: 1.9rem; border-radius: 9999px; background: repeating-linear-gradient(90deg, rgb(42 26 23 / 0.06) 0 1px, transparent 1px calc(100% / 24)), rgb(42 26 23 / 0.035); }
.now { position: absolute; top: -0.35rem; bottom: -0.35rem; width: 2px; margin-left: -1px; background: #a23a22; z-index: 2; pointer-events: none; }
.bar { position: absolute; top: 0; bottom: 0; display: grid; place-items: center; border-radius: 9999px; color: var(--color-ink); background: linear-gradient(180deg, #e8c993, var(--color-gold)); box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.6), 0 8px 16px -10px rgb(140 100 40 / 0.9); cursor: grab; touch-action: none; transform-origin: 0 50%; user-select: none; }
.bar:active { cursor: grabbing; }
.bar-t { font-size: 0.72rem; font-weight: 600; pointer-events: none; white-space: nowrap; }
.bar.rest { left: 0; right: 0; color: rgb(42 26 23 / 0.4); background: repeating-linear-gradient(-45deg, transparent 0 6px, rgb(42 26 23 / 0.05) 6px 12px); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); font-family: var(--font-serif); font-style: italic; font-size: 0.85rem; cursor: default; }
.h { position: absolute; top: 50%; width: 0.9rem; height: 2.3rem; translate: 0 -50%; border-radius: 9999px; background: #fff; box-shadow: 0 3px 10px rgb(0 0 0 / 0.22), inset 0 0 0 1px rgb(42 26 23 / 0.08); cursor: ew-resize; touch-action: none; transition: scale 0.3s var(--ease-out-expo); }
.h:hover, .h:focus-visible { scale: 1.15; outline: none; box-shadow: 0 0 0 3px rgb(200 155 90 / 0.4), 0 3px 10px rgb(0 0 0 / 0.22); }
.h-l { left: -0.45rem; }
.h-r { right: -0.45rem; }
.row-r { display: flex; align-items: center; justify-content: flex-end; gap: 0.3rem; }
.ghost-i { display: grid; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 0.6rem; color: rgb(42 26 23 / 0.5); transition: background-color 0.3s, color 0.3s; }
.ghost-i:hover { color: var(--color-ink); background: rgb(42 26 23 / 0.07); }
.sw { position: relative; width: 2.7rem; height: 1.6rem; flex-shrink: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.15); transition: background-color 0.4s; }
.sw i { position: absolute; top: 0.15rem; left: 0.15rem; width: 1.3rem; height: 1.3rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / 0.2); transition: translate 0.5s var(--ease-out-expo), width 0.25s; }
.sw:active i { width: 1.55rem; }
.sw.on { background: #3d7d4a; }
.sw.on i { translate: 1.1rem 0; }
.sw.on:active i { translate: 0.85rem 0; }

.cal-head, .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.25rem; text-align: center; }
.cal-head { margin-bottom: 0.3rem; font-size: 0.6rem; letter-spacing: 0.12em; text-transform: uppercase; color: rgb(42 26 23 / 0.4); }
.cd { position: relative; height: 2.1rem; border-radius: 0.65rem; font-size: 0.82rem; transition: background-color 0.3s, color 0.3s; }
.cd:hover:not(:disabled) { background: rgb(42 26 23 / 0.06); }
.cd.past { color: rgb(42 26 23 / 0.22); }
.cd.now { box-shadow: inset 0 0 0 1.5px var(--color-gold); }
.cd.weekoff { color: rgb(42 26 23 / 0.35); font-style: italic; }
.cd.closed { color: var(--color-cream); background: #a23a22; }
.stamp { position: absolute; inset: 0.15rem; border-radius: 0.55rem; border: 1.5px solid rgb(255 255 255 / 0.55); opacity: 0; pointer-events: none; }
.cd.closed .stamp { opacity: 1; rotate: -12deg; }
.chip-x { display: inline-flex; align-items: center; gap: 0.3rem; height: 1.7rem; padding: 0 0.35rem 0 0.65rem; border-radius: 9999px; font-size: 0.72rem; color: var(--color-cream); background: #a23a22; }
.chip-x button { display: grid; place-items: center; width: 1.1rem; height: 1.1rem; border-radius: 9999px; background: rgb(255 255 255 / 0.18); }

.pause { display: flex; align-items: center; gap: 0.9rem; width: 100%; padding: 1rem; border-radius: 1.2rem; color: var(--color-ink); background: rgb(61 125 74 / 0.1); box-shadow: inset 0 0 0 1px rgb(61 125 74 / 0.2); transition: background-color 0.6s, color 0.6s, box-shadow 0.6s; }
.pause.on { color: var(--color-cream); background: linear-gradient(120deg, #7a2122, var(--color-wine)); box-shadow: 0 18px 30px -18px rgb(106 26 28 / 0.9); }
.pause-ic { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; flex-shrink: 0; border-radius: 9999px; color: #3d7d4a; background: #fff; transition: color 0.6s, background-color 0.6s; }
.pause.on .pause-ic { color: var(--color-gold); background: rgb(255 255 255 / 0.12); animation: flick 2.4s ease-in-out infinite; }
@keyframes flick { 50% { transform: scale(1.08) rotate(-6deg); } }
.opt { display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; font-size: 0.9rem; }
.opt > span:first-child { display: flex; align-items: center; gap: 0.5rem; }
.num { display: flex; align-items: center; margin-top: 0.35rem; padding: 0 0.8rem; height: 2.6rem; border-radius: 0.9rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); transition: box-shadow 0.3s; }
.num:focus-within { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.num input { min-width: 0; flex: 1; background: transparent; outline: none; font-size: 1rem; font-weight: 300; text-align: right; }
.num input:disabled { opacity: 0.4; }
.num i { margin-left: 0.4rem; font-style: normal; font-size: 0.75rem; color: rgb(42 26 23 / 0.45); }
.rng { width: 100%; margin-top: 0.6rem; appearance: none; height: 0.35rem; border-radius: 9999px; background: linear-gradient(90deg, var(--color-gold) calc(var(--p) * 100%), rgb(42 26 23 / 0.1) 0); outline: none; }
.rng::-webkit-slider-thumb { appearance: none; width: 1.3rem; height: 1.3rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 8px rgb(0 0 0 / 0.25); cursor: grab; transition: scale 0.3s; }
.rng:active::-webkit-slider-thumb { scale: 1.2; }
.stepper { display: inline-flex; align-items: center; gap: 0.2rem; padding: 0.2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.stepper button { display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border-radius: 9999px; font-size: 1rem; transition: background-color 0.3s; }
.stepper button:hover { background: #fff; }
.stepper b { min-width: 1.8rem; text-align: center; font-family: var(--font-serif); font-size: 1.2rem; font-weight: 400; }
.inp { width: 100%; height: 2.5rem; padding: 0 0.8rem; border-radius: 0.8rem; font-size: 0.88rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); outline: none; transition: box-shadow 0.3s; }
.inp:focus { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.mini-tabs { display: flex; gap: 0.2rem; }
.mini-tabs button { padding: 0.2rem 0.6rem; border-radius: 9999px; font-size: 0.7rem; color: rgb(42 26 23 / 0.55); transition: background-color 0.3s, color 0.3s; }
.mini-tabs button.on { color: var(--color-cream); background: var(--color-ink); }
.mini { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.3rem 0.65rem; border-radius: 9999px; font-size: 0.7rem; color: #6b4a16; background: rgb(200 155 90 / 0.18); }

.pv { position: sticky; top: 1rem; }
.pv-card { margin-top: 0.6rem; padding: 1.5rem 1.4rem; border-radius: 1.7rem; color: var(--color-cream); background: radial-gradient(120% 90% at 0% 0%, #8a2a2c, var(--color-wine) 55%, #4a1012); box-shadow: 0 34px 60px -30px rgb(74 16 18 / 0.9), inset 0 1px 0 rgb(255 255 255 / 0.12); }
.pv-chip { display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.35rem 0.8rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 600; background: rgb(255 255 255 / 0.1); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.pv-chip i { width: 0.45rem; height: 0.45rem; border-radius: 9999px; }
.pv-chip i.is-open { background: #7ad08a; box-shadow: 0 0 0 4px rgb(122 208 138 / 0.2); }
.pv-chip i.is-closed { background: #e08a6e; }
.pv-rule { height: 1px; margin: 1.2rem 0 1rem; background: rgb(239 231 217 / 0.15); }
.pv-card li { display: flex; align-items: center; gap: 0.5rem; opacity: 0.8; }
.pv-warn { color: #ffcf8a; opacity: 1 !important; }

.dock { position: fixed; left: 50%; bottom: 1.4rem; z-index: 60; display: flex; align-items: center; gap: 1rem; width: min(40rem, calc(100vw - 3rem)); padding: 0.6rem 0.6rem 0.6rem 1.3rem; translate: -50% 0; border-radius: 9999px; color: var(--color-cream); background: rgb(30 14 12 / 0.82); -webkit-backdrop-filter: blur(20px) saturate(160%); backdrop-filter: blur(20px) saturate(160%); box-shadow: 0 30px 60px -20px rgb(0 0 0 / 0.6), inset 0 1px 0 rgb(255 255 255 / 0.08); }
.dock-dot { width: 0.5rem; height: 0.5rem; border-radius: 9999px; background: var(--color-gold); animation: pp 1.6s ease-in-out infinite; }
.dock.done .dock-dot { background: #7ad08a; animation: none; }
@keyframes pp { 50% { opacity: 0.3; } }
.dock-ghost { height: 2.5rem; padding: 0 1rem; border-radius: 9999px; font-size: 0.8rem; opacity: 0.7; transition: opacity 0.3s, background-color 0.3s; }
.dock-ghost:hover { opacity: 1; background: rgb(255 255 255 / 0.08); }
.dock-save { display: grid; place-items: center; min-width: 8rem; height: 2.6rem; padding: 0 1.2rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; color: var(--color-ink); background: var(--color-cream); transition: background-color 0.4s, scale 0.4s var(--ease-out-expo), opacity 0.3s; }
.dock-save:hover:not(:disabled) { background: #fff; }
.dock-save:active:not(:disabled) { scale: 0.96; }
.dock-save:disabled:not(:has(.spin)):not(:has(.tick-i)) { opacity: 0.45; }
.dock.done .dock-save { background: #3d7d4a; }
.dock-save kbd { margin-left: 0.4rem; padding: 0.05rem 0.35rem; border-radius: 0.3rem; font-family: var(--font-sans); font-size: 0.6rem; background: rgb(42 26 23 / 0.08); }
.spin { width: 1.1rem; height: 1.1rem; border-radius: 9999px; border: 2px solid rgb(42 26 23 / 0.2); border-top-color: var(--color-ink); animation: spin 0.8s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.tick-i { width: 1.4rem; height: 1.4rem; fill: none; stroke: var(--color-cream); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 24; stroke-dashoffset: 24; animation: draw 0.5s var(--ease-out-expo) forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.skel { height: 14rem; border-radius: 1.7rem; background: linear-gradient(100deg, rgb(255 255 255 / 0.35) 30%, rgb(255 255 255 / 0.75) 50%, rgb(255 255 255 / 0.35) 70%) 0 0 / 300% 100%; animation: shimmer 1.6s infinite linear; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
@media (prefers-reduced-motion: reduce) { .pause.on .pause-ic, .dock-dot, .skel { animation: none; } }
</style>
