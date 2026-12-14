<script setup lang="ts">
/**
 * Buyurtmalar — oshxona peshtaxtasi (pass). Har buyurtma qog'oz chek: tepadagi tugma bilan
 * keyingi ustunga "uchib" o'tadi (GSAP Flip), topshirilganda muhr bosilib chiqib ketadi.
 * Yangi buyurtma yuqoridan tushadi, ixtiyoriy qo'ng'iroqcha chalinadi. Har 8 soniyada yangilanadi;
 * mijozning kuzatish sahifasi ham shu holatlarni ko'radi.
 */
import type { AdminOrder, OrderStatus, OrderType } from '@ratatouille/shared';
import { canMoveOrder } from '@ratatouille/shared';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Buyurtmalar — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();

type Col = { key: string; label: string; status: OrderStatus[]; icon: string };
const COLS: Col[] = [
  { key: 'new', label: 'Yangi', status: ['new', 'accepted'], icon: 'i-lucide-bell-ring' },
  { key: 'cooking', label: 'Oshxonada', status: ['cooking'], icon: 'i-lucide-flame' },
  { key: 'ready', label: 'Tayyor', status: ['ready'], icon: 'i-lucide-hand-platter' },
  { key: 'delivering', label: "Yo'lda", status: ['delivering'], icon: 'i-lucide-bike' },
];
const TYPE: Record<OrderType, { label: string; icon: string }> = {
  pickup: { label: 'Olib ketish', icon: 'i-lucide-shopping-bag' },
  delivery: { label: 'Yetkazish', icon: 'i-lucide-bike' },
  dine_in: { label: 'Zalda', icon: 'i-lucide-utensils-crossed' },
};
const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'Yangi', accepted: 'Tasdiqlandi', cooking: 'Oshxonada', ready: 'Tayyor', delivering: "Yo'lda", completed: 'Topshirildi', cancelled: 'Bekor qilindi',
};

/** Chekdagi asosiy tugma: keyingi qadam. */
function nextStep(o: AdminOrder): { to: OrderStatus; label: string } | null {
  if (o.status === 'new' || o.status === 'accepted') return { to: 'cooking', label: 'Qabul qilish' };
  if (o.status === 'cooking') return { to: 'ready', label: 'Tayyor' };
  if (o.status === 'ready') return o.type === 'delivery' ? { to: 'delivering', label: 'Kuryerga berish' } : { to: 'completed', label: 'Topshirildi' };
  if (o.status === 'delivering') return { to: 'completed', label: 'Yetkazildi' };
  return null;
}

// ── Holat ────────────────────────────────────────────────────────
const tab = ref<'active' | 'history'>('active');
const typeFilter = ref<OrderType | 'all'>('all');
const orders = ref<AdminOrder[]>([]);
const history = ref<AdminOrder[]>([]);
const histDay = ref(dayKey(Date.now()));
const loaded = ref(false);
const failed = ref('');
const busy = ref(new Set<string>());
const now = ref(Date.now());
const sound = ref(true);
const selected = ref<AdminOrder | null>(null);
const confirmCancel = ref(false);

const shown = computed(() => orders.value.filter((o) => typeFilter.value === 'all' || o.type === typeFilter.value));
const inCol = (c: Col) => shown.value.filter((o) => c.status.includes(o.status));
const histTotal = computed(() => history.value.filter((o) => o.status === 'completed').reduce((n, o) => n + o.total, 0));

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

// ── Qo'ng'iroqcha (fayl kerak emas: Web Audio'da ikki nota) ─────────
let ctxAudio: AudioContext | undefined;
function chime() {
  if (!sound.value) return;
  try {
    ctxAudio ??= new AudioContext();
    const t0 = ctxAudio.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ctxAudio!.createOscillator();
      const g = ctxAudio!.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + i * 0.14);
      g.gain.linearRampToValueAtTime(0.18, t0 + i * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.14 + 0.9);
      o.connect(g).connect(ctxAudio!.destination);
      o.start(t0 + i * 0.14);
      o.stop(t0 + i * 0.14 + 1);
    });
  } catch {
    /* brauzer ovozni bloklagan bo'lsa — jim */
  }
}
function toggleSound() {
  sound.value = !sound.value;
  localStorage.setItem('admin-sound', sound.value ? '1' : '0');
  if (sound.value) chime();
}

// ── Ma'lumot ─────────────────────────────────────────────────────
async function load() {
  try {
    const fresh = await api<AdminOrder[]>('/admin/orders?scope=active');
    const known = new Set(orders.value.map((o) => o.id));
    const arrived = loaded.value ? fresh.filter((o) => !known.has(o.id)) : [];
    // Boshqa xodim o'zgartirgan holatlar ham Flip bilan ko'chadi
    const st = loaded.value && motion ? motion.Flip.getState(q('.ticket')) : null;
    orders.value = fresh;
    if (selected.value) selected.value = fresh.find((o) => o.id === selected.value!.id) ?? selected.value;
    failed.value = '';
    await nextTick();
    if (!loaded.value) {
      loaded.value = true;
      await nextTick();
      return entrance();
    }
    if (st && motion && !motion.reduced) motion.Flip.from(st, { duration: 0.8, ease: 'expo.inOut', absolute: true, simple: true });
    if (arrived.length) {
      chime();
      for (const o of arrived) {
        const el = root.value?.querySelector<HTMLElement>(`.ticket[data-id="${o.id}"]`);
        if (el && motion && !motion.reduced) {
          motion.gsap.fromTo(el, { y: -120, rotation: -6, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: 1.1, ease: 'back.out(1.4)' });
          motion.gsap.fromTo(el, { boxShadow: '0 0 0 6px rgba(200,155,90,0.6)' }, { boxShadow: '0 0 0 0px rgba(200,155,90,0)', duration: 2.4, delay: 0.6 });
        }
      }
    }
  } catch (e) {
    failed.value = (e as { statusCode?: number }).statusCode === 401 ? 'Sessiya tugadi, qayta kiring.' : "Ma'lumotni yangilab bo'lmadi — internetni tekshiring.";
  }
}

async function loadHistory() {
  try {
    history.value = await api<AdminOrder[]>(`/admin/orders?scope=history&day=${histDay.value}`);
    await nextTick();
    if (motion && !motion.reduced) motion.gsap.fromTo(q('.h-row'), { x: -16, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.03, duration: 0.7, ease: 'expo.out' });
  } catch {
    failed.value = "Tarixni yuklab bo'lmadi.";
  }
}

async function move(o: AdminOrder, to: OrderStatus, e?: MouseEvent) {
  if (busy.value.has(o.id) || !canMoveOrder(o.type, o.status, to)) return;
  busy.value.add(o.id);
  const el = root.value?.querySelector<HTMLElement>(`.ticket[data-id="${o.id}"]`);
  if (e && motion && !motion.reduced) motion.gsap.fromTo(e.currentTarget, { scale: 0.94 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
  try {
    const updated = await api<AdminOrder>(`/admin/orders/${o.id}/status`, { method: 'PATCH', body: { status: to } });
    const leaving = to === 'completed' || to === 'cancelled';
    if (leaving && el && motion && !motion.reduced) {
      // Muhr bosiladi, chek o'ngga sirpanib chiqadi
      el.classList.add(to === 'completed' ? 'is-done' : 'is-void');
      await motion.gsap
        .timeline()
        .fromTo(el.querySelector('.stamp'), { scale: 2.2, rotation: -30, opacity: 0 }, { scale: 1, rotation: -12, opacity: 1, duration: 0.45, ease: 'back.out(2.4)' })
        .to(el, { x: 80, opacity: 0, rotation: 4, duration: 0.55, ease: 'expo.in' }, '+=0.35');
    }
    const st = motion && !leaving ? motion.Flip.getState(q('.ticket')) : null;
    orders.value = leaving ? orders.value.filter((x) => x.id !== o.id) : orders.value.map((x) => (x.id === o.id ? updated : x));
    if (selected.value?.id === o.id) selected.value = leaving ? null : updated;
    await nextTick();
    if (st && motion && !motion.reduced) {
      motion.Flip.from(st, {
        duration: 0.9,
        ease: 'expo.inOut',
        absolute: true,
        simple: true,
        onComplete: () => {
          const moved = root.value?.querySelector<HTMLElement>(`.ticket[data-id="${o.id}"]`);
          if (moved) motion!.gsap.fromTo(moved, { boxShadow: '0 0 0 4px rgba(200,155,90,0.55)' }, { boxShadow: '0 0 0 0 rgba(200,155,90,0)', duration: 1.4 });
        },
      });
    }
  } catch (err) {
    failed.value = (err as { data?: { message?: string } }).data?.message ?? "Holatni o'zgartirib bo'lmadi.";
    if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -8, 7, -5, 3, 0] }, duration: 0.5 });
    load();
  } finally {
    busy.value.delete(o.id);
  }
}

// ── Tafsilot varag'i ─────────────────────────────────────────────
const sheet = ref<HTMLElement>();
async function openOrder(o: AdminOrder) {
  selected.value = o;
  confirmCancel.value = false;
  await nextTick();
  if (!motion || motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.sheet-bg'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
    .fromTo(sheet.value!, { xPercent: 105 }, { xPercent: 0, duration: 0.9 }, 0)
    .fromTo(q('.sheet [data-s]'), { x: 30, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.04, duration: 0.7 }, 0.15);
}
async function closeOrder() {
  if (motion && !motion.reduced && sheet.value) {
    await motion.gsap.timeline().to(sheet.value, { xPercent: 105, duration: 0.6, ease: 'expo.in' }, 0).to(q('.sheet-bg'), { opacity: 0, duration: 0.4 }, 0.15);
  }
  selected.value = null;
}
async function cancelSelected() {
  if (!selected.value) return;
  if (!confirmCancel.value) return void (confirmCancel.value = true);
  const o = selected.value;
  await closeOrder();
  move(o, 'cancelled');
}
const copied = ref(false);
async function copyLink(o: AdminOrder) {
  await navigator.clipboard.writeText(`${location.origin}/order/${o.code}`).catch(() => {});
  copied.value = true;
  setTimeout(() => (copied.value = false), 1600);
}

// ── Tablar ───────────────────────────────────────────────────────
function placeThumb(instant = false) {
  const el = q(`.seg button[data-k="${tab.value}"]`)[0];
  const th = q('.seg-thumb')[0];
  if (!el || !th || !motion) return;
  motion.gsap.to(th, { x: el.offsetLeft, width: el.offsetWidth, duration: instant || motion.reduced ? 0 : 0.7, ease: 'expo.out' });
}
watch(tab, async (v) => {
  placeThumb();
  await nextTick();
  if (v === 'history') loadHistory();
  else if (motion && !motion.reduced) motion.gsap.fromTo(q('.col'), { y: 30, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.8, ease: 'expo.out' });
});
watch(histDay, loadHistory);
watch(typeFilter, async () => {
  if (!motion) return;
  const st = motion.Flip.getState(q('.ticket'));
  await nextTick();
  motion.Flip.from(st, { duration: 0.7, ease: 'expo.inOut', absolute: true, simple: true, onEnter: (els) => motion!.gsap.fromTo(els, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.6 }), onLeave: (els) => motion!.gsap.to(els, { opacity: 0, scale: 0.9, duration: 0.4 }) });
});

function entrance() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.bar > *'), { y: -14, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.9 * d }, 0)
    .fromTo(q('.col'), { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 1.1 * d }, 0.1)
    .fromTo(q('.ticket'), { y: 50, rotationX: -25, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%' }, { y: 0, rotationX: 0, opacity: 1, stagger: 0.05, duration: 1 * d, clearProps: 'transform' }, 0.3);
  placeThumb(true);
}

const pending = computed(() => orders.value.filter((o) => o.status === 'new').length);
watch(pending, (n) => (document.title = n ? `(${n}) Yangi buyurtma — Ratatouille` : 'Buyurtmalar — Ratatouille admin'));

let poll: ReturnType<typeof setInterval> | undefined;
let clock: ReturnType<typeof setInterval> | undefined;
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && selected.value) closeOrder();
}
onMounted(() => {
  motion = useMotion();
  sound.value = localStorage.getItem('admin-sound') !== '0';
  load();
  poll = setInterval(() => !document.hidden && tab.value === 'active' && load(), 8_000);
  clock = setInterval(() => (now.value = Date.now()), 30_000);
  addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  clearInterval(poll);
  clearInterval(clock);
  removeEventListener('keydown', onKey);
  ctxAudio?.close();
});

const age = (o: AdminOrder) => minutesSince(o.createdAt, now.value);
const ageTone = (o: AdminOrder) => {
  if (o.scheduledFor) return 'is-plan';
  const m = age(o);
  return m >= 30 ? 'is-late' : m >= 15 ? 'is-warn' : '';
};
</script>

<template>
  <AdminShell title="Buyurtmalar" eyebrow="Oshxona peshtaxtasi">
    <template #actions>
      <button type="button" class="icon-btn" :class="{ 'is-on': sound }" :title="sound ? 'Ovozni o\'chirish' : 'Ovozni yoqish'" @click="toggleSound">
        <UIcon :name="sound ? 'i-lucide-bell-ring' : 'i-lucide-bell-off'" class="size-4" />
      </button>
    </template>

    <div ref="root">
      <div class="bar">
        <div class="seg" role="tablist">
          <span class="seg-thumb" aria-hidden="true" />
          <button type="button" data-k="active" :class="{ on: tab === 'active' }" @click="tab = 'active'">Faol <b class="tabular-nums">{{ orders.length }}</b></button>
          <button type="button" data-k="history" :class="{ on: tab === 'history' }" @click="tab = 'history'">Tarix</button>
        </div>
        <div v-if="tab === 'active'" class="flex gap-1.5">
          <button v-for="f in (['all', 'pickup', 'delivery', 'dine_in'] as const)" :key="f" type="button" class="chip" :class="{ on: typeFilter === f }" @click="typeFilter = f">
            <UIcon v-if="f !== 'all'" :name="TYPE[f].icon" class="size-3.5" />{{ f === 'all' ? 'Hammasi' : TYPE[f].label }}
          </button>
        </div>
        <div v-else class="flex items-center gap-2">
          <button type="button" class="icon-btn" aria-label="Oldingi kun" @click="histDay = shiftDay(histDay, -1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
          <span class="min-w-[8rem] text-center text-sm tabular-nums">{{ dayParts(histDay).wd }}, {{ dayParts(histDay).d }} {{ dayParts(histDay).m }}</span>
          <button type="button" class="icon-btn" aria-label="Keyingi kun" :disabled="histDay >= dayKey(Date.now())" @click="histDay = shiftDay(histDay, 1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
        </div>
      </div>

      <Transition name="err"><p v-if="failed" class="mt-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ failed }}</p></Transition>

      <!-- Faol: peshtaxta -->
      <div v-if="tab === 'active'" class="board">
        <section v-for="c in COLS" :key="c.key" class="col" :class="`col-${c.key}`">
          <header class="col-head">
            <span class="col-ico"><UIcon :name="c.icon" class="size-4" /></span>
            <span class="font-serif text-[1.35rem] leading-none">{{ c.label }}</span>
            <span class="col-count tabular-nums">
              <Transition name="roll" mode="out-in"><span :key="inCol(c).length" class="block">{{ inCol(c).length }}</span></Transition>
            </span>
          </header>
          <div class="col-body">
            <article v-for="o in inCol(c)" :key="o.id" class="ticket" :class="ageTone(o)" :data-id="o.id">
              <button type="button" class="t-main" @click="openOrder(o)">
                <span class="flex items-start justify-between gap-2">
                  <span class="font-serif text-[1.7rem] leading-none text-wine italic">#{{ o.number }}</span>
                  <span class="age tabular-nums">
                    <template v-if="o.scheduledFor"><UIcon name="i-lucide-alarm-clock" class="size-3" />{{ hhmm(o.scheduledFor) }}</template>
                    <template v-else>{{ age(o) }} daq</template>
                  </span>
                </span>
                <span class="mt-2 flex items-center gap-1.5 text-xs text-ink/55"><UIcon :name="TYPE[o.type].icon" class="size-3.5" />{{ TYPE[o.type].label }} · {{ o.customerName }}</span>
                <ul class="mt-3 grid gap-1 border-t border-dashed border-ink/15 pt-3 text-[0.86rem]">
                  <li v-for="(it, i) in o.items.slice(0, 4)" :key="i" class="flex gap-2"><b class="w-6 text-wine tabular-nums">{{ it.quantity }}×</b><span class="truncate">{{ dish(it.name) }}</span></li>
                  <li v-if="o.items.length > 4" class="text-xs text-ink/45">+{{ o.items.length - 4 }} ta yana</li>
                </ul>
                <span v-if="o.note" class="note"><UIcon name="i-lucide-message-square-text" class="size-3.5 shrink-0" /><span class="line-clamp-2">{{ o.note }}</span></span>
                <span class="mt-3 block text-right text-sm tabular-nums">{{ sum(o.total) }}</span>
              </button>
              <button v-if="nextStep(o)" type="button" class="t-next" :disabled="busy.has(o.id)" @click="move(o, nextStep(o)!.to, $event)">
                <span>{{ nextStep(o)!.label }}</span><UIcon name="i-lucide-arrow-right" class="size-4" />
              </button>
              <span class="stamp" aria-hidden="true">{{ o.status === 'cancelled' ? 'Bekor' : 'Topshirildi' }}</span>
            </article>
            <p v-if="loaded && !inCol(c).length" class="col-empty">Bo'sh</p>
          </div>
        </section>
      </div>

      <!-- Tarix -->
      <div v-else class="hist">
        <div class="flex items-baseline justify-between px-2">
          <p class="text-sm text-ink/55">{{ history.length }} ta yakunlangan buyurtma</p>
          <p class="text-sm">Tushum: <b class="font-semibold tabular-nums">{{ sum(histTotal) }}</b></p>
        </div>
        <ul v-if="history.length" class="mt-3 grid gap-1">
          <li v-for="o in history" :key="o.id">
            <button type="button" class="h-row" @click="openOrder(o)">
              <span class="w-16 font-serif text-lg text-wine italic">#{{ o.number }}</span>
              <span class="w-14 text-sm text-ink/50 tabular-nums">{{ hhmm(o.createdAt) }}</span>
              <span class="min-w-0 flex-1 truncate text-left">{{ o.customerName }} <span class="text-ink/45">· {{ TYPE[o.type].label }}</span></span>
              <span class="badge" :class="o.status === 'cancelled' ? 'is-muted' : 'is-green'">{{ STATUS_LABEL[o.status] }}</span>
              <span class="w-32 text-right text-sm tabular-nums" :class="{ 'line-through opacity-50': o.status === 'cancelled' }">{{ sum(o.total) }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="py-16 text-center font-serif text-2xl text-ink/50">Bu kunda yakunlangan buyurtma yo'q</p>
      </div>

      <!-- Tafsilot -->
      <Teleport to="body">
        <div v-if="selected" class="sheet-root">
          <div class="sheet-bg" @click="closeOrder" />
          <aside ref="sheet" class="sheet" role="dialog" aria-modal="true" :aria-label="`Buyurtma #${selected.number}`">
            <header class="flex items-start justify-between" data-s>
              <div>
                <p class="text-[0.66rem] font-semibold tracking-[0.24em] text-ink/45 uppercase">{{ TYPE[selected.type].label }} · {{ STATUS_LABEL[selected.status] }}</p>
                <h2 class="mt-1 font-serif text-[2.6rem] leading-none text-wine italic">#{{ selected.number }}</h2>
              </div>
              <button type="button" class="icon-btn" aria-label="Yopish" @click="closeOrder"><UIcon name="i-lucide-x" class="size-4" /></button>
            </header>

            <dl class="mt-6 grid gap-4 text-sm" data-s>
              <div class="fact"><UIcon name="i-lucide-user-round" /><div><dt>Mijoz</dt><dd>{{ selected.customerName }}</dd></div></div>
              <div class="fact"><UIcon name="i-lucide-phone" /><div><dt>Telefon</dt><dd><a :href="`tel:${selected.phone}`" class="underline-offset-4 hover:text-wine hover:underline">{{ prettyPhone(selected.phone) }}</a></dd></div></div>
              <div v-if="selected.address" class="fact"><UIcon name="i-lucide-map-pin" /><div><dt>Manzil</dt><dd>{{ selected.address }} <a :href="`https://maps.google.com/?q=${encodeURIComponent('Toshkent, ' + selected.address)}`" target="_blank" rel="noopener" class="ml-1 text-xs text-wine underline-offset-4 hover:underline">xaritada ↗</a></dd></div></div>
              <div class="fact"><UIcon name="i-lucide-clock-3" /><div><dt>Vaqt</dt><dd>Berilgan {{ hhmm(selected.createdAt) }} · {{ selected.scheduledFor ? `${hhmm(selected.scheduledFor)} ga` : 'iloji boricha tez' }}</dd></div></div>
            </dl>
            <p v-if="selected.note" class="note mt-5" data-s><UIcon name="i-lucide-message-square-text" class="size-4 shrink-0" />{{ selected.note }}</p>

            <ul class="mt-6 grid gap-2 border-t border-dashed border-ink/15 pt-5" data-s>
              <li v-for="(it, i) in selected.items" :key="i" class="flex items-baseline gap-3 text-[0.95rem]">
                <b class="w-7 text-wine tabular-nums">{{ it.quantity }}×</b><span class="flex-1">{{ dish(it.name) }}</span><span class="text-sm tabular-nums">{{ sum(it.unitPrice * it.quantity) }}</span>
              </li>
            </ul>
            <dl class="mt-4 grid gap-1.5 border-t border-dashed border-ink/15 pt-4 text-sm" data-s>
              <div v-if="selected.deliveryFee" class="flex justify-between text-ink/55"><dt>Yetkazish</dt><dd class="tabular-nums">{{ sum(selected.deliveryFee) }}</dd></div>
              <div class="flex items-baseline justify-between"><dt class="text-xs tracking-[0.2em] text-ink/55 uppercase">Jami</dt><dd class="font-serif text-[2rem] text-wine italic tabular-nums">{{ sum(selected.total) }}</dd></div>
            </dl>

            <div class="mt-auto grid gap-2 pt-6" data-s>
              <button v-if="nextStep(selected)" type="button" class="primary" :disabled="busy.has(selected.id)" @click="move(selected, nextStep(selected)!.to, $event)">{{ nextStep(selected)!.label }}<UIcon name="i-lucide-arrow-right" class="size-4" /></button>
              <div class="flex gap-2">
                <button type="button" class="ghost flex-1" @click="copyLink(selected)"><UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-link'" class="size-4" />{{ copied ? 'Nusxalandi' : 'Kuzatish havolasi' }}</button>
                <button v-if="canMoveOrder(selected.type, selected.status, 'cancelled')" type="button" class="ghost danger flex-1" :class="{ armed: confirmCancel }" @click="cancelSelected">
                  <UIcon name="i-lucide-ban" class="size-4" />{{ confirmCancel ? `#${selected.number} ni bekor qilish` : 'Bekor qilish' }}
                </button>
              </div>
              <Transition name="err"><p v-if="confirmCancel" class="text-center text-xs text-wine">Yana bir marta bosing — buyurtma bekor qilinadi va mijoz sahifasida ko'rinadi.</p></Transition>
            </div>
          </aside>
        </div>
      </Teleport>
    </div>
  </AdminShell>
</template>

<style scoped>
.bar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.seg { position: relative; display: inline-flex; padding: 0.3rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.seg-thumb { position: absolute; top: 0.3rem; bottom: 0.3rem; left: 0; border-radius: 9999px; background: var(--color-ink); box-shadow: 0 8px 18px -10px rgb(42 26 23 / 0.8); }
.seg button { position: relative; display: inline-flex; align-items: center; gap: 0.5rem; height: 2.3rem; padding: 0 1.1rem; border-radius: 9999px; font-size: 0.85rem; color: rgb(42 26 23 / 0.6); transition: color 0.4s; }
.seg button.on { color: var(--color-cream); }
.seg b { font-weight: 600; font-size: 0.75rem; opacity: 0.7; }
.chip { display: inline-flex; align-items: center; gap: 0.4rem; height: 2.2rem; padding: 0 0.9rem; border-radius: 9999px; font-size: 0.8rem; color: rgb(42 26 23 / 0.6); background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85); transition: color 0.3s, background-color 0.35s, translate 0.4s var(--ease-out-expo); }
.chip:hover { translate: 0 -2px; }
.chip.on { color: var(--color-cream); background: var(--color-wine); box-shadow: none; }
.icon-btn { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 9999px; color: rgb(42 26 23 / 0.6); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: color 0.3s, background-color 0.3s, rotate 0.5s var(--ease-out-expo); }
.icon-btn:hover:not(:disabled) { color: var(--color-ink); background: #fff; }
.icon-btn:disabled { opacity: 0.35; }
.icon-btn.is-on { color: var(--color-wine); }

.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; margin-top: 1.5rem; align-items: start; }
.col { border-radius: 1.6rem; padding: 0.8rem; background: rgb(42 26 23 / 0.035); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.04); min-height: 60vh; }
.col-head { display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem 0.4rem 0.9rem; }
.col-ico { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 9999px; background: rgb(255 255 255 / 0.7); color: var(--color-wine); }
.col-new .col-ico { background: var(--color-wine); color: var(--color-cream); }
.col-count { margin-left: auto; min-width: 1.8rem; height: 1.8rem; padding: 0 0.5rem; overflow: hidden; border-radius: 9999px; display: grid; place-items: center; font-size: 0.78rem; font-weight: 600; background: rgb(255 255 255 / 0.75); }
.col-body { display: grid; gap: 0.7rem; }
.col-empty { padding: 2.5rem 0; text-align: center; font-family: var(--font-serif); font-size: 1.2rem; font-style: italic; color: rgb(42 26 23 / 0.3); }

.ticket {
  position: relative;
  overflow: hidden;
  border-radius: 0.5rem 0.5rem 1.1rem 1.1rem;
  background: linear-gradient(180deg, #fffdf8, #fbf6ec);
  box-shadow: 0 0 0 1px rgb(42 26 23 / 0.05), 0 18px 30px -22px rgb(42 26 23 / 0.6);
  transition: translate 0.45s var(--ease-out-expo), box-shadow 0.45s;
}
/* chek qog'ozining tepasidagi teshikli chiziq */
.ticket::before { content: ''; position: absolute; top: 0.45rem; left: 0.9rem; right: 0.9rem; height: 1px; background-image: linear-gradient(90deg, rgb(42 26 23 / 0.18) 50%, transparent 0); background-size: 6px 1px; pointer-events: none; }
.ticket:hover { translate: 0 -3px; box-shadow: 0 0 0 1px rgb(42 26 23 / 0.06), 0 28px 40px -24px rgb(42 26 23 / 0.7); }
.t-main { display: block; width: 100%; padding: 1rem 1rem 0.6rem; text-align: left; }
.age { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.2rem 0.55rem; border-radius: 9999px; font-size: 0.7rem; font-weight: 600; color: rgb(42 26 23 / 0.55); background: rgb(42 26 23 / 0.06); }
.is-warn .age { color: #7a5a24; background: rgb(200 155 90 / 0.25); }
.is-late .age { color: var(--color-cream); background: #a23a22; animation: late 1.6s ease-in-out infinite; }
.is-plan .age { color: #2b5c78; background: rgb(70 130 170 / 0.14); }
@keyframes late { 50% { box-shadow: 0 0 0 5px rgb(162 58 34 / 0.15); } }
.note { display: flex; gap: 0.5rem; margin-top: 0.7rem; padding: 0.55rem 0.7rem; border-radius: 0.8rem; font-size: 0.8rem; line-height: 1.35; color: #6b4a16; background: rgb(200 155 90 / 0.16); }
.t-next {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 2.9rem;
  padding: 0 1rem;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-cream);
  background: var(--color-ink);
  transition: background-color 0.4s, gap 0.4s;
}
.t-next:hover { background: var(--color-wine); }
.t-next:hover :deep(.iconify), .t-next:hover svg { translate: 3px 0; }
.t-next:disabled { opacity: 0.6; }
.stamp { position: absolute; top: 38%; left: 50%; translate: -50% -50%; padding: 0.35rem 0.9rem; border: 2px solid currentColor; border-radius: 0.4rem; font-family: var(--font-serif); font-size: 1.5rem; font-style: italic; color: #3d7d4a; opacity: 0; pointer-events: none; }
.ticket.is-void .stamp { color: #a23a22; }

.hist { margin-top: 1.5rem; padding: 1.2rem; border-radius: 1.6rem; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85); }
.h-row { display: flex; align-items: center; gap: 1rem; width: 100%; padding: 0.65rem 0.8rem; border-radius: 1rem; transition: background-color 0.3s, translate 0.4s var(--ease-out-expo); }
.h-row:hover { background: rgb(42 26 23 / 0.04); translate: 3px 0; }
.badge { padding: 0.28rem 0.65rem; border-radius: 9999px; font-size: 0.68rem; font-weight: 600; }
.badge.is-green { color: #2f6b3c; background: rgb(90 164 105 / 0.16); }
.badge.is-muted { color: rgb(42 26 23 / 0.5); background: rgb(42 26 23 / 0.06); }

.sheet-root { position: fixed; inset: 0; z-index: 80; }
.sheet-bg { position: absolute; inset: 0; background: rgb(20 8 6 / 0.35); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.sheet {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  width: min(30rem, calc(100vw - 1.5rem));
  padding: 2rem 2rem 1.8rem;
  overflow-y: auto;
  border-radius: 2rem;
  background: linear-gradient(180deg, rgb(255 252 246 / 0.95), rgb(239 231 217 / 0.92));
  -webkit-backdrop-filter: blur(30px) saturate(170%);
  backdrop-filter: blur(30px) saturate(170%);
  box-shadow: inset 0 1px 0 #fff, 0 40px 120px -30px rgb(20 6 6 / 0.7);
}
.fact { display: flex; gap: 0.9rem; }
.fact > :first-child { width: 1.1rem; height: 1.1rem; margin-top: 0.15rem; flex-shrink: 0; color: var(--color-gold); }
.fact dt { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.fact dd { margin-top: 0.15rem; font-size: 0.98rem; }
.primary { display: flex; align-items: center; justify-content: center; gap: 0.6rem; height: 3.4rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-cream); background: var(--color-ink); transition: background-color 0.4s, scale 0.4s var(--ease-out-expo); }
.primary:hover { background: var(--color-wine); }
.primary:active { scale: 0.97; }
.ghost { display: flex; align-items: center; justify-content: center; gap: 0.5rem; height: 2.9rem; border-radius: 9999px; font-size: 0.8rem; color: rgb(42 26 23 / 0.7); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: color 0.3s, background-color 0.3s; }
.ghost:hover { background: #fff; color: var(--color-ink); }
.ghost.danger:hover, .ghost.danger.armed { color: var(--color-cream); background: #a23a22; box-shadow: none; }
.roll-enter-active, .roll-leave-active { transition: transform 0.35s var(--ease-out-expo), opacity 0.2s; }
.roll-enter-from { transform: translateY(100%); opacity: 0; }
.roll-leave-to { transform: translateY(-100%); opacity: 0; }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
</style>
