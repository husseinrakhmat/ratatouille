<script setup lang="ts">
/**
 * Admin bosh paneli: bugungi ko'rsatkichlar (Toshkent kuni bo'yicha) va oxirgi buyurtmalar.
 * Raqamlar yangi qiymatga sanab boradi; ma'lumot har 20 soniyada o'zi yangilanadi.
 */
import type { AdminSummary, OrderStatus } from '@ratatouille/shared';
import { formatPrice } from '@ratatouille/shared/i18n';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Bosh panel — Ratatouille admin', robots: 'noindex' });

const { me, api } = useAdmin();
const data = ref<AdminSummary | null>(null);
const failed = ref(false);
const shown = reactive({ ordersToday: 0, revenueToday: 0, activeOrders: 0, pendingReservations: 0 });

const greeting = computed(() => {
  const h = new Date(Date.now() + 5 * 3_600_000).getUTCHours();
  const part = h < 5 ? 'Xayrli tun' : h < 12 ? 'Xayrli tong' : h < 18 ? 'Xayrli kun' : 'Xayrli kech';
  const name = me.value?.fullName?.split(' ')[0];
  return name ? `${part}, ${name}` : part;
});

const STATUS: Record<OrderStatus, { label: string; tone: string }> = {
  new: { label: 'Yangi', tone: 'wine' },
  accepted: { label: 'Tasdiqlandi', tone: 'gold' },
  cooking: { label: 'Tayyorlanmoqda', tone: 'gold' },
  ready: { label: 'Tayyor', tone: 'green' },
  delivering: { label: "Yo'lda", tone: 'gold' },
  completed: { label: 'Topshirildi', tone: 'muted' },
  cancelled: { label: 'Bekor', tone: 'muted' },
};
const TYPE: Record<string, string> = { pickup: 'Olib ketish', delivery: 'Yetkazish', dine_in: 'Zalda' };
/** "173 000 so'm" → katta raqam va kichik birlik alohida. */
const money = (v: number) => {
  const f = formatPrice(v, 'uz');
  const i = f.lastIndexOf(' ');
  return { n: f.slice(0, i), u: f.slice(i + 1) };
};
const clock = (iso: string) => {
  const t = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  return `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
};

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

function roll() {
  if (!data.value) return;
  for (const k of Object.keys(shown) as (keyof typeof shown)[]) {
    const target = data.value[k];
    if (!motion || motion.reduced) {
      shown[k] = target;
      continue;
    }
    const o = { v: shown[k] };
    motion.gsap.to(o, { v: target, duration: 1.6, ease: 'expo.out', overwrite: true, onUpdate: () => (shown[k] = Math.round(o.v)) });
  }
}

async function load(first = false) {
  try {
    const prevTop = data.value?.recent[0]?.code;
    data.value = await api<AdminSummary>('/admin/summary');
    failed.value = false;
    roll();
    await nextTick();
    if (first) return entrance();
    // Yangi buyurtma kelsa — ro'yxat boshida yorug'lik bilan paydo bo'ladi
    if (prevTop && data.value.recent[0]?.code !== prevTop && motion && !motion.reduced) {
      motion.gsap.fromTo(q('.row')[0] ?? null, { backgroundColor: 'rgba(200,155,90,0.28)', x: -16 }, { backgroundColor: 'rgba(200,155,90,0)', x: 0, duration: 2, ease: 'expo.out' });
    }
  } catch {
    failed.value = true;
  }
}

function entrance() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.hello'), { y: 16, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1 * d, clearProps: 'filter' }, 0.2)
    .fromTo(q('.kpi'), { y: 50, opacity: 0, rotationX: -18, transformPerspective: 1000, transformOrigin: '50% 100%' }, { y: 0, opacity: 1, rotationX: 0, stagger: 0.08, duration: 1.3 * d, clearProps: 'transform' }, 0.3)
    .fromTo(q('.kpi-line'), { scaleX: 0 }, { scaleX: 1, stagger: 0.08, duration: 1.4 * d, ease: 'expo.inOut' }, 0.6)
    .fromTo(q('.panel'), { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.1, duration: 1.2 * d }, 0.55)
    .fromTo(q('.row'), { x: -20, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.9 * d }, 0.8);
}

/** Karta sichqonchaga qarab ozgina egiladi, ustida yorug'lik yuradi. */
function tilt(e: PointerEvent) {
  if (!motion || motion.reduced || e.pointerType !== 'mouse') return;
  const el = e.currentTarget as HTMLElement;
  const b = el.getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width;
  const y = (e.clientY - b.top) / b.height;
  el.style.setProperty('--mx', `${x * 100}%`);
  el.style.setProperty('--my', `${y * 100}%`);
  motion.gsap.to(el, { rotationY: (x - 0.5) * 8, rotationX: -(y - 0.5) * 6, transformPerspective: 900, duration: 0.8, ease: 'power3.out' });
}
function untilt(e: PointerEvent) {
  motion?.gsap.to(e.currentTarget as HTMLElement, { rotationY: 0, rotationX: 0, duration: 1, ease: 'expo.out' });
}

let poll: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  motion = useMotion();
  load(true);
  poll = setInterval(() => !document.hidden && load(), 20_000);
});
onBeforeUnmount(() => clearInterval(poll));
</script>

<template>
  <AdminShell title="Bosh panel" eyebrow="Bugun">
    <div ref="root">
      <p class="hello -mt-2 mb-8 text-[1.05rem] text-ink/55">{{ greeting }}. Restoranda bugun nimalar bo'layotgani — bir qarashda.</p>

      <p v-if="failed && !data" class="panel flex items-center gap-3 text-sm text-wine"><UIcon name="i-lucide-wifi-off" class="size-4" />Ma'lumotni yuklab bo'lmadi. Internetni tekshirib, sahifani yangilang.</p>

      <template v-if="data">
        <div class="grid grid-cols-4 gap-4">
          <div class="kpi" @pointermove="tilt" @pointerleave="untilt">
            <span class="kpi-ico"><UIcon name="i-lucide-receipt-text" class="size-4" /></span>
            <p class="kpi-label">Bugungi buyurtmalar</p>
            <p class="kpi-num tabular-nums">{{ shown.ordersToday }}</p>
            <span class="kpi-line" />
          </div>
          <div class="kpi is-dark" @pointermove="tilt" @pointerleave="untilt">
            <span class="kpi-ico"><UIcon name="i-lucide-banknote" class="size-4" /></span>
            <p class="kpi-label">Bugungi tushum</p>
            <p class="kpi-num tabular-nums">{{ money(shown.revenueToday).n }}<span class="kpi-unit">{{ money(shown.revenueToday).u }}</span></p>
            <span class="kpi-line" />
          </div>
          <div class="kpi" @pointermove="tilt" @pointerleave="untilt">
            <span class="kpi-ico"><UIcon name="i-lucide-flame" class="size-4" /></span>
            <p class="kpi-label">Hozir jarayonda</p>
            <p class="kpi-num tabular-nums">{{ shown.activeOrders }}</p>
            <span class="kpi-line" />
          </div>
          <div class="kpi" @pointermove="tilt" @pointerleave="untilt">
            <span class="kpi-ico"><UIcon name="i-lucide-calendar-clock" class="size-4" /></span>
            <p class="kpi-label">Tasdiq kutayotgan band qilishlar</p>
            <p class="kpi-num tabular-nums">{{ shown.pendingReservations }}</p>
            <span class="kpi-line" />
          </div>
        </div>

        <div class="mt-6 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
          <section class="panel">
            <div class="flex items-baseline justify-between">
              <h2 class="font-serif text-[1.8rem] leading-none">Oxirgi buyurtmalar</h2>
              <span class="flex items-center gap-2 text-[0.66rem] font-semibold tracking-[0.2em] text-ink/45 uppercase"><span class="live" />Jonli</span>
            </div>
            <ul v-if="data.recent.length" class="mt-5 grid gap-1">
              <li v-for="r in data.recent" :key="r.code">
                <a :href="`/order/${r.code}`" target="_blank" rel="noopener" class="row">
                  <span class="w-16 font-serif text-lg text-wine italic tabular-nums">#{{ r.number }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[0.95rem]">{{ r.customerName }}</span>
                    <span class="text-xs text-ink/45">{{ TYPE[r.type] }} · {{ clock(r.createdAt) }}</span>
                  </span>
                  <span class="badge" :class="`is-${STATUS[r.status].tone}`">{{ STATUS[r.status].label }}</span>
                  <span class="w-32 text-right text-sm tabular-nums">{{ formatPrice(r.total, 'uz') }}</span>
                  <UIcon name="i-lucide-arrow-up-right" class="row-arrow size-4" />
                </a>
              </li>
            </ul>
            <div v-else class="flex flex-col items-center py-14 text-center">
              <svg class="empty" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" /><circle cx="60" cy="60" r="32" /></svg>
              <p class="mt-5 font-serif text-2xl">Hali buyurtma yo'q</p>
              <p class="mt-1.5 max-w-[22rem] text-sm text-ink/55">Saytdan birinchi buyurtma tushishi bilan shu yerda o'zi paydo bo'ladi.</p>
            </div>
          </section>

          <section class="panel">
            <h2 class="font-serif text-[1.8rem] leading-none">Menyu</h2>
            <p class="mt-5 text-[3.2rem] font-light leading-none tracking-[-0.03em] text-wine tabular-nums">{{ data.dishesAvailable }}</p>
            <p class="mt-2 text-sm text-ink/55">ta taom hozir saytda sotuvda.</p>
            <div class="mt-8 rounded-2xl bg-ink/[0.04] p-4 text-sm leading-relaxed text-ink/65">
              <p class="flex items-center gap-2 font-semibold text-ink"><UIcon name="i-lucide-route" class="size-4 text-gold" />Keyingi bosqichlar</p>
              <p class="mt-2">Buyurtmalar va band qilishlarni boshqarish, menyu va rasmlar, sayt kontenti hamda sozlamalar — shu panelga navbat bilan qo'shiladi.</p>
            </div>
          </section>
        </div>
      </template>
    </div>
  </AdminShell>
</template>

<style scoped>
.kpi {
  --mx: 50%;
  --my: 0%;
  position: relative;
  overflow: hidden;
  padding: 1.35rem 1.4rem 1.5rem;
  border-radius: 1.6rem;
  background: radial-gradient(18rem 12rem at var(--mx) var(--my), rgb(255 255 255 / 0.9), transparent 70%), rgb(255 255 255 / 0.55);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 30px 60px -40px rgb(42 26 23 / 0.5);
  will-change: transform;
}
.kpi.is-dark {
  color: var(--color-cream);
  background: radial-gradient(18rem 12rem at var(--mx) var(--my), rgb(200 155 90 / 0.3), transparent 70%), linear-gradient(160deg, #3a1416, var(--color-wine));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.12), 0 30px 60px -30px rgb(106 26 28 / 0.9);
}
.kpi-ico { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 9999px; color: var(--color-wine); background: rgb(106 26 28 / 0.08); }
.is-dark .kpi-ico { color: var(--color-gold); background: rgb(255 255 255 / 0.1); }
.kpi-label { margin-top: 1.1rem; font-size: 0.68rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; opacity: 0.55; }
.kpi-num { margin-top: 0.5rem; font-size: 2.35rem; font-weight: 300; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
.kpi-unit { margin-left: 0.4rem; font-size: 0.95rem; font-weight: 400; letter-spacing: 0; opacity: 0.6; }
.kpi-line { position: absolute; left: 1.4rem; right: 1.4rem; bottom: 0; height: 2px; background: linear-gradient(90deg, var(--color-gold), transparent); transform-origin: 0 50%; }

.panel { padding: 1.7rem 1.7rem 1.5rem; border-radius: 1.75rem; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85); }
.row { display: flex; align-items: center; gap: 1rem; padding: 0.7rem 0.8rem; border-radius: 1rem; transition: background-color 0.35s, translate 0.45s var(--ease-out-expo); }
.row:hover { background: rgb(42 26 23 / 0.04); translate: 4px 0; }
.row-arrow { color: rgb(42 26 23 / 0.25); transition: color 0.3s, translate 0.45s var(--ease-out-expo); }
.row:hover .row-arrow { color: var(--color-wine); translate: 2px -2px; }
.badge { padding: 0.28rem 0.65rem; border-radius: 9999px; font-size: 0.68rem; font-weight: 600; letter-spacing: 0.06em; }
.badge.is-wine { color: var(--color-cream); background: var(--color-wine); }
.badge.is-gold { color: #7a5a24; background: rgb(200 155 90 / 0.2); }
.badge.is-green { color: #2f6b3c; background: rgb(90 164 105 / 0.16); }
.badge.is-muted { color: rgb(42 26 23 / 0.5); background: rgb(42 26 23 / 0.06); }
.live { width: 0.45rem; height: 0.45rem; border-radius: 9999px; background: #5aa469; box-shadow: 0 0 0 3px rgb(90 164 105 / 0.2); animation: breathe 2s ease-in-out infinite; }
@keyframes breathe { 50% { box-shadow: 0 0 0 6px rgb(90 164 105 / 0); } }
.empty { width: 6rem; height: 6rem; }
.empty circle { fill: none; stroke: rgb(106 26 28 / 0.3); stroke-width: 1; }
.empty circle + circle { stroke: rgb(200 155 90 / 0.6); }
</style>
