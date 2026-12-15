<script setup lang="ts">
/**
 * Band qilishlar — kun daftari.
 *  Chapda kutayotgan so'rovlar: mijoz xaritada tanlagan stol oltin bilan belgilangan,
 *  sig'adigan stollar tanlanadi, "Tasdiqlash" bosilganda kartaga muhr bosiladi va so'rov
 *  o'ngdagi zal jadvaliga ko'chadi. O'ngda — stollar × soatlar jadvali (11:00–23:00):
 *  har bir band qilish stol qatorida blok bo'lib turadi, bugun uchun "hozir" chizig'i yuradi.
 *  Mijozning /reservation/KOD sahifasi shu holatni 15 soniyada ko'radi.
 */
import type { AdminReservation, DiningTable, ReservationStatus } from '@ratatouille/shared';
import { RESERVATION_FLOW, toMin } from '@ratatouille/shared';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Band qilishlar — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();

// Jadval o'qi: haftadagi eng erta ochilish va eng kech yopilish (butun soatga yaxlitlangan)
const settings = useSettings();
const openDays = computed(() => settings.value.week.filter((d) => !d.closed));
const OPEN_M = computed(() => Math.floor(Math.min(...openDays.value.map((d) => toMin(d.open)), 11 * 60) / 60) * 60);
const CLOSE_M = computed(() => Math.ceil(Math.max(...openDays.value.map((d) => toMin(d.close)), 23 * 60) / 60) * 60);
const ZONE: Record<string, string> = { window: 'Deraza', center: 'Markaz', sofa: 'Divan', terrace: 'Terassa', private: 'Alohida' };
const ST: Record<ReservationStatus, string> = { pending: 'Kutilmoqda', confirmed: 'Tasdiqlandi', seated: 'Stolda', completed: 'Yakunlandi', cancelled: 'Bekor qilindi', no_show: 'Kelmadi' };
const ACTION: Partial<Record<ReservationStatus, { label: string; icon: string }>> = {
  seated: { label: 'Mehmon keldi', icon: 'i-lucide-armchair' },
  completed: { label: 'Yakunlandi', icon: 'i-lucide-check-check' },
  no_show: { label: 'Kelmadi', icon: 'i-lucide-user-x' },
  cancelled: { label: 'Bekor qilish', icon: 'i-lucide-ban' },
};

const today = dayKey(Date.now());
const days = Array.from({ length: 14 }, (_, i) => shiftDay(today, i));
const day = ref(today);
const items = ref<AdminReservation[]>([]);
const tables = ref<DiningTable[]>([]);
const loaded = ref(false);
const failed = ref('');
const busy = ref(new Set<string>());
const pick = reactive<Record<string, string | null>>({});
const armed = ref<string | null>(null);
const selected = ref<AdminReservation | null>(null);
const now = ref(Date.now());

const tableById = computed(() => new Map(tables.value.map((t) => [t.id, t])));
const pending = computed(() => items.value.filter((r) => r.status === 'pending'));
const visible = (r: AdminReservation) => !['cancelled', 'no_show', 'pending'].includes(r.status);
const ofDay = computed(() => items.value.filter((r) => dayKey(r.startsAt) === day.value && visible(r)));
const countOn = (k: string) => items.value.filter((r) => dayKey(r.startsAt) === k && r.status !== 'cancelled' && r.status !== 'no_show').length;
const rows = computed(() => {
  const unassigned = ofDay.value.filter((r) => !r.tableId);
  const out = tables.value.filter((t) => t.isActive).map((t) => ({ key: t.id, table: t as DiningTable | null, list: ofDay.value.filter((r) => r.tableId === t.id) }));
  return unassigned.length ? [{ key: 'none', table: null, list: unassigned }, ...out] : out;
});
const fitting = (r: AdminReservation) =>
  tables.value
    .filter((t) => t.isActive && t.seats >= r.partySize)
    .sort((a, b) => (a.id === r.preferredTableId ? -1 : b.id === r.preferredTableId ? 1 : a.seats - b.seats || (a.number ?? 0) - (b.number ?? 0)));

const pct = (m: number) => `${((Math.min(Math.max(m, OPEN_M.value), CLOSE_M.value) - OPEN_M.value) / (CLOSE_M.value - OPEN_M.value)) * 100}%`;
const blockStyle = (r: AdminReservation) => {
  const s = minuteOfDay(r.startsAt);
  return { left: pct(s), width: `calc(${pct(s + r.durationMin)} - ${pct(s)})` };
};
const nowLeft = computed(() => {
  if (day.value !== dayKey(now.value)) return null;
  const m = minuteOfDay(new Date(now.value).toISOString());
  return m >= OPEN_M.value && m <= CLOSE_M.value ? pct(m) : null;
});

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

async function load() {
  try {
    const [list, tb] = await Promise.all([
      api<AdminReservation[]>(`/admin/reservations?from=${today}&days=14`),
      tables.value.length ? Promise.resolve(tables.value) : api<DiningTable[]>('/admin/tables'),
    ]);
    tables.value = tb;
    items.value = list;
    for (const r of list) if (r.status === 'pending' && !(r.id in pick)) pick[r.id] = fitting(r)[0]?.id ?? null;
    failed.value = '';
    if (selected.value) selected.value = list.find((x) => x.id === selected.value!.id) ?? null;
    if (!loaded.value) {
      loaded.value = true;
      await nextTick();
      entrance();
    }
  } catch (e) {
    failed.value = (e as { statusCode?: number }).statusCode === 401 ? 'Sessiya tugadi, qayta kiring.' : "Ma'lumotni yangilab bo'lmadi — internetni tekshiring.";
  }
}

async function patch(r: AdminReservation, body: { status?: ReservationStatus; tableId?: string | null }) {
  busy.value.add(r.id);
  try {
    const u = await api<AdminReservation>(`/admin/reservations/${r.id}`, { method: 'PATCH', body });
    items.value = items.value.map((x) => (x.id === u.id ? u : x));
    if (selected.value?.id === u.id) selected.value = u;
    failed.value = '';
    return u;
  } catch (e) {
    failed.value = (e as { data?: { message?: string } }).data?.message ?? "O'zgartirib bo'lmadi.";
    return null;
  } finally {
    busy.value.delete(r.id);
  }
}

async function confirm(r: AdminReservation) {
  const el = root.value?.querySelector<HTMLElement>(`.req[data-id="${r.id}"]`);
  const u = await patch(r, { status: 'confirmed', tableId: pick[r.id] ?? null });
  if (!u) {
    if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -8, 7, -5, 3, 0] }, duration: 0.5 });
    return;
  }
  if (day.value !== dayKey(u.startsAt)) {
    day.value = dayKey(u.startsAt);
    await nextTick();
    placeDay();
  }
  await nextTick();
  const block = root.value?.querySelector<HTMLElement>(`.blk[data-id="${u.id}"]`);
  if (motion && !motion.reduced && block) {
    motion.gsap.fromTo(block, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 1, ease: 'expo.out', delay: 0.1 });
    motion.gsap.fromTo(block, { boxShadow: '0 0 0 5px rgba(200,155,90,0.6)' }, { boxShadow: '0 0 0 0 rgba(200,155,90,0)', duration: 2, delay: 0.6 });
  }
}

/** Ro'yxatdan chiqayotgan so'rov: muhr bosiladi, keyin karta yig'iladi. */
function reqLeave(el: Element, done: () => void) {
  if (!motion || motion.reduced) return done();
  const h = (el as HTMLElement).offsetHeight;
  motion.gsap
    .timeline({ onComplete: done })
    .fromTo(el.querySelector('.seal'), { scale: 2.3, rotation: -35, opacity: 0 }, { scale: 1, rotation: -12, opacity: 1, duration: 0.5, ease: 'back.out(2.4)' })
    .to(el, { x: 60, opacity: 0, duration: 0.5, ease: 'expo.in' }, '+=0.35')
    .fromTo(el, { height: h }, { height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, duration: 0.45, ease: 'expo.inOut' });
}
async function reject(r: AdminReservation) {
  if (armed.value !== r.id) return void (armed.value = r.id);
  armed.value = null;
  const el = root.value?.querySelector<HTMLElement>(`.req[data-id="${r.id}"]`);
  el?.classList.add('is-void');
  await patch(r, { status: 'cancelled' });
}

function choose(r: AdminReservation, tableId: string, e: MouseEvent) {
  pick[r.id] = tableId;
  if (motion && !motion.reduced) motion.gsap.fromTo(e.currentTarget, { scale: 0.88 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
}

async function pickDay(k: string) {
  if (k === day.value) return;
  const dir = k > day.value ? 1 : -1;
  if (motion && !motion.reduced) await motion.gsap.to(q('.blk'), { x: -24 * dir, opacity: 0, stagger: 0.01, duration: 0.2, ease: 'power2.in' });
  day.value = k;
  await nextTick();
  placeDay();
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.blk'), { x: 30 * dir, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.025, duration: 0.7, ease: 'expo.out' });
}
function placeDay(instant = false) {
  const el = q(`.day[data-k="${day.value}"]`)[0];
  const th = q('.day-thumb')[0];
  if (!el || !th || !motion) return;
  motion.gsap.to(th, { x: el.offsetLeft, width: el.offsetWidth, duration: instant || motion.reduced ? 0 : 0.75, ease: 'expo.out' });
}

// Tafsilot varag'i
const sheet = ref<HTMLElement>();
async function open(r: AdminReservation) {
  selected.value = r;
  await nextTick();
  if (!motion || motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.sheet-bg'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
    .fromTo(sheet.value!, { xPercent: 105 }, { xPercent: 0, duration: 0.9 }, 0)
    .fromTo(q('.sheet [data-s]'), { x: 30, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.04, duration: 0.7 }, 0.15);
}
async function close() {
  if (motion && !motion.reduced && sheet.value) await motion.gsap.timeline().to(sheet.value, { xPercent: 105, duration: 0.6, ease: 'expo.in' }, 0).to(q('.sheet-bg'), { opacity: 0, duration: 0.4 }, 0.15);
  selected.value = null;
  armed.value = null;
}
async function act(r: AdminReservation, s: ReservationStatus) {
  if ((s === 'cancelled' || s === 'no_show') && armed.value !== `${r.id}:${s}`) return void (armed.value = `${r.id}:${s}`);
  armed.value = null;
  const u = await patch(r, { status: s });
  if (u && (s === 'cancelled' || s === 'no_show')) close();
}

function entrance() {
  if (!motion) return;
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  placeDay(true);
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.day'), { y: -16, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.025, duration: 0.8 * d }, 0)
    .fromTo(q('.day-thumb'), { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.8 * d }, 0.3)
    .fromTo(q('.req'), { x: -40, opacity: 0, rotation: -1.5 }, { x: 0, opacity: 1, rotation: 0, stagger: 0.08, duration: 1.1 * d }, 0.15)
    .fromTo(q('.grid-wrap'), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1 * d }, 0.2)
    .fromTo(q('.g-row'), { opacity: 0, x: -14 }, { opacity: 1, x: 0, stagger: 0.03, duration: 0.7 * d }, 0.4)
    .fromTo(q('.blk'), { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, stagger: 0.05, duration: 1 * d }, 0.7);
}

let poll: ReturnType<typeof setInterval> | undefined;
let clock: ReturnType<typeof setInterval> | undefined;
const onKey = (e: KeyboardEvent) => e.key === 'Escape' && selected.value && close();
const onResize = () => placeDay(true);
onMounted(() => {
  motion = useMotion();
  load();
  poll = setInterval(() => !document.hidden && load(), 15_000);
  clock = setInterval(() => (now.value = Date.now()), 60_000);
  addEventListener('keydown', onKey);
  addEventListener('resize', onResize);
});
onBeforeUnmount(() => {
  clearInterval(poll);
  clearInterval(clock);
  removeEventListener('keydown', onKey);
  removeEventListener('resize', onResize);
});
const hours = computed(() => Array.from({ length: (CLOSE_M.value - OPEN_M.value) / 60 + 1 }, (_, i) => OPEN_M.value / 60 + i));
</script>

<template>
  <AdminShell title="Band qilishlar" eyebrow="Kun daftari">
    <div ref="root">
      <!-- Kunlar tasmasi -->
      <div class="days">
        <span class="day-thumb" aria-hidden="true" />
        <button v-for="k in days" :key="k" type="button" class="day" :class="{ on: day === k }" :data-k="k" @click="pickDay(k)">
          <span class="text-[0.62rem] font-semibold tracking-[0.18em] uppercase opacity-60">{{ k === today ? 'Bugun' : dayParts(k).wd }}</span>
          <span class="font-serif text-[1.55rem] leading-none">{{ dayParts(k).d }}</span>
          <span class="text-[0.62rem] opacity-55">{{ dayParts(k).m }}</span>
          <span v-if="countOn(k)" class="day-dot tabular-nums">{{ countOn(k) }}</span>
        </button>
      </div>

      <Transition name="err"><p v-if="failed" class="mt-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ failed }}</p></Transition>

      <div class="mt-6 grid grid-cols-[22rem_minmax(0,1fr)] items-start gap-5">
        <!-- So'rovlar -->
        <section>
          <h2 class="flex items-center gap-2.5 px-1 font-serif text-[1.6rem] leading-none">So'rovlar <span class="count tabular-nums">{{ pending.length }}</span></h2>
          <TransitionGroup tag="div" :css="false" class="mt-4 grid gap-3" @leave="reqLeave">
            <article v-for="r in pending" :key="r.id" class="req" :data-id="r.id">
              <span class="seal" aria-hidden="true">{{ r.status === 'cancelled' ? 'Rad' : 'Tasdiq' }}</span>
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="truncate font-serif text-[1.35rem] leading-tight">{{ r.guestName }}</p>
                  <a :href="`tel:${r.phone}`" class="text-xs text-ink/50 tabular-nums hover:text-wine">{{ prettyPhone(r.phone) }}</a>
                </div>
                <span class="when tabular-nums"><b>{{ hhmm(r.startsAt) }}</b>{{ dayParts(dayKey(r.startsAt)).d }} {{ dayParts(dayKey(r.startsAt)).m }}</span>
              </div>
              <p class="mt-3 flex items-center gap-3 text-sm text-ink/65">
                <span class="flex items-center gap-1.5"><UIcon name="i-lucide-users" class="size-4 text-gold" />{{ r.partySize }} kishi</span>
                <span v-if="r.preferredTableId" class="flex items-center gap-1.5"><UIcon name="i-lucide-star" class="size-4 text-gold" />{{ tableById.get(r.preferredTableId)?.label }} istagan</span>
              </p>
              <p v-if="r.note" class="note">{{ r.note }}</p>
              <p class="mt-3 text-[0.62rem] font-semibold tracking-[0.2em] text-ink/45 uppercase">Stol</p>
              <div class="mt-1.5 flex flex-wrap gap-1.5">
                <button v-for="t in fitting(r)" :key="t.id" type="button" class="tchip" :class="{ on: pick[r.id] === t.id, pref: t.id === r.preferredTableId }" :title="`${t.seats} o'rin · ${ZONE[t.zone] ?? t.zone}`" @click="choose(r, t.id, $event)">
                  {{ t.label }}<small>{{ t.seats }}</small>
                </button>
              </div>
              <div class="mt-4 flex gap-2">
                <button type="button" class="ok" :disabled="busy.has(r.id)" @click="confirm(r)"><UIcon name="i-lucide-check" class="size-4" />Tasdiqlash</button>
                <button type="button" class="no" :class="{ armed: armed === r.id }" :disabled="busy.has(r.id)" @click="reject(r)">{{ armed === r.id ? 'Rostdanmi?' : 'Rad etish' }}</button>
              </div>
            </article>
          </TransitionGroup>
          <div v-if="loaded && !pending.length" class="empty">
            <UIcon name="i-lucide-inbox" class="size-6 text-gold" />
            <p class="mt-2 font-serif text-xl">Hammasi ko'rib chiqilgan</p>
            <p class="mt-1 text-xs text-ink/50">Yangi so'rov kelsa, shu yerda paydo bo'ladi.</p>
          </div>
        </section>

        <!-- Zal jadvali -->
        <section class="grid-wrap">
          <div class="g-head">
            <span />
            <div class="relative h-6">
              <span v-for="h in hours" :key="h" class="hour tabular-nums" :style="{ left: pct(h * 60) }">{{ h }}:00</span>
            </div>
          </div>
          <div class="relative">
            <span v-if="nowLeft" class="now" :style="{ left: `calc(7.5rem + (100% - 7.5rem) * ${parseFloat(nowLeft) / 100})` }"><i /></span>
            <div v-for="row in rows" :key="row.key" class="g-row">
              <div class="g-label">
                <template v-if="row.table">
                  <b class="font-serif text-lg">{{ row.table.label }}</b>
                  <span class="text-[0.66rem] text-ink/45">{{ row.table.seats }} o'rin · {{ ZONE[row.table.zone] ?? row.table.zone }}</span>
                </template>
                <template v-else><b class="font-serif text-lg text-wine">Stolsiz</b><span class="text-[0.66rem] text-ink/45">stol biriktiring</span></template>
              </div>
              <div class="g-track">
                <span v-for="h in hours" :key="h" class="g-line" :style="{ left: pct(h * 60) }" />
                <button v-for="r in row.list" :key="r.id" type="button" class="blk" :class="`is-${r.status}`" :data-id="r.id" :style="blockStyle(r)" @click="open(r)">
                  <b class="truncate">{{ r.guestName }}</b><span class="tabular-nums">{{ hhmm(r.startsAt) }} · {{ r.partySize }}</span>
                </button>
              </div>
            </div>
          </div>
          <p v-if="loaded && !ofDay.length" class="py-6 text-center text-sm text-ink/45">Bu kunga tasdiqlangan band qilish yo'q.</p>
        </section>
      </div>

      <Teleport to="body">
        <div v-if="selected" class="sheet-root">
          <div class="sheet-bg" @click="close" />
          <aside ref="sheet" class="sheet" role="dialog" aria-modal="true" :aria-label="selected.guestName">
            <header class="flex items-start justify-between" data-s>
              <div>
                <p class="text-[0.66rem] font-semibold tracking-[0.24em] text-ink/45 uppercase">{{ ST[selected.status] }}<template v-if="selected.code"> · {{ selected.code }}</template></p>
                <h2 class="mt-1 font-serif text-[2.4rem] leading-none">{{ selected.guestName }}</h2>
              </div>
              <button type="button" class="icon-btn" aria-label="Yopish" @click="close"><UIcon name="i-lucide-x" class="size-4" /></button>
            </header>
            <dl class="mt-6 grid gap-4 text-sm" data-s>
              <div class="fact"><UIcon name="i-lucide-calendar-clock" /><div><dt>Vaqt</dt><dd>{{ dayParts(dayKey(selected.startsAt)).wd }}, {{ dayParts(dayKey(selected.startsAt)).d }} {{ dayParts(dayKey(selected.startsAt)).m }} · {{ hhmm(selected.startsAt) }} ({{ selected.durationMin / 60 }} soat)</dd></div></div>
              <div class="fact"><UIcon name="i-lucide-users" /><div><dt>Mehmonlar</dt><dd>{{ selected.partySize }} kishi</dd></div></div>
              <div class="fact"><UIcon name="i-lucide-phone" /><div><dt>Telefon</dt><dd><a :href="`tel:${selected.phone}`" class="hover:text-wine">{{ prettyPhone(selected.phone) }}</a></dd></div></div>
            </dl>
            <p v-if="selected.note" class="note mt-5" data-s>{{ selected.note }}</p>

            <div class="mt-6" data-s>
              <p class="text-[0.62rem] font-semibold tracking-[0.2em] text-ink/45 uppercase">Stol</p>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <button v-for="t in fitting(selected)" :key="t.id" type="button" class="tchip" :class="{ on: selected.tableId === t.id, pref: t.id === selected.preferredTableId }" :disabled="busy.has(selected.id)" @click="patch(selected, { tableId: t.id })">
                  {{ t.label }}<small>{{ t.seats }}</small>
                </button>
              </div>
            </div>

            <div class="mt-auto grid gap-2 pt-6" data-s>
              <button v-for="s in RESERVATION_FLOW[selected.status]" :key="s" type="button" :class="s === 'cancelled' || s === 'no_show' ? ['ghost', 'danger', { armed: armed === `${selected.id}:${s}` }] : 'primary'" :disabled="busy.has(selected.id)" @click="act(selected, s)">
                <UIcon :name="ACTION[s]?.icon ?? 'i-lucide-check'" class="size-4" />{{ armed === `${selected.id}:${s}` ? `${ACTION[s]?.label} — tasdiqlang` : (ACTION[s]?.label ?? ST[s]) }}
              </button>
              <a v-if="selected.code" :href="`/reservation/${selected.code}`" target="_blank" rel="noopener" class="ghost"><UIcon name="i-lucide-external-link" class="size-4" />Mijoz sahifasi</a>
            </div>
          </aside>
        </div>
      </Teleport>
    </div>
  </AdminShell>
</template>

<style scoped>
.days { position: relative; display: flex; gap: 0.35rem; padding: 0.35rem; border-radius: 1.4rem; background: rgb(42 26 23 / 0.05); overflow-x: auto; }
.day-thumb { position: absolute; top: 0.35rem; bottom: 0.35rem; left: 0; border-radius: 1.1rem; background: var(--color-ink); box-shadow: 0 12px 24px -14px rgb(42 26 23 / 0.9); }
.day { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.15rem; min-width: 4.3rem; padding: 0.55rem 0.4rem 0.6rem; border-radius: 1.1rem; color: rgb(42 26 23 / 0.75); transition: color 0.4s; }
.day.on { color: var(--color-cream); }
.day:not(.on):hover { background: rgb(255 255 255 / 0.5); }
.day-dot { position: absolute; bottom: 0.3rem; right: 0.3rem; min-width: 1.1rem; height: 1.1rem; padding: 0 0.3rem; border-radius: 9999px; display: grid; place-items: center; font-size: 0.6rem; font-weight: 700; color: var(--color-ink); background: var(--color-gold); }
.count { display: grid; place-items: center; min-width: 1.6rem; height: 1.6rem; padding: 0 0.45rem; border-radius: 9999px; font-family: var(--font-sans); font-size: 0.75rem; font-weight: 600; color: var(--color-cream); background: var(--color-wine); }

.req { position: relative; overflow: hidden; padding: 1.15rem 1.15rem 1.05rem; border-radius: 1.4rem; background: linear-gradient(180deg, #fffdf8, #fbf6ec); box-shadow: 0 0 0 1px rgb(42 26 23 / 0.05), 0 20px 34px -24px rgb(42 26 23 / 0.6); }
.when { display: flex; flex-direction: column; align-items: flex-end; font-size: 0.68rem; color: rgb(42 26 23 / 0.5); }
.when b { font-size: 1.15rem; font-weight: 300; letter-spacing: -0.02em; color: var(--color-wine); }
.note { margin-top: 0.7rem; padding: 0.55rem 0.7rem; border-radius: 0.8rem; font-size: 0.8rem; line-height: 1.35; color: #6b4a16; background: rgb(200 155 90 / 0.16); }
.tchip { display: inline-flex; align-items: baseline; gap: 0.3rem; height: 2rem; padding: 0 0.7rem; border-radius: 0.7rem; font-size: 0.82rem; background: rgb(42 26 23 / 0.05); transition: background-color 0.35s, color 0.35s, box-shadow 0.35s; }
.tchip small { font-size: 0.62rem; opacity: 0.55; }
.tchip.pref { box-shadow: inset 0 0 0 1.5px var(--color-gold); }
.tchip.on { color: var(--color-cream); background: var(--color-ink); box-shadow: none; }
.tchip:disabled { opacity: 0.5; }
.ok { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.45rem; height: 2.7rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.06em; color: var(--color-cream); background: var(--color-wine); transition: filter 0.3s, scale 0.4s var(--ease-out-expo); }
.ok:hover { filter: brightness(1.12); }
.ok:active { scale: 0.97; }
.no { height: 2.7rem; padding: 0 1rem; border-radius: 9999px; font-size: 0.8rem; color: rgb(42 26 23 / 0.6); background: rgb(42 26 23 / 0.05); transition: background-color 0.3s, color 0.3s; }
.no:hover, .no.armed { color: var(--color-cream); background: #a23a22; }
.seal { position: absolute; top: 40%; left: 50%; translate: -50% -50%; padding: 0.3rem 0.9rem; border: 2px solid #3d7d4a; border-radius: 0.4rem; font-family: var(--font-serif); font-size: 1.6rem; font-style: italic; color: #3d7d4a; opacity: 0; pointer-events: none; background: rgb(255 253 248 / 0.7); }
.req.is-void .seal { color: #a23a22; border-color: #a23a22; }
.empty { display: flex; flex-direction: column; align-items: center; padding: 2.5rem 1rem; text-align: center; border-radius: 1.4rem; background: rgb(255 255 255 / 0.4); }

.grid-wrap { padding: 1rem 1.2rem 1.2rem; border-radius: 1.6rem; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85); }
.g-head { display: grid; grid-template-columns: 7.5rem minmax(0, 1fr); margin-bottom: 0.4rem; }
.hour { position: absolute; top: 0; translate: -50% 0; font-size: 0.65rem; color: rgb(42 26 23 / 0.4); }
.g-row { display: grid; grid-template-columns: 7.5rem minmax(0, 1fr); align-items: center; min-height: 3.1rem; border-top: 1px solid rgb(42 26 23 / 0.06); }
.g-label { display: flex; flex-direction: column; line-height: 1.15; }
.g-track { position: relative; height: 2.6rem; }
.g-line { position: absolute; top: 0; bottom: 0; width: 1px; background: rgb(42 26 23 / 0.05); }
.blk {
  position: absolute;
  top: 0.25rem;
  bottom: 0.25rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 2.5rem;
  padding: 0 0.6rem;
  overflow: hidden;
  border-radius: 0.75rem;
  text-align: left;
  font-size: 0.72rem;
  line-height: 1.15;
  color: var(--color-cream);
  background: linear-gradient(160deg, #8a2a2c, var(--color-wine));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.15), 0 10px 18px -12px rgb(106 26 28 / 0.9);
  transition: translate 0.4s var(--ease-out-expo), filter 0.3s;
}
.blk:hover { translate: 0 -2px; filter: brightness(1.1); }
.blk span { opacity: 0.75; }
.blk.is-seated { color: var(--color-ink); background: linear-gradient(160deg, #e3c08a, var(--color-gold)); }
.blk.is-completed { color: rgb(42 26 23 / 0.6); background: rgb(42 26 23 / 0.08); box-shadow: none; }
.now { position: absolute; top: 0; bottom: 0; z-index: 2; width: 2px; margin-left: -1px; background: #a23a22; pointer-events: none; }
.now i { position: absolute; top: -4px; left: -3px; width: 8px; height: 8px; border-radius: 9999px; background: #a23a22; }

.icon-btn { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 9999px; color: rgb(42 26 23 / 0.6); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.sheet-root { position: fixed; inset: 0; z-index: 80; }
.sheet-bg { position: absolute; inset: 0; background: rgb(20 8 6 / 0.35); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.sheet { position: absolute; top: 0.75rem; right: 0.75rem; bottom: 0.75rem; display: flex; flex-direction: column; width: min(28rem, calc(100vw - 1.5rem)); padding: 2rem; overflow-y: auto; border-radius: 2rem; background: linear-gradient(180deg, rgb(255 252 246 / 0.95), rgb(239 231 217 / 0.92)); -webkit-backdrop-filter: blur(30px) saturate(170%); backdrop-filter: blur(30px) saturate(170%); box-shadow: inset 0 1px 0 #fff, 0 40px 120px -30px rgb(20 6 6 / 0.7); }
.fact { display: flex; gap: 0.9rem; }
.fact > :first-child { width: 1.1rem; height: 1.1rem; margin-top: 0.15rem; flex-shrink: 0; color: var(--color-gold); }
.fact dt { font-size: 0.62rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.fact dd { margin-top: 0.15rem; font-size: 0.98rem; }
.primary { display: flex; align-items: center; justify-content: center; gap: 0.6rem; height: 3.2rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-cream); background: var(--color-ink); transition: background-color 0.4s, scale 0.4s var(--ease-out-expo); }
.primary:hover { background: var(--color-wine); }
.primary:active { scale: 0.97; }
.ghost { display: flex; align-items: center; justify-content: center; gap: 0.5rem; height: 2.9rem; border-radius: 9999px; font-size: 0.8rem; color: rgb(42 26 23 / 0.7); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: color 0.3s, background-color 0.3s; }
.ghost:hover { background: #fff; color: var(--color-ink); }
.ghost.danger:hover, .ghost.danger.armed { color: var(--color-cream); background: #a23a22; box-shadow: none; }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
</style>
