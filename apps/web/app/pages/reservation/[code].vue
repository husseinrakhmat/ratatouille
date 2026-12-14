<script setup lang="ts">
/**
 * Band qilish holati (/reservation/KOD).
 * Restoran stolidagi nom kartochkasi kabi: katta sana, vaqt, mehmonlar va stol.
 * Xodim tasdiqlashi bilan kartaga oltin muhr "bosiladi" — sahifa har 15 soniyada o'zi yangilanadi.
 */
import type { PublicReservation, ReservationStatus } from '@ratatouille/shared';

const { t, locale } = useI18n();
const route = useRoute();
const { public: config } = useRuntimeConfig();
const code = computed(() => String(route.params.code ?? '').toUpperCase());
useSeoMeta({ title: () => `${t('rsv.seoTitle')} — Ratatouille`, robots: 'noindex' });

const r = ref<PublicReservation | null>(null);
const state = ref<'loading' | 'ok' | 'missing'>('loading');
const STEPS: { key: string; status: ReservationStatus[] }[] = [
  { key: 'sPending', status: ['pending'] },
  { key: 'sConfirmed', status: ['confirmed'] },
  { key: 'sSeated', status: ['seated', 'completed'] },
];
const stepIdx = computed(() => Math.max(0, STEPS.findIndex((s) => s.status.includes(r.value?.status ?? 'pending'))));
const off = computed(() => r.value?.status === 'cancelled' || r.value?.status === 'no_show');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const confirmed = computed(() => ['confirmed', 'seated', 'completed'].includes(r.value?.status ?? ''));

const intl = computed(() => (locale.value === 'en' ? 'en-GB' : locale.value === 'ru' ? 'ru-RU' : 'uz-UZ'));
const when = computed(() => {
  if (!r.value) return { day: '', date: '', time: '' };
  const d = new Date(r.value.startsAt);
  const o = { timeZone: 'Asia/Tashkent' } as const;
  return {
    day: d.toLocaleDateString(intl.value, { ...o, weekday: 'long' }),
    date: d.toLocaleDateString(intl.value, { ...o, day: 'numeric', month: 'long' }),
    time: d.toLocaleTimeString('ru-RU', { ...o, hour: '2-digit', minute: '2-digit' }),
  };
});

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

async function load() {
  try {
    const prev = r.value?.status;
    r.value = await $fetch<PublicReservation>(`/reservations/${encodeURIComponent(code.value)}`, { baseURL: config.apiUrl });
    state.value = 'ok';
    if (prev && prev !== r.value.status) {
      await nextTick();
      changed();
    }
  } catch (e) {
    const s = (e as { statusCode?: number }).statusCode;
    if (!r.value && (s === 404 || s === 400)) state.value = 'missing';
  }
}

function stamp(delay = 0) {
  if (!motion) return;
  if (motion.reduced) return void motion.gsap.set(q('.seal'), { opacity: 1 });
  motion.gsap.fromTo(q('.seal'), { scale: 2.4, rotation: -40, opacity: 0 }, { scale: 1, rotation: -14, opacity: 1, duration: 0.7, ease: 'back.out(2.4)', delay });
  motion.gsap.fromTo(q('.card'), { y: 0 }, { keyframes: [{ y: 4, duration: 0.08 }, { y: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)' }], delay: delay + 0.35 });
}

function changed() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.fromTo(q('.st-title .split-char'), { yPercent: 115, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.02, duration: 1.1 * d, ease: 'expo.out' });
  gsap.fromTo(q('.st-hint'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9 * d, ease: 'expo.out' });
  gsap.to(q('.steps-fill'), { scaleX: stepIdx.value / (STEPS.length - 1), duration: 1.6 * d, ease: 'expo.inOut' });
  if (confirmed.value) stamp(0.4);
}

function entrance() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.set(q('[data-reveal]'), { opacity: 1 });
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.r-eyebrow-line'), { scaleX: 0 }, { scaleX: 1, duration: 1.2 * d, ease: 'expo.inOut' }, 0)
    .fromTo(q('.r-eyebrow-text'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.3em', opacity: 1, duration: 1.3 * d }, 0.1)
    .fromTo(q('.st-title .split-char'), { yPercent: 118, rotationX: -80, opacity: 0, transformOrigin: '50% 100%' }, { yPercent: 0, rotationX: 0, opacity: 1, stagger: 0.02, duration: 1.3 * d }, 0.15)
    .fromTo(q('.st-hint'), { y: 18, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1 * d, clearProps: 'filter' }, 0.6)
    .fromTo(q('.steps'), { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1 * d }, 0.5)
    .fromTo(q('.steps-fill'), { scaleX: 0 }, { scaleX: stepIdx.value / (STEPS.length - 1), duration: 1.6 * d, ease: 'expo.inOut' }, 0.9)
    // Kartochka stolga qo'yilgandek: orqaga egilgan holatdan tik turadi
    .fromTo(q('.card'), { rotationX: 70, y: 80, opacity: 0, transformPerspective: 1400, transformOrigin: '50% 100%' }, { rotationX: 0, y: 0, opacity: 1, duration: 1.6 * d }, 0.3)
    .fromTo(q('.card [data-c]'), { y: 14, opacity: 0, filter: 'blur(5px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 0.9 * d, clearProps: 'filter' }, 0.8);
  if (confirmed.value) stamp(1.4);
}

let poll: ReturnType<typeof setInterval> | undefined;
const tone = useHeaderTone();
const title = useHeaderTitle();
const chapter = useStoryChapter();
onMounted(async () => {
  tone.value = 'dark';
  title.value = '';
  chapter.value = 3;
  motion = useMotion();
  await load();
  await nextTick();
  if (state.value === 'ok') onIntroDone(entrance);
  else if (state.value === 'missing') onIntroDone(() => motion?.gsap.fromTo(q('[data-reveal]'), { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.1, duration: 1.1, ease: 'expo.out' }));
  poll = setInterval(() => {
    if (!document.hidden && state.value === 'ok' && !['completed', 'cancelled', 'no_show'].includes(r.value?.status ?? '')) load();
  }, 15_000);
});
onBeforeUnmount(() => clearInterval(poll));
</script>

<template>
  <main ref="root" class="r-page relative min-h-svh overflow-x-clip text-ink">
    <div v-if="state === 'ok' && r" class="mx-auto grid max-w-[1200px] items-center gap-14 px-6 pt-36 pb-28 md:px-10 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div>
        <p class="flex items-center gap-4" data-reveal>
          <span class="r-eyebrow-line h-px w-14 origin-left bg-wine/60" />
          <span class="r-eyebrow-text text-[0.72rem] font-semibold tracking-[0.3em] text-wine uppercase">{{ t('rsv.eyebrow') }} · {{ r.code }}</span>
        </p>
        <SplitText :key="r.status" :text="t(`rsv.t${cap(r.status)}`)" tag="h1" chars class="st-title mt-6 block font-serif text-[clamp(2.8rem,5.2vw,5.2rem)] leading-[0.95] font-medium [perspective:800px]" :class="off ? 'text-wine' : 'text-ink'" data-reveal />
        <p :key="`h-${r.status}`" class="st-hint mt-5 max-w-[30rem] text-[1.05rem] leading-relaxed text-ink/60" data-reveal>{{ t(`rsv.h${cap(r.status)}`) }}</p>

        <div class="steps mt-12" :class="{ 'is-off': off }" data-reveal>
          <div class="steps-rail"><span class="steps-fill" /></div>
          <ol class="grid grid-cols-3">
            <li v-for="(s, i) in STEPS" :key="s.key" class="step" :class="{ 'is-done': !off && i < stepIdx, 'is-cur': !off && i === stepIdx }">
              <span class="step-dot"><UIcon v-if="!off && i < stepIdx" name="i-lucide-check" class="size-3.5" /></span>
              <span class="mt-3 block text-[0.7rem] font-semibold tracking-[0.16em] uppercase">{{ t(`rsv.${s.key}`) }}</span>
            </li>
          </ol>
        </div>
      </div>

      <!-- Stol ustidagi nom kartochkasi -->
      <div class="card" data-reveal>
        <span class="seal" :class="{ 'is-on': confirmed }" aria-hidden="true"><span>{{ t('rsv.sConfirmed') }}</span></span>
        <p class="text-center text-[0.62rem] font-semibold tracking-[0.34em] text-gold uppercase" data-c>Ratatouille</p>
        <p class="mt-6 text-center font-serif text-[1.3rem] text-ink/60 italic capitalize" data-c>{{ when.day }}</p>
        <p class="text-center font-serif text-[3.2rem] leading-none" data-c>{{ when.date }}</p>
        <p class="mt-3 text-center text-[2rem] font-light tracking-[-0.02em] text-wine tabular-nums" data-c>{{ when.time }}</p>
        <div class="card-rule" data-c />
        <dl class="grid grid-cols-2 gap-5 text-center">
          <div data-c><dt class="lbl">{{ t('rsv.guests') }}</dt><dd class="mt-1 font-serif text-2xl">{{ r.partySize }}</dd></div>
          <div data-c>
            <dt class="lbl">{{ r.table ? t('rsv.table') : t('rsv.preferred') }}</dt>
            <dd class="mt-1 font-serif text-2xl">{{ (r.table ?? r.preferredTable)?.label ?? '—' }}</dd>
          </div>
        </dl>
        <p v-if="!r.table && !off" class="mt-4 text-center text-xs text-ink/45" data-c>{{ t('rsv.assignedSoon') }}</p>
        <p class="mt-6 text-center text-xs text-ink/50" data-c>{{ r.guestName }} · <span class="tabular-nums">{{ r.phoneMasked }}</span></p>
      </div>
    </div>

    <div v-else-if="state === 'missing'" class="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center px-6 text-center">
      <h1 class="font-serif text-5xl" data-reveal>{{ t('rsv.notFound') }}</h1>
      <p class="mt-3 text-ink/60" data-reveal>{{ t('rsv.notFoundText') }}</p>
      <div class="mt-8" data-reveal><RButton :label="t('rsv.again')" to="/#tables" variant="wine" /></div>
    </div>

    <div v-else class="flex min-h-svh items-center justify-center" aria-busy="true"><span class="loader" /></div>
  </main>
</template>

<style scoped>
.r-page { background: radial-gradient(120% 70% at 85% 0%, rgb(255 251 244) 0%, transparent 60%), var(--color-cream); }
.steps { position: relative; max-width: 34rem; }
.steps-rail { position: absolute; top: 0.6rem; left: calc(100% / 6); right: calc(100% / 6); height: 2px; background: rgb(42 26 23 / 0.1); }
.steps-fill { position: absolute; inset: 0; background: linear-gradient(90deg, var(--color-gold), var(--color-wine)); transform: scaleX(0); transform-origin: 0 50%; }
.step { display: flex; flex-direction: column; align-items: center; color: rgb(42 26 23 / 0.4); text-align: center; }
.step-dot { position: relative; display: grid; place-items: center; width: 1.25rem; height: 1.25rem; border-radius: 9999px; background: var(--color-cream); box-shadow: inset 0 0 0 1.5px rgb(42 26 23 / 0.2); transition: background-color 0.8s, box-shadow 0.8s, color 0.8s; }
.step.is-done { color: var(--color-ink); }
.step.is-done .step-dot { background: var(--color-gold); color: var(--color-ink); box-shadow: none; }
.step.is-cur { color: var(--color-wine); }
.step.is-cur .step-dot { background: var(--color-wine); box-shadow: 0 0 0 6px rgb(106 26 28 / 0.12); }
.steps.is-off { opacity: 0.5; filter: grayscale(1); }

.card {
  position: relative;
  padding: 2.6rem 2.4rem 2.2rem;
  border-radius: 0.6rem;
  background: linear-gradient(180deg, #fffdf8, #f8f1e4);
  box-shadow: 0 1px 0 #fff inset, 0 0 0 1px rgb(42 26 23 / 0.06), 0 60px 90px -50px rgb(42 26 23 / 0.6), 0 18px 30px -24px rgb(42 26 23 / 0.4);
}
/* ikki qavatli chet — bosmaxona kartochkasidek */
.card::before { content: ''; position: absolute; inset: 0.65rem; border: 1px solid rgb(200 155 90 / 0.45); border-radius: 0.3rem; pointer-events: none; }
.card-rule { height: 1px; margin: 1.6rem 0 1.4rem; background: linear-gradient(90deg, transparent, rgb(200 155 90 / 0.7), transparent); }
.lbl { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.seal {
  position: absolute;
  top: -1.4rem;
  right: -1.4rem;
  display: grid;
  place-items: center;
  width: 6.2rem;
  height: 6.2rem;
  border-radius: 9999px;
  background: radial-gradient(circle at 35% 30%, #e6c58f, var(--color-gold) 55%, #9c7438);
  box-shadow: inset 0 0 0 3px rgb(255 255 255 / 0.25), inset 0 -6px 12px rgb(0 0 0 / 0.2), 0 14px 26px -10px rgb(106 70 20 / 0.7);
  opacity: 0;
  transform: rotate(-14deg);
}
.seal span { max-width: 4.6rem; font-family: var(--font-serif); font-size: 0.95rem; font-style: italic; line-height: 1.05; text-align: center; color: #4a3010; }
.seal::after { content: ''; position: absolute; inset: 0.45rem; border-radius: inherit; border: 1px dashed rgb(74 48 16 / 0.45); }
.loader { width: 2.4rem; height: 2.4rem; border-radius: 9999px; border: 1px solid rgb(106 26 28 / 0.15); border-top-color: var(--color-wine); animation: spin 1s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
</style>
