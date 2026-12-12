<script setup lang="ts">
/**
 * Buyurtma holati (/order/KOD).
 *  - Sarlavha holatga qarab o'zgaradi: eski so'zlar yuqoriga chiqib ketadi, yangisi pastdan ko'tariladi.
 *  - Bosqichlar yo'li: oltin chiziq keyingi bosqichga "oqib" boradi, uchida nur munchoq nafas oladi,
 *    o'tilgan bosqichlarda belgi chiziladi.
 *  - Kuzatish kodi tablodagidek aylanib to'xtaydi; nusxalash tugmasi belgiga aylanadi.
 *  - Holat har 12 soniyada o'zi yangilanadi (sahifa yashirin bo'lsa — to'xtaydi).
 */
import type { MenuItem, OrderStatus, PublicOrder } from '@ratatouille/shared';
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const route = useRoute();
const { public: config } = useRuntimeConfig();
const code = computed(() => String(route.params.code ?? '').toUpperCase());
useSeoMeta({ title: () => `${t('order.seoTitle')} — Ratatouille`, robots: 'noindex' });

const { data: menu } = await useMenu();
const byId = computed(() => {
  const m = new Map<string, MenuItem>();
  for (const c of menu.value ?? []) for (const i of c.items) m.set(i.id, i);
  return m;
});

const order = ref<PublicOrder | null>(null);
const state = ref<'loading' | 'ok' | 'missing'>('loading');
const updatedAt = ref('');

type Stage = { key: string; status: OrderStatus[]; icon: string };
const stages = computed<Stage[]>(() => {
  const all: Stage[] = [
    { key: 'sNew', status: ['new', 'accepted'], icon: 'i-lucide-receipt-text' },
    { key: 'sCooking', status: ['cooking'], icon: 'i-lucide-chef-hat' },
    { key: 'sReady', status: ['ready'], icon: 'i-lucide-bell-ring' },
    { key: 'sDelivering', status: ['delivering'], icon: 'i-lucide-bike' },
    { key: 'sDone', status: ['completed'], icon: 'i-lucide-check-check' },
  ];
  return order.value?.type === 'delivery' ? all : all.filter((s) => s.key !== 'sDelivering');
});
const stageIdx = computed(() => {
  const st = order.value?.status;
  if (!st || st === 'cancelled') return 0;
  return Math.max(0, stages.value.findIndex((s) => s.status.includes(st)));
});
const cancelled = computed(() => order.value?.status === 'cancelled');
const statusKey = computed(() => {
  const st = order.value?.status ?? 'new';
  return st.charAt(0).toUpperCase() + st.slice(1);
});
const hintKey = computed(() => {
  const st = order.value?.status ?? 'new';
  if (st === 'accepted' || st === 'new') return 'hNew';
  return `h${st.charAt(0).toUpperCase()}${st.slice(1)}`;
});

const items = computed(() =>
  (order.value?.items ?? []).map((it, i) => {
    const m = it.menuItemId ? byId.value.get(it.menuItemId) : undefined;
    return { key: it.menuItemId ?? String(i), name: pickText(it.name, lang.value), qty: it.quantity, price: it.unitPrice, src: m ? menuImage(m, true) : null };
  }),
);
const whenText = computed(() => {
  const o = order.value;
  if (!o?.scheduledFor) return t('order.asap');
  const diff = tashkentDayDiff(o.scheduledFor);
  const day = diff === 0 ? t('checkout.today') : diff === 1 ? t('checkout.tomorrow') : tashkentDate(o.scheduledFor);
  return `${day}, ${tashkentClock(o.scheduledFor)}`;
});
const typeText = computed(() => ({ pickup: t('checkout.pickup'), delivery: t('checkout.delivery'), dine_in: t('checkout.dineIn') })[order.value?.type ?? 'pickup']);

// ── Ma'lumot ─────────────────────────────────────────────────────
async function load() {
  try {
    const o = await $fetch<PublicOrder>(`/orders/${encodeURIComponent(code.value)}`, { baseURL: config.apiUrl });
    const prev = order.value?.status;
    order.value = o;
    state.value = 'ok';
    updatedAt.value = tashkentClock(new Date().toISOString());
    if (prev && prev !== o.status) await statusChanged();
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (!order.value && (status === 404 || status === 400)) state.value = 'missing';
  }
}

// ── Harakat ──────────────────────────────────────────────────────
const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
let ctx: ReturnType<typeof import('gsap').gsap.context> | undefined;
const flap = ref(false);
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

function fillTo(instant = false) {
  if (!motion) return;
  const n = stages.value.length - 1;
  const p = n ? stageIdx.value / n : 0;
  motion.gsap.to(q('.trk-fill'), { scaleX: p, duration: instant || motion.reduced ? 0 : 1.8, ease: 'expo.inOut' });
  motion.gsap.to(q('.trk-bead'), { left: `${p * 100}%`, duration: instant || motion.reduced ? 0 : 1.8, ease: 'expo.inOut' });
}

async function statusChanged() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  await gsap.to(q('.st-title .split-char'), { yPercent: -110, opacity: 0, stagger: 0.012, duration: 0.45 * d, ease: 'power2.in' });
  await nextTick();
  gsap.fromTo(q('.st-title .split-char'), { yPercent: 115, opacity: 0, rotationX: -70 }, { yPercent: 0, opacity: 1, rotationX: 0, stagger: 0.02, duration: 1.1 * d, ease: 'expo.out' });
  gsap.fromTo(q('.st-hint'), { y: 12, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.9 * d, ease: 'expo.out', clearProps: 'filter' });
  fillTo();
  const cur = q('.trk-node.is-cur')[0];
  if (cur) gsap.fromTo(cur, { scale: 0.7 }, { scale: 1, duration: 1.1 * d, ease: 'elastic.out(1, 0.45)', delay: 1.2 * d });
}

function entrance() {
  if (!motion || !root.value) return;
  const { gsap, reduced } = motion;
  ctx = gsap.context(() => {
    const d = reduced ? 0.01 : 1;
    gsap.set(q('[data-reveal]'), { opacity: 1 });
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .fromTo(q('.o-eyebrow-line'), { scaleX: 0 }, { scaleX: 1, duration: 1.2 * d, ease: 'expo.inOut' }, 0)
      .fromTo(q('.o-eyebrow-text'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.3em', opacity: 1, duration: 1.3 * d }, 0.1)
      .fromTo(q('.st-title .split-char'), { yPercent: 118, rotationX: -80, opacity: 0, transformOrigin: '50% 100%' }, { yPercent: 0, rotationX: 0, opacity: 1, stagger: 0.02, duration: 1.3 * d }, 0.15)
      .fromTo(q('.st-hint'), { y: 18, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1 * d, clearProps: 'filter' }, 0.6)
      .fromTo(q('.code-card'), { y: 40, opacity: 0, rotationX: -18, transformPerspective: 1000, transformOrigin: '50% 0%' }, { y: 0, opacity: 1, rotationX: 0, duration: 1.3 * d, clearProps: 'transform' }, 0.35)
      .add(() => (flap.value = true), 0.55)
      .fromTo(q('.live-pill'), { y: -10, opacity: 0, scale: 0.9 }, { y: 0, opacity: 1, scale: 1, duration: 0.9 * d }, 0.9)
      .fromTo(q('.track'), { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2 * d }, 0.6)
      .fromTo(q('.trk-line'), { scaleX: 0 }, { scaleX: 1, duration: 1.4 * d, ease: 'expo.inOut' }, 0.75)
      .fromTo(q('.trk-node'), { y: 20, opacity: 0, scale: 0.6 }, { y: 0, opacity: 1, scale: 1, stagger: 0.1, duration: 1 * d, ease: 'back.out(1.8)' }, 0.85)
      .add(() => fillTo(), 1.2)
      .fromTo(q('.o-card'), { y: 60, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, duration: 1.2 * d }, 0.95)
      .fromTo(q('.o-item'), { x: -24, opacity: 0, filter: 'blur(5px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 0.9 * d, clearProps: 'filter' }, 1.15)
      .fromTo(q('.o-item .o-thumb'), { rotation: -130, scale: 0.6 }, { rotation: 0, scale: 1, stagger: 0.06, duration: 1.3 * d }, 1.15)
      .fromTo(q('.o-fact'), { y: 14, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.8 * d }, 1.25);
    if (!reduced) gsap.to(q('.trk-bead-glow'), { scale: 1.7, opacity: 0, duration: 1.6, ease: 'power2.out', repeat: -1 });
  }, root.value);
}

// Nusxalash
const copied = ref(false);
async function copy(e: MouseEvent) {
  try {
    await navigator.clipboard.writeText(code.value);
  } catch {
    return;
  }
  copied.value = true;
  if (motion && !motion.reduced) motion.gsap.fromTo(e.currentTarget, { scale: 0.86 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.45)' });
  setTimeout(() => (copied.value = false), 1800);
}

const tone = useHeaderTone();
const title = useHeaderTitle();
const chapter = useStoryChapter();
let poll: ReturnType<typeof setInterval> | undefined;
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
    if (!document.hidden && state.value === 'ok' && !['completed', 'cancelled'].includes(order.value?.status ?? '')) load();
  }, 12_000);
});
onBeforeUnmount(() => {
  ctx?.revert();
  clearInterval(poll);
});
</script>

<template>
  <main ref="root" class="o-page relative min-h-svh overflow-x-clip text-ink">
    <template v-if="state === 'ok' && order">
      <section class="mx-auto grid max-w-[1320px] items-end gap-10 px-6 pt-36 md:px-10 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <p class="flex items-center gap-4" data-reveal>
            <span class="o-eyebrow-line h-px w-14 origin-left bg-wine/60" />
            <span class="o-eyebrow-text text-[0.72rem] font-semibold tracking-[0.3em] text-wine uppercase">{{ t('order.eyebrow', { n: order.number }) }}</span>
          </p>
          <SplitText :key="statusKey" :text="t(`order.t${statusKey}`)" tag="h1" chars class="st-title mt-6 block font-serif text-[clamp(2.8rem,5.4vw,5.4rem)] leading-[0.95] font-medium [perspective:800px]" :class="cancelled ? 'text-wine' : 'text-ink'" data-reveal />
          <p :key="hintKey" class="st-hint mt-5 max-w-[32rem] text-[1.05rem] leading-relaxed text-ink/60" data-reveal>{{ t(`order.${hintKey}`) }}</p>
        </div>

        <div class="code-card" data-reveal>
          <div class="flex items-center justify-between gap-6">
            <span class="text-[0.66rem] font-semibold tracking-[0.24em] text-ink/50 uppercase">{{ t('order.code') }}</span>
            <span v-if="!cancelled && order.status !== 'completed'" class="live-pill"><span class="live-dot" />{{ t('order.live') }}</span>
          </div>
          <div class="mt-4 flex items-center gap-4">
            <CheckoutCodeFlap :code="order.code" :play="flap" size="lg" />
            <button type="button" class="copy" :aria-label="t('order.copy')" data-cursor="link" @click="copy">
              <Transition name="swap" mode="out-in">
                <UIcon :key="String(copied)" :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-4" />
              </Transition>
            </button>
          </div>
          <p class="mt-3 h-4 text-xs text-ink/45" aria-live="polite">
            <Transition name="swap" mode="out-in">
              <span :key="copied ? 'c' : updatedAt">{{ copied ? t('order.copied') : t('order.updated', { t: updatedAt }) }}</span>
            </Transition>
          </p>
        </div>
      </section>

      <!-- Bosqichlar yo'li -->
      <section class="mx-auto mt-14 max-w-[1320px] px-6 md:px-10">
        <div class="track" :class="{ 'is-off': cancelled }" :style="{ '--n': stages.length * 2 }" data-reveal>
          <div class="trk-rail">
            <span class="trk-line" />
            <span class="trk-fill" />
            <span v-if="!cancelled" class="trk-bead"><span class="trk-bead-glow" /></span>
          </div>
          <ol class="trk-nodes" :style="{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }">
            <li v-for="(s, i) in stages" :key="s.key" class="trk-node" :class="{ 'is-done': !cancelled && i < stageIdx, 'is-cur': !cancelled && i === stageIdx }">
              <span class="trk-dot">
                <UIcon :name="i < stageIdx && !cancelled ? 'i-lucide-check' : s.icon" class="size-[1.1rem]" />
              </span>
              <span class="mt-3 block text-[0.72rem] font-semibold tracking-[0.16em] uppercase">{{ t(`order.${s.key}`) }}</span>
            </li>
          </ol>
        </div>
      </section>

      <!-- Tafsilotlar -->
      <section class="mx-auto mt-10 grid max-w-[1320px] gap-6 px-6 pb-28 md:px-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div class="o-card" data-reveal>
          <h2 class="font-serif text-[1.9rem] leading-none">{{ t('order.items') }}</h2>
          <ul class="mt-5 grid gap-1">
            <li v-for="it in items" :key="it.key" class="o-item">
              <span class="o-thumb"><MenuPlate :src="it.src" :name="it.name" small /></span>
              <span class="min-w-0 flex-1 truncate font-serif text-[1.2rem]">{{ it.name }}</span>
              <span class="text-sm text-ink/45 tabular-nums">× {{ it.qty }}</span>
              <span class="w-28 text-right text-sm tabular-nums">{{ formatPrice(it.price * it.qty, lang) }}</span>
            </li>
          </ul>
          <dl class="mt-5 grid gap-2 border-t border-dashed border-ink/15 pt-5 text-sm">
            <div class="flex justify-between"><dt class="text-ink/55">{{ t('checkout.subtotal') }}</dt><dd class="tabular-nums">{{ formatPrice(order.subtotal, lang) }}</dd></div>
            <div v-if="order.type === 'delivery'" class="flex justify-between"><dt class="text-ink/55">{{ t('checkout.deliveryFee') }}</dt><dd class="tabular-nums">{{ formatPrice(order.deliveryFee, lang) }}</dd></div>
            <div class="mt-2 flex items-baseline justify-between">
              <dt class="text-xs tracking-[0.2em] text-ink/55 uppercase">{{ t('order.total') }}</dt>
              <dd class="font-serif text-[2.2rem] leading-none text-wine italic tabular-nums">{{ formatPrice(order.total, lang) }}</dd>
            </div>
          </dl>
        </div>

        <div class="o-card o-facts" data-reveal>
          <div class="o-fact"><UIcon name="i-lucide-route" class="o-fact-ico" /><div><dt>{{ t('order.type') }}</dt><dd>{{ typeText }}</dd></div></div>
          <div class="o-fact"><UIcon name="i-lucide-clock-3" class="o-fact-ico" /><div><dt>{{ t('order.when') }}</dt><dd>{{ whenText }}</dd></div></div>
          <div class="o-fact"><UIcon name="i-lucide-user-round" class="o-fact-ico" /><div><dt>{{ t('order.contact') }}</dt><dd>{{ order.customerName }} · <span class="tabular-nums">{{ order.phoneMasked }}</span></dd></div></div>
          <div v-if="order.address" class="o-fact"><UIcon name="i-lucide-map-pin" class="o-fact-ico" /><div><dt>{{ t('checkout.address') }}</dt><dd>{{ order.address }}</dd></div></div>
          <div class="o-fact"><UIcon name="i-lucide-calendar-check" class="o-fact-ico" /><div><dt>{{ t('order.placed') }}</dt><dd class="tabular-nums">{{ tashkentClock(order.createdAt) }}</dd></div></div>
          <p class="o-fact mt-2 flex items-center gap-2 text-xs text-ink/50"><UIcon name="i-lucide-wallet" class="size-3.5" />{{ t('checkout.payNote') }}</p>
        </div>
      </section>
    </template>

    <div v-else-if="state === 'missing'" class="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center px-6 text-center">
      <CheckoutCodeFlap :code="code.slice(0, 6) || '------'" :play="false" size="md" data-reveal />
      <h1 class="mt-8 font-serif text-5xl" data-reveal>{{ t('order.notFound') }}</h1>
      <p class="mt-3 text-ink/60" data-reveal>{{ t('order.notFoundText') }}</p>
      <div class="mt-8" data-reveal><RButton :label="t('order.again')" to="/menu" variant="wine" /></div>
    </div>

    <div v-else class="flex min-h-svh items-center justify-center" aria-busy="true">
      <span class="loader" />
    </div>
  </main>
</template>

<style scoped>
.o-page { background: radial-gradient(120% 70% at 85% 0%, rgb(255 251 244) 0%, transparent 60%), var(--color-cream); }
.code-card {
  padding: 1.4rem 1.5rem 1.1rem;
  border-radius: 1.75rem;
  background: rgb(255 255 255 / 0.55);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  backdrop-filter: blur(20px) saturate(160%);
  box-shadow: inset 0 1px 0 rgb(255 255 255), inset 0 0 0 1px rgb(255 255 255 / 0.7), 0 40px 80px -50px rgb(42 26 23 / 0.6);
}
.live-pill { display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.3rem 0.7rem; border-radius: 9999px; font-size: 0.66rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: #3d7d4a; background: rgb(90 164 105 / 0.12); }
.live-dot { position: relative; width: 0.45rem; height: 0.45rem; border-radius: 9999px; background: #5aa469; }
.live-dot::after { content: ''; position: absolute; inset: -4px; border-radius: inherit; border: 1px solid #5aa469; animation: ping 2s var(--ease-out-expo) infinite; }
@keyframes ping { from { opacity: 0.9; scale: 0.5; } to { opacity: 0; scale: 1.7; } }
.copy { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); transition: background-color 0.3s; }
.copy:hover { background: rgb(42 26 23 / 0.12); }

.track {
  position: relative;
  padding: 2.25rem 2rem 1.75rem;
  border-radius: 2rem;
  background: rgb(255 255 255 / 0.45);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.8);
}
.trk-rail { position: absolute; top: calc(2.25rem + 1.5rem); left: calc(2rem + (100% - 4rem) / var(--n, 8)); right: calc(2rem + (100% - 4rem) / var(--n, 8)); height: 2px; }
.trk-nodes { position: relative; display: grid; text-align: center; }
.trk-line { position: absolute; inset: 0; background: rgb(42 26 23 / 0.1); transform-origin: 0 50%; }
.trk-fill { position: absolute; inset: 0; background: linear-gradient(90deg, var(--color-gold), var(--color-wine)); transform: scaleX(0); transform-origin: 0 50%; }
.trk-bead { position: absolute; top: 50%; left: 0; width: 0.7rem; height: 0.7rem; margin: -0.35rem 0 0 -0.35rem; border-radius: 9999px; background: var(--color-wine); box-shadow: 0 0 0 4px rgb(106 26 28 / 0.15); }
.trk-bead-glow { position: absolute; inset: -6px; border-radius: inherit; border: 1px solid var(--color-wine); }
.trk-node { display: flex; flex-direction: column; align-items: center; color: rgb(42 26 23 / 0.4); transition: color 0.8s; }
.trk-dot {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border-radius: 9999px;
  background: var(--color-cream);
  box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.12);
  transition: background-color 0.8s var(--ease-out-expo), color 0.8s, box-shadow 0.8s;
}
.trk-node.is-done { color: var(--color-ink); }
.trk-node.is-done .trk-dot { background: var(--color-gold); color: var(--color-ink); box-shadow: none; }
.trk-node.is-cur { color: var(--color-wine); }
.trk-node.is-cur .trk-dot { background: var(--color-wine); color: var(--color-cream); box-shadow: 0 0 0 6px rgb(106 26 28 / 0.1), 0 18px 30px -14px rgb(106 26 28 / 0.8); }
.track.is-off { opacity: 0.55; filter: grayscale(1); }

.o-card {
  padding: 1.9rem 1.9rem 1.7rem;
  border-radius: 1.9rem;
  background: rgb(255 255 255 / 0.5);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.8), 0 40px 80px -60px rgb(42 26 23 / 0.5);
}
.o-item { display: flex; align-items: center; gap: 1rem; padding: 0.45rem 0.4rem; border-radius: 1rem; transition: background-color 0.4s; }
.o-item:hover { background: rgb(42 26 23 / 0.035); }
.o-thumb { width: 3.4rem; flex-shrink: 0; }
.o-facts { display: grid; align-content: start; gap: 1.3rem; }
.o-fact { display: flex; gap: 1rem; }
.o-fact-ico { width: 1.15rem; height: 1.15rem; margin-top: 0.15rem; flex-shrink: 0; color: var(--color-gold); }
.o-fact dt { font-size: 0.66rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.o-fact dd { margin-top: 0.2rem; font-size: 1.02rem; }

.loader { width: 2.4rem; height: 2.4rem; border-radius: 9999px; border: 1px solid rgb(106 26 28 / 0.15); border-top-color: var(--color-wine); animation: spin 1s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.swap-enter-active, .swap-leave-active { transition: opacity 0.25s, translate 0.35s var(--ease-out-expo); }
.swap-enter-from { opacity: 0; translate: 0 6px; }
.swap-leave-to { opacity: 0; translate: 0 -6px; }
</style>
