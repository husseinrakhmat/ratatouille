<script setup lang="ts">
import type { Locale } from '@ratatouille/shared/i18n';
import { formatDay } from '~/data/blog';
import { reservationSlots, toMin } from '@ratatouille/shared';
import { chairs, tashkentNow, addDays, formatPhone, type FloorTable } from '~/data/tables';

/**
 * Zal xaritasi. Tunda yoritilgan zalni yuqoridan, ozgina qiyalab ko'rasiz.
 * Vaqt surgichi derazadan tushayotgan quyosh nurini siljitadi: tushda nur to'g'ri tushadi,
 * kechga yaqin qiyshayib to'q sariqqa o'tadi, keyin osma chiroqlar yonadi.
 * Mehmonlarga kichik stollar xiralashadi. Stol tanlansa — ko'tariladi, stullar suriladi, sham yonadi.
 * So'rov haqiqiy API'ga ketadi; stol — mijozning istagi, xodim tasdiqlashda biriktiradi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { public: config } = useRuntimeConfig();
const settings = useSettings();
const { tables: FLOOR } = useFloor();
const rsv = computed(() => settings.value.reservations);
/** Tanlangan kunning bo'sh vaqtlari (ish vaqti va oxirgi stol qoidasi bo'yicha). */
const SLOTS = computed(() => (day.value ? reservationSlots(settings.value, day.value) : []));
const dayOpen = (d: string) => reservationSlots(settings.value, d).length > 0;

// ── tanlovlar ──────────────────────────────────────────────────────
const days = ref<string[]>([]);
const day = ref('');
const nowMin = ref(0);
const today = ref('');
const slot = ref(16); // 19:00
const guests = ref(2);
const chosen = ref<FloorTable | null>(null);
const form = reactive({ name: '', phone: '', note: '' });
const errors = reactive({ name: '', phone: '', table: '', server: '' });
const state = ref<'idle' | 'sending' | 'ok'>('idle');
const sent = ref<{ day: string; time: string; guests: number; table: FloorTable | null; phone: string; code: string | null } | null>(null);
const notice = ref('');
const ready = ref(false);

const firstSlot = computed(() => {
  if (day.value !== today.value) return 0;
  // hozirdan kamida 30 daqiqa keyin
  const i = SLOTS.value.findIndex((s) => toMin(s) >= nowMin.value + 30);
  return i === -1 ? SLOTS.value.length : i;
});
watch(firstSlot, (f) => {
  if (slot.value < f) slot.value = Math.min(f, Math.max(0, SLOTS.value.length - 1));
});
// Kun almashganda vaqt surgichi mavjud oraliqqa qaytadi (19:00 ga yaqin turadi)
watch(SLOTS, (list, old) => {
  const prev = old?.[slot.value] ?? '19:00';
  const i = list.findIndex((x) => x >= prev);
  slot.value = Math.max(firstSlot.value, Math.min(i === -1 ? list.length - 1 : i, list.length - 1), 0);
});
const time = computed(() => SLOTS.value[slot.value] ?? '');
const hour = computed(() => (time.value ? toMin(time.value) / 60 : 19));
// quyosh: tushda kuchli, 19:00 ga kelib so'nadi; chiroqlar 17:30 dan yonadi
const sun = computed(() => Math.max(0, Math.min(1, (19.5 - hour.value) / 3)));
const lamps = computed(() => Math.max(0, Math.min(1, (hour.value - 17) / 2)));
const evening = computed(() => hour.value >= 18);

const dayLabel = (iso: string) => (iso === today.value ? t('tables.today') : iso === addDays(today.value, 1) ? t('tables.tomorrow') : formatDay(iso, lang.value));
const WEEKDAYS: Record<Locale, string[]> = {
  uz: ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'],
  'uz-Cyrl': ['Якш', 'Душ', 'Сеш', 'Чор', 'Пай', 'Жум', 'Шан'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
const weekday = (iso: string) => WEEKDAYS[lang.value][new Date(`${iso}T12:00:00Z`).getUTCDay()];

const fits = (tb: FloorTable) => tb.seats >= guests.value;
watch(guests, () => {
  if (chosen.value && !fits(chosen.value)) chosen.value = null;
});

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;

function stepGuests(d: number) {
  const n = Math.max(1, Math.min(rsv.value.maxParty, guests.value + d));
  if (d > 0 && n === guests.value) notice.value = t('hours.bigParty', { n: rsv.value.maxParty });
  if (n === guests.value) {
    motion?.gsap.fromTo(root.value!.querySelector('.tb-guests'), { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
    return;
  }
  guests.value = n;
}

function pick(tb: FloorTable, e: Event) {
  if (state.value === 'sending') return;
  if (!fits(tb)) {
    notice.value = t('tables.small', { n: guests.value });
    motion?.gsap.fromTo((e.currentTarget as Element).querySelector('.tb-table-in'), { x: -5 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, 0.25)' });
    return;
  }
  notice.value = '';
  errors.table = '';
  chosen.value = chosen.value?.id === tb.id ? null : tb;
  navigator.vibrate?.(8);
  if (chosen.value && motion && !motion.reduced) {
    const el = root.value!.querySelector(`[data-table="${tb.id}"]`);
    motion.gsap.fromTo(el!.querySelector('.tb-pulse'), { scale: 0.6, autoAlpha: 0.9 }, { scale: 2.4, autoAlpha: 0, duration: 1.1, ease: 'expo.out' });
    // forma panelida tanlangan stol qatori "kirib keladi"
    nextTick(() => motion!.gsap.fromTo('.tb-chosen', { y: 10, autoAlpha: 0, filter: 'blur(4px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.7, ease: 'expo.out', clearProps: 'filter' }));
  }
}

function onPhone(e: Event) {
  const v = formatPhone((e.target as HTMLInputElement).value);
  form.phone = v.text;
  if (errors.phone && v.digits.length === 9) errors.phone = '';
}

function shake(sel: string) {
  motion?.gsap.fromTo(root.value!.querySelectorAll(sel), { x: -8 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, 0.25)' });
}

async function submit() {
  if (state.value === 'sending') return;
  errors.server = '';
  errors.name = form.name.trim().length >= 2 ? '' : t('tables.errName');
  const digits = formatPhone(form.phone).digits;
  errors.phone = digits.length === 9 ? '' : t('tables.errPhone');
  errors.table = chosen.value ? '' : t('tables.pick');
  if (errors.name) shake('.tb-f-name');
  if (errors.phone) shake('.tb-f-phone');
  if (errors.table) shake('.tb-floor-wrap');
  if (errors.name || errors.phone || errors.table) return;
  if (!rsv.value.enabled) return void (errors.server = t('hours.resvOff'));
  if (!time.value || slot.value < firstSlot.value) {
    errors.server = t('tables.errTime');
    return;
  }
  const tb = chosen.value!;
  const pref = `${t('tables.preferred')}: №${tb.no} (${t(`tables.${tb.zone}`)})`;
  const note = [pref, form.note.trim()].filter(Boolean).join('. ').slice(0, 500);
  state.value = 'sending';
  try {
    const res = await $fetch<{ code?: string }>('/reservations', {
      baseURL: config.apiUrl,
      method: 'POST',
      body: { guestName: form.name.trim(), phone: `+998${digits}`, partySize: guests.value, startsAt: `${day.value}T${time.value}:00+05:00`, note, tableNo: tb.no },
    });
    sent.value = { day: day.value, time: time.value, guests: guests.value, table: tb, phone: form.phone, code: res?.code ?? null };
    state.value = 'ok';
    await nextTick();
    printTicket();
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    errors.server = status === 400 ? t('tables.errTime') : t('tables.errServer');
    state.value = 'idle';
    shake('.tb-submit');
  }
}

function printTicket() {
  if (!motion) return;
  // forma qisqarib chiptaga aylanganda sahifa sakramasin: chipta ko'rinishga silliq suriladi
  const panel = root.value!.querySelector<HTMLElement>('.tb-panel');
  if (panel && panel.getBoundingClientRect().top < 80) {
    const y = panel.getBoundingClientRect().top + scrollY - 110;
    if (motion.lenis) motion.lenis.scrollTo(y, { duration: 1.1 });
    else scrollTo({ top: y, behavior: motion.reduced ? 'auto' : 'smooth' });
  }
  if (motion.reduced) return;
  const { gsap } = motion;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo('.tb-ticket', { clipPath: 'inset(0 0 100% 0)', y: -24, rotate: -2 }, { clipPath: 'inset(0 0 0% 0)', y: 0, rotate: 0, duration: 1.4 })
    .fromTo('.tb-ticket-row', { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.07 }, 0.35)
    .fromTo('.tb-stamp', { scale: 2.2, rotate: -30, autoAlpha: 0 }, { scale: 1, rotate: -12, autoAlpha: 1, duration: 0.6, ease: 'back.out(2.2)' }, 0.9);
}

function again() {
  state.value = 'idle';
  chosen.value = null;
  form.note = '';
  sent.value = null;
}

// ── 3D: pol sichqonchaga qarab ozgina buriladi ──────────────────────
let tiltX: ((v: number) => void) | undefined;
let tiltZ: ((v: number) => void) | undefined;
function hover(e: PointerEvent) {
  if (!tiltX || e.pointerType === 'touch') return;
  const r = root.value!.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  tiltX(50 - ny * 6);
  tiltZ!(-nx * 7);
}

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  const now = tashkentNow();
  today.value = now.date;
  nowMin.value = now.minutes;
  const todayLast = reservationSlots(settings.value, now.date).at(-1);
  const start = !todayLast || now.minutes + 30 > toMin(todayLast) ? 1 : 0;
  days.value = Array.from({ length: Math.max(1, rsv.value.daysAhead) }, (_, i) => addDays(now.date, i + start));
  day.value = days.value.find(dayOpen) ?? days.value[0]!;
  const el = root.value!;
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    tiltX = gsap.quickTo('.tb-plane', 'rotationX', { duration: 1.4, ease: 'expo.out' });
    tiltZ = gsap.quickTo('.tb-plane', 'rotation', { duration: 1.4, ease: 'expo.out' });
  }
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.tb-plane', { rotationX: 50 });
      if (reduced) {
        ready.value = true;
        return;
      }
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 66%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo('.tb-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.tb-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.05)
        .fromTo('.tb-lead', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.3)
        // pol tik turgan chizmadan yotqiziladi, devorlar chiziladi
        .fromTo('.tb-plane', { rotationX: 0, y: 60, autoAlpha: 0 }, { rotationX: 50, y: 0, autoAlpha: 1, duration: 1.8, ease: 'expo.inOut' }, 0.1)
        .fromTo('.tb-wall', { scaleX: 0 }, { scaleX: 1, duration: 1.2, stagger: 0.08, ease: 'expo.inOut' }, 0.9)
        // stollar CSS orqali "o'sib chiqadi" (tashqi qatlamning translate'i buzilmasligi uchun)
        .add(() => (ready.value = true), 1.25)
        .fromTo('.tb-beams', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.8, ease: 'power2.out' }, 1.6)
        .fromTo('.tb-panel > *', { y: 24, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter' }, 0.5);
    }, el);
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section
    id="tables"
    ref="root"
    data-tone="light"
    class="tb grain relative overflow-hidden py-28 text-cream md:py-36"
    :style="{ '--sun': sun, '--lamps': lamps, '--h': hour }"
    @pointermove="hover"
  >
    <div class="relative z-[1] px-6 sm:px-[7vw]">
      <div class="max-w-[38rem]">
        <p class="tb-eyebrow eyebrow text-gold">{{ t('tables.eyebrow') }}</p>
        <SplitText :text="t('tables.title')" tag="h2" class="tb-title display mt-5 text-[clamp(2.6rem,4.6vw,4.6rem)] leading-[0.95]" />
        <p class="tb-lead mt-6 max-w-[26rem] text-[0.95rem] leading-relaxed text-cream/65">{{ t('tables.lead') }}</p>
      </div>

      <div class="mt-14 grid items-start gap-10 lg:grid-cols-[1.55fr_0.9fr] lg:gap-14">
        <!-- zal -->
        <div class="tb-floor-wrap min-w-0 lg:sticky lg:top-28">
          <div class="tb-stage">
            <div class="tb-plane">
              <div class="tb-floor" :class="{ 'is-ready': ready }">
                <!-- terrasa va alohida xona -->
                <span class="tb-terrace" aria-hidden="true" />
                <span class="tb-room" aria-hidden="true" />
                <!-- devorlar -->
                <span class="tb-wall tb-wall-top" aria-hidden="true" />
                <span class="tb-wall tb-wall-left" aria-hidden="true" />
                <span class="tb-wall tb-wall-glass" aria-hidden="true" />
                <span class="tb-wall tb-wall-room" aria-hidden="true" />
                <!-- derazalar va quyosh nuri -->
                <span v-for="w in 3" :key="`w${w}`" class="tb-window" :style="{ left: `${6 + (w - 1) * 20}%` }" aria-hidden="true" />
                <span class="tb-beams" aria-hidden="true">
                  <span v-for="w in 3" :key="`b${w}`" class="tb-beam" :style="{ left: `${6 + (w - 1) * 20}%` }" />
                </span>
                <!-- osma chiroqlar yorug'i -->
                <span v-for="tb in FLOOR" :key="`l${tb.id}`" class="tb-lamp" :style="{ left: `${tb.x}%`, top: `${tb.y}%` }" aria-hidden="true" />

                <button
                  v-for="tb in FLOOR"
                  :key="tb.id"
                  type="button"
                  class="tb-table"
                  :class="[`is-${tb.shape}`, { 'is-on': chosen?.id === tb.id, 'is-off': !fits(tb) }]"
                  :data-table="tb.id"
                  :style="{ left: `${tb.x}%`, top: `${tb.y}%`, '--s': tb.seats, '--delay': `${(tb.no * 7) % 11 * 0.06}s` }"
                  :aria-pressed="chosen?.id === tb.id"
                  :aria-disabled="!fits(tb)"
                  :aria-label="`№${tb.no}, ${t(`tables.${tb.zone}`)}, ${t('tables.seats', { n: tb.seats })}`"
                  data-cursor="link"
                  @click="pick(tb, $event)"
                >
                  <span class="tb-table-in">
                    <span
                      v-for="(c, i) in chairs(tb)"
                      :key="i"
                      class="tb-chair"
                      :style="{ '--cx': c.x, '--cy': c.y, '--cr': `${c.r}deg`, transitionDelay: `${i * 0.03}s` }"
                    />
                    <span class="tb-top">
                      <span class="tb-candle" />
                    </span>
                    <span class="tb-pulse" />
                    <span class="tb-tag">№{{ tb.no }} · {{ tb.seats }}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          <!-- izoh qatori -->
          <div class="mt-2 flex min-h-6 flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-cream/50">
            <Transition name="tb-swap" mode="out-in">
              <span v-if="notice" key="n" class="text-[#f0a27f]">{{ notice }}</span>
              <span v-else-if="errors.table" key="e" class="text-[#f0a27f]">{{ errors.table }}</span>
              <span v-else key="h" class="flex items-center gap-2">
                <UIcon name="i-lucide-mouse-pointer-click" class="size-3.5" />
                {{ t('tables.pick') }}
              </span>
            </Transition>
          </div>
        </div>

        <!-- boshqaruv va forma -->
        <div class="tb-panel glass min-w-0 rounded-[2rem] p-6 sm:p-7">
          <template v-if="state !== 'ok'">
            <p v-if="!rsv.enabled" class="tb-off mb-5" role="status">
              <UIcon name="i-lucide-phone-call" class="size-4 shrink-0 text-gold" /><span>{{ t('hours.resvOff') }}<a v-if="settings.contact.phone" :href="telHref(settings.contact.phone)" class="ml-1 underline underline-offset-2">{{ prettyTel(settings.contact.phone) }}</a></span>
            </p>
            <!-- kun -->
            <div>
              <p class="tb-label">{{ t('tables.date') }}</p>
              <div class="tb-days mt-3" role="radiogroup" :aria-label="t('tables.date')">
                <button
                  v-for="d in days"
                  :key="d"
                  type="button"
                  role="radio"
                  class="tb-day"
                  :class="{ 'is-on': d === day, 'is-off': !dayOpen(d) }"
                  :aria-checked="d === day"
                  :aria-disabled="!dayOpen(d)"
                  data-cursor="link"
                  @click="dayOpen(d) ? (day = d) : shake(`.tb-day[data-d='${d}']`)"
                  :data-d="d"
                >
                  <span class="block text-[0.65rem] tracking-[0.12em] uppercase opacity-60">{{ weekday(d) }}</span>
                  <span class="mt-0.5 block text-sm font-semibold whitespace-nowrap">{{ dayOpen(d) ? dayLabel(d) : t('hours.dayOff') }}</span>
                </button>
              </div>
            </div>

            <!-- vaqt -->
            <div class="mt-6">
              <div class="flex items-baseline justify-between">
                <p class="tb-label">{{ t('tables.time') }}</p>
                <span class="flex items-center gap-2 text-xs text-cream/55">
                  <UIcon :name="evening ? 'i-lucide-moon' : 'i-lucide-sun'" class="tb-sunicon size-3.5" :class="evening ? 'text-[#c9c4ff]' : 'text-gold'" />
                  {{ evening ? t('tables.evening') : t('tables.day') }}
                </span>
              </div>
              <div class="mt-2 flex items-end gap-4">
                <Transition name="tb-tick" mode="out-in">
                  <span :key="time" class="font-serif text-[2.6rem] leading-none tabular-nums">{{ time }}</span>
                </Transition>
              </div>
              <input
                v-model.number="slot"
                type="range"
                class="tb-range mt-4 w-full"
                :min="0"
                :max="Math.max(1, SLOTS.length - 1)"
                step="1"
                :aria-label="t('tables.time')"
                :aria-valuetext="time"
                :style="{ '--p': slot / Math.max(1, SLOTS.length - 1), '--min': firstSlot / Math.max(1, SLOTS.length - 1) }"
                @input="slot = Math.max(slot, firstSlot)"
              />
              <div class="mt-1 flex justify-between text-[0.65rem] text-cream/35 tabular-nums">
                <span>{{ SLOTS[0] }}</span><span>{{ SLOTS[Math.floor((SLOTS.length - 1) / 2)] }}</span><span>{{ SLOTS.at(-1) }}</span>
              </div>
            </div>

            <!-- mehmonlar -->
            <div class="mt-6 flex items-center justify-between">
              <p class="tb-label">{{ t('tables.guests') }}</p>
              <div class="tb-guests flex items-center gap-1">
                <button type="button" class="tb-step" :aria-label="`${t('tables.guests')} −1`" data-cursor="link" @click="stepGuests(-1)"><UIcon name="i-lucide-minus" class="size-4" /></button>
                <span class="w-10 text-center font-serif text-2xl tabular-nums" aria-live="polite">{{ guests }}</span>
                <button type="button" class="tb-step" :aria-label="`${t('tables.guests')} +1`" data-cursor="link" @click="stepGuests(1)"><UIcon name="i-lucide-plus" class="size-4" /></button>
              </div>
            </div>

            <!-- tanlangan stol -->
            <div class="tb-chosen-slot mt-6 border-t border-cream/10 pt-5">
              <div v-if="chosen" class="tb-chosen flex items-center justify-between">
                <div>
                  <p class="tb-label">{{ t('tables.chosen') }}</p>
                  <p class="mt-1 font-serif text-xl">№{{ chosen.no }} · {{ t(`tables.${chosen.zone}`) }}</p>
                </div>
                <span class="rounded-full bg-gold/15 px-3 py-1 text-xs text-gold">{{ t('tables.seats', { n: chosen.seats }) }}</span>
              </div>
              <p v-else class="text-sm text-cream/45">{{ t('tables.pick') }}</p>
            </div>

            <!-- forma -->
            <form class="mt-6 grid gap-3" novalidate @submit.prevent="submit">
              <label class="tb-field tb-f-name" :class="{ 'has-err': errors.name }">
                <span>{{ t('tables.name') }}</span>
                <input v-model="form.name" type="text" autocomplete="name" maxlength="80" @input="errors.name = ''" />
                <small v-if="errors.name">{{ errors.name }}</small>
              </label>
              <label class="tb-field tb-f-phone" :class="{ 'has-err': errors.phone }">
                <span>{{ t('tables.phone') }}</span>
                <input :value="form.phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67" @input="onPhone" />
                <small v-if="errors.phone">{{ errors.phone }}</small>
              </label>
              <label class="tb-field">
                <span>{{ t('tables.note') }}</span>
                <input v-model="form.note" type="text" maxlength="300" :placeholder="t('tables.notePh')" />
              </label>
              <p v-if="errors.server" class="text-sm text-[#f0a27f]" role="alert">{{ errors.server }}</p>
              <button type="submit" class="tb-submit" :class="{ 'is-busy': state === 'sending' }" :disabled="state === 'sending'" data-cursor="link">
                <span class="tb-submit-fill" />
                <span class="relative flex items-center justify-center gap-2">
                  <UIcon :name="state === 'sending' ? 'i-lucide-loader-circle' : 'i-lucide-calendar-check'" class="size-4" :class="{ 'animate-spin': state === 'sending' }" />
                  {{ state === 'sending' ? t('tables.sending') : t('tables.submit') }}
                </span>
              </button>
              <p class="text-center text-[0.7rem] leading-relaxed text-cream/40">{{ t('tables.disclaimer') }}</p>
            </form>
          </template>

          <!-- chipta -->
          <div v-else-if="sent" class="tb-ticket">
            <div class="tb-ticket-row flex items-center gap-3">
              <span class="grid size-10 place-items-center rounded-full bg-gold/20 text-gold"><UIcon name="i-lucide-check" class="size-5" /></span>
              <p class="font-serif text-2xl leading-tight">{{ t('tables.ok') }}</p>
            </div>
            <dl class="mt-6 grid grid-cols-2 gap-4 border-y border-dashed border-cream/20 py-5">
              <div class="tb-ticket-row"><dt class="tb-label">{{ t('tables.date') }}</dt><dd class="mt-1 font-serif text-lg">{{ dayLabel(sent.day) }}</dd></div>
              <div class="tb-ticket-row"><dt class="tb-label">{{ t('tables.time') }}</dt><dd class="mt-1 font-serif text-lg tabular-nums">{{ sent.time }}</dd></div>
              <div class="tb-ticket-row"><dt class="tb-label">{{ t('tables.guests') }}</dt><dd class="mt-1 font-serif text-lg">{{ sent.guests }}</dd></div>
              <div v-if="sent.table" class="tb-ticket-row"><dt class="tb-label">{{ t('tables.preferred') }}</dt><dd class="mt-1 font-serif text-lg">№{{ sent.table.no }}</dd></div>
            </dl>
            <p class="tb-ticket-row mt-5 text-sm leading-relaxed text-cream/65">{{ t('tables.okText', { phone: sent.phone }) }}</p>
            <span class="tb-stamp" aria-hidden="true">Ratatouille</span>
            <div class="tb-ticket-row mt-6 flex flex-wrap gap-3">
              <RButton v-if="sent.code" :label="t('tables.track')" :to="`/reservation/${sent.code}`" variant="cream" />
              <RButton :label="t('tables.again')" variant="outline-cream" icon="i-lucide-rotate-ccw" :arrow="false" @click="again" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tb {
  --sun: 1;
  --lamps: 0;
  background: radial-gradient(120% 80% at 70% 30%, #1d1613, #0d0a09 70%);
}
.tb-label {
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(239 231 217 / 0.5);
}

/* ── 3D zal ─────────────────────────────────────────────── */
.tb-stage {
  perspective: 1500px;
  perspective-origin: 50% 10%;
  height: clamp(15rem, 30vw, 27rem);
  display: grid;
  place-items: center;
}
.tb-plane {
  width: 100%;
  display: grid;
  place-items: center;
  transform-style: preserve-3d;
  will-change: transform;
}
.tb-floor {
  position: relative;
  width: min(48rem, 100%);
  aspect-ratio: 1.6;
  border-radius: 0.6rem;
  transform-style: preserve-3d;
  /* yong'oq parket: taxtalar + yorug'lik kunga qarab */
  background:
    linear-gradient(rgb(10 8 7 / calc(0.55 - var(--sun) * 0.25 - var(--lamps) * 0.1)), rgb(10 8 7 / calc(0.55 - var(--sun) * 0.25 - var(--lamps) * 0.1))),
    repeating-linear-gradient(90deg, rgb(0 0 0 / 0.22) 0 1px, transparent 1px 6.25%),
    repeating-linear-gradient(0deg, rgb(255 255 255 / 0.025) 0 1px, transparent 1px 18px),
    linear-gradient(135deg, #5b3b26, #3f2819 50%, #4c311f);
  box-shadow: 0 40px 80px rgb(0 0 0 / 0.6), inset 0 0 0 1px rgb(255 230 200 / 0.06);
  transition: background 0.8s;
}
.tb-terrace {
  position: absolute;
  left: 70%;
  top: 0;
  right: 0;
  bottom: 38%;
  border-radius: 0 0.6rem 0 0;
  background:
    repeating-linear-gradient(45deg, rgb(255 255 255 / 0.04) 0 2px, transparent 2px 22px),
    repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.04) 0 2px, transparent 2px 22px),
    #3a3631;
  opacity: 0.9;
}
.tb-room {
  position: absolute;
  left: 66%;
  top: 64%;
  right: 0;
  bottom: 0;
  border-radius: 0 0 0.6rem 0;
  background: repeating-linear-gradient(0deg, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 10px), #4a2b22;
}
.tb-wall {
  position: absolute;
  background: linear-gradient(90deg, #d9c9ad, #bfa987);
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.2), 0 6px 10px rgb(0 0 0 / 0.4);
  transform-origin: left;
}
.tb-wall-top {
  left: 0;
  right: 30%;
  top: 0;
  height: 1.4%;
}
.tb-wall-left {
  left: 0;
  top: 0;
  bottom: 0;
  width: 0.9%;
  transform-origin: top;
}
.tb-wall-glass {
  left: 70%;
  top: 0;
  bottom: 38%;
  width: 0.5%;
  background: linear-gradient(rgb(180 220 255 / 0.55), rgb(180 220 255 / 0.25));
  box-shadow: 0 0 12px rgb(180 220 255 / 0.3);
  transform-origin: top;
}
.tb-wall-room {
  left: 66%;
  right: 0;
  top: 64%;
  height: 1.2%;
}
.tb-window {
  position: absolute;
  top: 0;
  width: 13%;
  height: 1.6%;
  background: linear-gradient(90deg, #cfe6ff, #fff6e0);
  box-shadow: 0 0 20px rgb(255 240 210 / calc(var(--sun) * 0.9));
  opacity: calc(0.35 + var(--sun) * 0.65);
}
/* nur: deraza ostidan polga cho'ziladi, soat o'tgan sari qiyshayib, rangi to'q sariqqa o'tadi */
.tb-beam {
  position: absolute;
  top: 1.5%;
  width: 13%;
  height: 58%;
  transform-origin: 50% 0;
  transform: skewX(calc((var(--h) - 14.5) * -7deg)) scaleY(calc(0.7 + (var(--h) - 11) * 0.05));
  background: linear-gradient(
    to bottom,
    color-mix(in srgb, #fff4d6 calc(100% - (var(--h) - 11) * 9%), #ff9a4a) 0%,
    transparent 92%
  );
  opacity: calc(var(--sun) * 0.42);
  mix-blend-mode: soft-light;
  filter: blur(6px);
  pointer-events: none;
  transition: transform 0.9s var(--ease-out-expo), opacity 0.9s;
}
.tb-lamp {
  position: absolute;
  width: 18%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(255 190 110 / 0.55), rgb(255 150 70 / 0.12) 45%, transparent 70%);
  opacity: var(--lamps);
  mix-blend-mode: screen;
  pointer-events: none;
  transition: opacity 0.9s;
  animation: tb-lamp 5s ease-in-out infinite alternate;
}
@keyframes tb-lamp {
  to { scale: 1.08; }
}

/* stol: tashqi qatlamga GSAP kirish animatsiyasi, ichki qatlamga holatlar */
.tb-table {
  --delay: 0s;
  position: absolute;
  translate: -50% -50%;
  width: calc(2.6% + var(--s) * 0.75%);
  aspect-ratio: 1;
  transform-style: preserve-3d;
  outline: none;
  scale: 0;
  opacity: 0;
  transition:
    scale 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) var(--delay),
    opacity 0.5s var(--delay);
}
/* barmoq uchun kattaroq bosish maydoni */
.tb-table::after {
  content: '';
  position: absolute;
  inset: -45%;
}
.is-ready .tb-table {
  scale: 1;
  opacity: 1;
}
.tb-beams {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tb-table.is-rect {
  width: calc(var(--s) * 1.75%);
  aspect-ratio: 1.8;
}
.tb-table-in {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transition: transform 0.7s var(--ease-out-expo), opacity 0.5s, filter 0.5s;
}
.tb-top {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #f6eedf, #d9cbb3 70%, #b8a585);
  box-shadow: 0 4px 6px rgb(0 0 0 / 0.45), inset 0 -2px 4px rgb(0 0 0 / 0.15);
  transition: box-shadow 0.6s var(--ease-out-expo), background 0.6s;
}
.is-rect .tb-top {
  border-radius: 14%;
}
.tb-chair {
  --out: 0;
  position: absolute;
  left: 50%;
  top: 50%;
  width: 34%;
  aspect-ratio: 1.2;
  border-radius: 40% 40% 25% 25%;
  background: #2a1b14;
  box-shadow: inset 0 -2px 0 rgb(255 220 180 / 0.12), 0 2px 3px rgb(0 0 0 / 0.5);
  translate: calc(-50% + var(--cx) * (100% + var(--out) * 60%) / 0.34) calc(-50% + var(--cy) * (100% + var(--out) * 60%) / 0.34 * 1.2);
  rotate: var(--cr);
  transition: translate 0.7s var(--ease-out-expo), background 0.5s;
}
.is-rect .tb-chair {
  width: 18%;
  aspect-ratio: 1;
  translate: calc(-50% + var(--cx) * 100% / 0.18) calc(-50% + var(--cy) * (100% + var(--out) * 80%) / 0.18 / 1.8);
}
.tb-candle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 16%;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(circle, #fff7dc 20%, #ffb54a 45%, transparent 70%);
  box-shadow: 0 0 14px 6px rgb(255 170 70 / 0.55);
  opacity: 0;
  scale: 0.3;
  transition: opacity 0.5s, scale 0.6s var(--ease-out-expo);
}
.tb-pulse {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid var(--color-gold);
  opacity: 0;
  pointer-events: none;
}
.tb-tag {
  position: absolute;
  left: 50%;
  bottom: 110%;
  translate: -50% 6px;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  white-space: nowrap;
  color: var(--color-ink);
  background: rgb(251 246 238 / 0.9);
  transform: rotateX(-50deg);
  transform-origin: 50% 100%;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s, translate 0.5s var(--ease-out-expo);
}

.tb-table:hover .tb-table-in,
.tb-table:focus-visible .tb-table-in {
  transform: translateZ(10px);
}
.tb-table:hover .tb-tag,
.tb-table:focus-visible .tb-tag,
.tb-table.is-on .tb-tag {
  opacity: 1;
  translate: -50% 0;
}
.tb-table:hover .tb-chair,
.tb-table:focus-visible .tb-chair {
  --out: 0.25;
}
.tb-table:focus-visible .tb-top {
  box-shadow: 0 0 0 3px var(--color-gold), 0 4px 6px rgb(0 0 0 / 0.45);
}
.tb-table.is-on .tb-table-in {
  transform: translateZ(26px);
}
.tb-table.is-on .tb-top {
  background: radial-gradient(circle at 40% 35%, #fff8e8, #ecd7ae 70%, #c9a66b);
  box-shadow: 0 0 0 2px var(--color-gold), 0 26px 22px rgb(0 0 0 / 0.55), 0 0 40px rgb(255 180 90 / 0.45);
}
.tb-table.is-on .tb-chair {
  --out: 1;
  background: #6d1d18;
}
.tb-table.is-on .tb-candle {
  opacity: 1;
  scale: 1;
  animation: tb-flicker 0.18s ease-in-out infinite alternate;
}
@keyframes tb-flicker {
  to { scale: 0.88; opacity: 0.85; }
}
.tb-table.is-off .tb-table-in {
  opacity: 0.28;
  filter: grayscale(1);
}
.tb-table.is-off {
  cursor: not-allowed;
}

/* ── panel ──────────────────────────────────────────────── */
.tb-days {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  scrollbar-width: none;
  margin: 0 -0.25rem;
  padding: 0.25rem;
}
.tb-day {
  flex: none;
  min-width: 4.6rem;
  padding: 0.55rem 0.8rem;
  border-radius: 1rem;
  text-align: left;
  color: rgb(239 231 217 / 0.7);
  background: rgb(255 255 255 / 0.04);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.07);
  transition: background 0.5s var(--ease-out-expo), color 0.5s, box-shadow 0.5s, translate 0.5s var(--ease-out-expo);
}
.tb-day:hover {
  translate: 0 -2px;
  background: rgb(255 255 255 / 0.08);
}
.tb-day.is-on {
  color: var(--color-ink);
  background: var(--color-cream);
  box-shadow: 0 10px 24px -10px rgb(232 201 140 / 0.6);
}
.tb-range {
  --p: 0;
  --min: 0;
  appearance: none;
  height: 2rem;
  background: transparent;
  cursor: pointer;
}
.tb-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 999px;
  background:
    linear-gradient(90deg, rgb(255 255 255 / 0.06) calc(var(--min) * 100%), transparent 0),
    linear-gradient(90deg, #f3d9a4, #e8a65a 55%, #8a7bd8 85%, #4b4a8f) 0 0 / calc(var(--p) * 100%) 100% no-repeat,
    rgb(255 255 255 / 0.14);
}
.tb-range::-moz-range-track {
  height: 4px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.14);
}
.tb-range::-moz-range-progress {
  height: 4px;
  border-radius: 999px;
  background: linear-gradient(90deg, #f3d9a4, #e8a65a 55%, #8a7bd8);
}
.tb-range::-webkit-slider-thumb {
  appearance: none;
  width: 1.35rem;
  height: 1.35rem;
  margin-top: calc(-0.675rem + 2px);
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff, #f1dcb2);
  box-shadow: 0 0 0 4px rgb(232 201 140 / 0.25), 0 4px 12px rgb(0 0 0 / 0.5);
  transition: scale 0.4s var(--ease-out-expo), box-shadow 0.4s;
}
.tb-range:active::-webkit-slider-thumb {
  scale: 1.25;
  box-shadow: 0 0 0 8px rgb(232 201 140 / 0.2), 0 4px 12px rgb(0 0 0 / 0.5);
}
.tb-range::-moz-range-thumb {
  width: 1.35rem;
  height: 1.35rem;
  border: 0;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #fff, #f1dcb2);
  box-shadow: 0 0 0 4px rgb(232 201 140 / 0.25), 0 4px 12px rgb(0 0 0 / 0.5);
}
.tb-range:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 4px;
  border-radius: 999px;
}
.tb-step {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.07);
  transition: background 0.4s var(--ease-out-expo), scale 0.4s var(--ease-out-expo);
}
.tb-step:hover {
  background: rgb(255 255 255 / 0.14);
}
.tb-step:active {
  scale: 0.88;
}
.tb-sunicon {
  transition: rotate 0.8s var(--ease-out-expo);
}

.tb-field {
  position: relative;
  display: block;
}
.tb-field > span {
  display: block;
  margin-bottom: 0.35rem;
  font-size: 0.72rem;
  color: rgb(239 231 217 / 0.55);
}
.tb-field input {
  width: 100%;
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
  color: var(--color-cream);
  background: rgb(255 255 255 / 0.05);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.09);
  outline: none;
  transition: box-shadow 0.4s var(--ease-out-expo), background 0.4s;
}
.tb-field input::placeholder {
  color: rgb(239 231 217 / 0.28);
}
.tb-field input:focus {
  background: rgb(255 255 255 / 0.08);
  box-shadow: inset 0 0 0 1px rgb(232 201 140 / 0.7), 0 0 0 4px rgb(232 201 140 / 0.12);
}
.tb-field.has-err input {
  box-shadow: inset 0 0 0 1px #e0805c, 0 0 0 4px rgb(224 128 92 / 0.12);
}
.tb-field small {
  display: block;
  margin-top: 0.35rem;
  font-size: 0.72rem;
  color: #f0a27f;
}
.tb-submit {
  position: relative;
  margin-top: 0.5rem;
  padding: 0.95rem 1.4rem;
  border-radius: 999px;
  overflow: hidden;
  font-weight: 600;
  color: var(--color-ink);
  background: var(--color-cream);
  transition: scale 0.4s var(--ease-out-expo), box-shadow 0.5s;
}
.tb-submit:hover {
  box-shadow: 0 14px 30px -12px rgb(232 201 140 / 0.7);
}
.tb-submit:active {
  scale: 0.97;
}
.tb-submit-fill {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(232 201 140 / 0.6), transparent);
  translate: -100% 0;
}
.tb-submit:hover .tb-submit-fill,
.tb-submit.is-busy .tb-submit-fill {
  animation: tb-sheen 1.1s var(--ease-out-expo);
}
.tb-submit.is-busy .tb-submit-fill {
  animation-iteration-count: infinite;
}
@keyframes tb-sheen {
  to { translate: 100% 0; }
}

.tb-ticket {
  position: relative;
}
.tb-stamp {
  position: absolute;
  right: 0.5rem;
  top: 4.2rem;
  padding: 0.3rem 0.8rem;
  border: 2px solid rgb(232 201 140 / 0.7);
  border-radius: 0.4rem;
  font-family: var(--font-serif);
  font-style: italic;
  color: rgb(232 201 140 / 0.8);
  rotate: -12deg;
  pointer-events: none;
}

.tb-swap-enter-active,
.tb-swap-leave-active,
.tb-tick-enter-active,
.tb-tick-leave-active {
  transition: opacity 0.3s var(--ease-out-expo), translate 0.3s var(--ease-out-expo), filter 0.3s;
}
.tb-swap-enter-from,
.tb-tick-enter-from {
  opacity: 0;
  translate: 0 8px;
  filter: blur(4px);
}
.tb-swap-leave-to,
.tb-tick-leave-to {
  opacity: 0;
  translate: 0 -8px;
  filter: blur(4px);
}
@media (prefers-reduced-motion: reduce) {
  .tb-lamp,
  .tb-table.is-on .tb-candle {
    animation: none;
  }
}
.tb-off { display: flex; gap: 0.6rem; padding: 0.8rem 1rem; border-radius: 1rem; font-size: 0.85rem; line-height: 1.4; background: rgb(200 155 90 / 0.14); }
.tb-day.is-off { opacity: 0.38; cursor: not-allowed; }
.tb-day.is-off span:last-child { font-weight: 400; font-style: italic; }
</style>
