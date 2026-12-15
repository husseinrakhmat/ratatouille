<script setup lang="ts">
/**
 * Zal xaritasi — restoran egasi stollarni xuddi me'mor chizmasidagidek joylashtiradi.
 *  - Stolni sudrab surasiz: boshqa stol bilan bir chiziqqa yaqinlashsa, oltin yo'naltiruvchi
 *    chiziq chiqadi va stol unga "yopishadi". Qo'yib yuborilganda yengil prujinali o'tiradi.
 *  - Tanlangan stol o'ng paneldagi inspektorda: raqam, o'rindiqlar (stullar jonli joylashadi),
 *    shakl (dumaloq ↔ to'rtburchak morf bilan), zona, saytda ko'rinishi, bosib turib o'chirish.
 *  - Strelkalar stolni 1% ga (Shift bilan 5% ga) suradi.
 *  - Barcha o'zgarishlar bitta "saqlash paneli" orqali bir martada saqlanadi.
 */
import { TABLE_ZONES, type DiningTable, type FloorTableInput } from '@ratatouille/shared';
import { chairs } from '~/data/tables';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Zal xaritasi — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();

type Zone = (typeof TABLE_ZONES)[number];
type Draft = Omit<FloorTableInput, 'id'> & { id?: string; key: string };
const ZONES: Record<Zone, { label: string; color: string }> = {
  window: { label: 'Deraza yonida', color: '#6f9bd1' },
  center: { label: 'Markaz', color: '#c89b5a' },
  sofa: { label: 'Divan', color: '#a0644a' },
  terrace: { label: 'Terassa', color: '#7d9a5a' },
  private: { label: 'Alohida xona', color: '#8a2a2c' },
};

const list = ref<Draft[]>([]);
const base = ref('[]');
const loaded = ref(false);
const error = ref('');
const state = ref<'idle' | 'saving' | 'done'>('idle');
const selKey = ref<string | null>(null);
const sel = computed(() => list.value.find((t) => t.key === selKey.value) ?? null);

const snapshot = (arr: Draft[]) => JSON.stringify(arr.map(({ key: _k, ...t }) => t));
function hydrate(rows: DiningTable[]) {
  list.value = rows
    .filter((r) => r.number !== null)
    .map((r) => ({ key: r.id, id: r.id, number: r.number!, seats: r.seats, zone: (TABLE_ZONES as readonly string[]).includes(r.zone) ? (r.zone as Zone) : 'center', shape: r.shape, posX: r.posX, posY: r.posY, isActive: r.isActive }));
  base.value = snapshot(list.value);
}

const changes = computed(() => {
  const a = JSON.parse(base.value) as FloorTableInput[];
  const byId = new Map(a.map((t) => [t.id, JSON.stringify(t)]));
  let n = 0;
  for (const { key: _k, ...t } of list.value) if (!t.id || byId.get(t.id) !== JSON.stringify(t)) n++;
  const ids = new Set(list.value.map((t) => t.id));
  n += a.filter((t) => !ids.has(t.id)).length;
  return n;
});
const validation = computed(() => {
  const nums = list.value.map((t) => t.number);
  const dup = nums.find((n, i) => nums.indexOf(n) !== i);
  if (dup !== undefined) return `№${dup} raqami ikki stolda — raqamlarni tekshiring`;
  if (list.value.some((t) => !Number.isInteger(t.number) || t.number < 1)) return 'Stol raqami 1 dan boshlanishi kerak';
  return '';
});
const stats = computed(() => {
  const on = list.value.filter((t) => t.isActive);
  return { tables: on.length, seats: on.reduce((s, t) => s + t.seats, 0), hidden: list.value.length - on.length };
});
const zoneCount = (z: Zone) => list.value.filter((t) => t.zone === z && t.isActive).length;

async function load() {
  try {
    hydrate(await api<DiningTable[]>('/admin/tables'));
  } catch {
    error.value = "Zal ma'lumotini o'qib bo'lmadi — internetni tekshiring.";
  }
  loaded.value = true;
  await nextTick();
  entrance();
}

// ── Sudrash ──
const floor = ref<HTMLElement>();
const guides = reactive<{ x: number | null; y: number | null }>({ x: null, y: null });
let drag: { key: string; dx: number; dy: number; moved: boolean; sx: number; sy: number } | null = null;
const clamp = (v: number) => Math.max(4, Math.min(96, Math.round(v)));
function pct(e: PointerEvent) {
  const r = floor.value!.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
}
function grab(t: Draft, e: PointerEvent) {
  if (e.button !== 0) return;
  e.preventDefault();
  const p = pct(e);
  drag = { key: t.key, dx: p.x - t.posX, dy: p.y - t.posY, moved: false, sx: e.clientX, sy: e.clientY };
  select(t.key);
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
}
function move(e: PointerEvent) {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 3) return;
  const t = list.value.find((x) => x.key === drag!.key);
  if (!t) return;
  if (!drag.moved) {
    drag.moved = true;
    lift(t.key, true);
  }
  const p = pct(e);
  let x = clamp(p.x - drag.dx);
  let y = clamp(p.y - drag.dy);
  guides.x = guides.y = null;
  for (const o of list.value) {
    if (o.key === t.key) continue;
    if (Math.abs(o.posX - x) <= 1.5) (x = o.posX), (guides.x = o.posX);
    if (Math.abs(o.posY - y) <= 2) (y = o.posY), (guides.y = o.posY);
  }
  t.posX = x;
  t.posY = y;
}
function drop() {
  if (!drag) return;
  if (drag.moved) lift(drag.key, false);
  drag = null;
  guides.x = guides.y = null;
}
function nudge(e: KeyboardEvent) {
  const t = sel.value;
  if (!t || (e.target as HTMLElement).closest('input, textarea')) return;
  const step = e.shiftKey ? 5 : 1;
  const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  const d = map[e.key];
  if (d) {
    e.preventDefault();
    t.posX = clamp(t.posX + d[0]);
    t.posY = clamp(t.posY + d[1]);
  } else if (e.key === 'Escape') select(null);
}

// ── Tanlash, qo'shish, o'chirish ──
function select(key: string | null) {
  if (selKey.value === key) return;
  selKey.value = key;
  if (!key || !motion || motion.reduced) return;
  nextTick(() => {
    motion!.gsap.fromTo(q('.insp-in > *'), { y: 14, opacity: 0, filter: 'blur(4px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.04, duration: 0.6, ease: 'expo.out', clearProps: 'filter' });
    const el = q(`[data-key="${key}"] .ft-halo`)[0];
    if (el) motion!.gsap.fromTo(el, { scale: 0.6, opacity: 0.9 }, { scale: 2.2, opacity: 0, duration: 1, ease: 'expo.out' });
  });
}
function addTable() {
  const n = Math.max(0, ...list.value.map((t) => t.number)) + 1;
  // bo'sh joy: markazdan boshlab spiral bo'ylab boshqa stollardan uzoqroq nuqta
  let spot = { x: 50, y: 50 };
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4;
    const c = { x: clamp(50 + Math.cos(a) * i * 1.6), y: clamp(50 + Math.sin(a) * i * 2.2) };
    if (list.value.every((t) => Math.hypot(t.posX - c.x, (t.posY - c.y) * 0.62) > 9)) {
      spot = c;
      break;
    }
  }
  const t: Draft = { key: `new-${crypto.randomUUID()}`, number: n, seats: 4, zone: 'center', shape: 'round', posX: spot.x, posY: spot.y, isActive: true };
  list.value.push(t);
  select(t.key);
  nextTick(() => {
    const el = q(`[data-key="${t.key}"] .ft-body`)[0];
    if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { scale: 1.6, y: -40, opacity: 0, filter: 'blur(6px)' }, { scale: 1, y: 0, opacity: 1, filter: 'blur(0px)', duration: 1, ease: 'elastic.out(1, 0.6)', clearProps: 'filter' });
  });
}
function removeSel() {
  const t = sel.value;
  if (!t) return;
  const el = q(`[data-key="${t.key}"] .ft-body`)[0];
  const done = () => {
    list.value = list.value.filter((x) => x.key !== t.key);
    selKey.value = null;
  };
  if (el && motion && !motion.reduced) motion.gsap.to(el, { scale: 0, rotate: -40, opacity: 0, duration: 0.5, ease: 'back.in(1.6)', onComplete: done });
  else done();
}
// bosib turib o'chirish
const holdP = ref(0);
let holdTw: { kill: () => void } | null = null;
function holdStart() {
  if (!motion) return removeSel();
  const o = { p: 0 };
  holdTw = motion.gsap.to(o, { p: 1, duration: 1.1, ease: 'none', onUpdate: () => (holdP.value = o.p), onComplete: () => ((holdP.value = 0), removeSel()) });
}
function holdEnd() {
  holdTw?.kill();
  holdTw = null;
  if (holdP.value > 0 && motion) {
    const o = { p: holdP.value };
    motion.gsap.to(o, { p: 0, duration: 0.35, ease: 'expo.out', onUpdate: () => (holdP.value = o.p) });
  }
}
function setShape(s: 'round' | 'rect') {
  const t = sel.value;
  if (!t || t.shape === s) return;
  t.shape = s;
  if (s === 'rect' && t.seats % 2) t.seats++;
  const el = q(`[data-key="${t.key}"] .ft-body`)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { rotate: s === 'rect' ? -25 : 25 }, { rotate: 0, duration: 0.9, ease: 'elastic.out(1, 0.5)' });
}
function seats(d: number) {
  const t = sel.value;
  if (!t) return;
  const step = t.shape === 'rect' ? 2 : 1;
  t.seats = Math.max(step, Math.min(t.shape === 'rect' ? 20 : 12, t.seats + d * step));
  pop('.seat-n');
}
function num(d: number) {
  const t = sel.value;
  if (!t) return;
  t.number = Math.max(1, Math.min(999, t.number + d));
  pop('.num-n');
}
function pop(s: string) {
  if (motion && !motion.reduced) motion.gsap.fromTo(q(s), { scale: 1.25 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
}

// ── Saqlash ──
async function save() {
  if (state.value !== 'idle' || !changes.value) return;
  if (validation.value) return void shake('.dock');
  state.value = 'saving';
  error.value = '';
  try {
    const body = { tables: list.value.map(({ key: _k, ...t }) => t) };
    const saved = await api<DiningTable[]>('/admin/tables', { method: 'PUT', body });
    const keepSel = sel.value ? { n: sel.value.number } : null;
    hydrate(saved);
    if (keepSel) selKey.value = list.value.find((t) => t.number === keepSel.n)?.key ?? null;
    refreshNuxtData('floor');
    state.value = 'done';
    setTimeout(() => (state.value = 'idle'), 1400);
  } catch (e) {
    state.value = 'idle';
    const d = (e as { data?: { message?: string | string[] } }).data?.message;
    const code = (e as { statusCode?: number }).statusCode;
    error.value = code === 403 ? "Zalni faqat restoran egasi o'zgartira oladi." : ((Array.isArray(d) ? d[0] : d) ?? "Saqlab bo'lmadi — internetni tekshiring.");
    shake('.dock');
  }
}
function revert() {
  const keepSel = selKey.value;
  const arr = JSON.parse(base.value) as FloorTableInput[];
  list.value = arr.map((t) => ({ ...t, key: t.id! }));
  selKey.value = list.value.some((t) => t.key === keepSel) ? keepSel : null;
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.ft-body'), { scale: 0.85 }, { scale: 1, duration: 0.7, stagger: 0.02, ease: 'elastic.out(1, 0.5)' });
}

// ── Harakat ──
const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);
function shake(s: string) {
  const el = q(s)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 3, 0] }, duration: 0.5 });
}
function lift(key: string, up: boolean) {
  const el = q(`[data-key="${key}"] .ft-body`)[0];
  if (!el || !motion || motion.reduced) return;
  motion.gsap.to(el, up ? { scale: 1.12, y: -6, duration: 0.35, ease: 'expo.out' } : { scale: 1, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.45)' });
}
function entrance() {
  if (!motion || motion.reduced) return;
  const g = motion.gsap;
  g.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.stat'), { y: 16, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.8 }, 0)
    .fromTo(q('.plan'), { opacity: 0, rotationX: 28, y: 50, transformPerspective: 1400 }, { opacity: 1, rotationX: 0, y: 0, duration: 1.4, clearProps: 'transform' }, 0.05)
    .fromTo(q('.wall'), { scaleX: 0 }, { scaleX: 1, duration: 1, stagger: 0.07, ease: 'expo.inOut' }, 0.4)
    .fromTo(q('.ft-body'), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9, stagger: { each: 0.045, from: 'random' }, ease: 'back.out(1.8)' }, 0.7)
    .fromTo(q('.side > *'), { x: 30, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.08, duration: 1 }, 0.3);
}
watch(changes, (n, o) => {
  const dock = q('.dock')[0];
  if (!dock || !motion || motion.reduced) return;
  if (n && !o) motion.gsap.fromTo(dock, { yPercent: 160 }, { yPercent: 0, duration: 0.8, ease: 'expo.out' });
  if (n && o && n !== o) motion.gsap.fromTo(q('.dock-n'), { yPercent: n > o ? 60 : -60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.4, ease: 'expo.out' });
});
const onKey = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    save();
  } else nudge(e);
};
onMounted(() => {
  motion = useMotion();
  load();
  addEventListener('pointermove', move);
  addEventListener('pointerup', drop);
  addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  removeEventListener('pointermove', move);
  removeEventListener('pointerup', drop);
  removeEventListener('keydown', onKey);
});
onBeforeRouteLeave(() => (changes.value ? confirm("Saqlanmagan o'zgarishlar bor. Baribir chiqasizmi?") : true));
</script>

<template>
  <AdminShell title="Zal xaritasi" eyebrow="Stollar va o'rindiqlar">
    <div ref="root" class="pb-28">
      <Transition name="err"><p v-if="error" class="mb-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ error }}</p></Transition>
      <div v-if="!loaded" class="skel" />

      <div v-else class="grid grid-cols-[minmax(0,1fr)_19.5rem] items-start gap-6">
        <section>
          <div class="mb-4 flex flex-wrap items-center gap-2.5">
            <span class="stat"><b class="tabular-nums">{{ stats.tables }}</b> stol</span>
            <span class="stat"><b class="tabular-nums">{{ stats.seats }}</b> o'rin</span>
            <span v-if="stats.hidden" class="stat is-muted"><b class="tabular-nums">{{ stats.hidden }}</b> yashirin</span>
            <span class="flex-1" />
            <span class="stat is-hint"><UIcon name="i-lucide-move" class="size-3.5" />Sudrang · strelkalar 1% · Shift 5%</span>
            <button type="button" class="add" @click="addTable"><span class="add-plus"><UIcon name="i-lucide-plus" class="size-4" /></span>Stol qo'shish</button>
          </div>

          <div class="plan">
            <div ref="floor" class="floor" @pointerdown.self="select(null)">
              <span class="wall wall-top" aria-hidden="true" />
              <span class="wall wall-left" aria-hidden="true" />
              <span class="wall wall-glass" aria-hidden="true" />
              <span class="wall wall-room" aria-hidden="true" />
              <span v-for="w in 3" :key="`w${w}`" class="win" :style="{ left: `${6 + (w - 1) * 20}%` }" aria-hidden="true" />
              <span class="room-l" aria-hidden="true">Terassa</span>
              <span class="room-l is-priv" aria-hidden="true">Alohida xona</span>
              <span v-if="guides.x !== null" class="guide gx" :style="{ left: `${guides.x}%` }" aria-hidden="true" />
              <span v-if="guides.y !== null" class="guide gy" :style="{ top: `${guides.y}%` }" aria-hidden="true" />

              <button
                v-for="t in list"
                :key="t.key"
                type="button"
                class="ft"
                :class="[`is-${t.shape}`, { 'is-sel': t.key === selKey, 'is-hidden': !t.isActive }]"
                :data-key="t.key"
                :style="{ left: `${t.posX}%`, top: `${t.posY}%`, '--s': t.seats, '--zc': ZONES[t.zone].color }"
                :aria-label="`№${t.number}, ${t.seats} o'rin, ${ZONES[t.zone].label}`"
                :aria-pressed="t.key === selKey"
                @pointerdown="grab(t, $event)"
                @focus="select(t.key)"
              >
                <span class="ft-body">
                  <span v-for="(c, i) in chairs({ id: t.key, no: t.number, zone: t.zone, seats: t.seats, x: 0, y: 0, shape: t.shape })" :key="i" class="ft-chair" :style="{ '--cx': c.x, '--cy': c.y, '--cr': `${c.r}deg` }" />
                  <span class="ft-top"><b>{{ t.number }}</b></span>
                  <span class="ft-halo" />
                </span>
              </button>
            </div>
          </div>

          <ul class="legend mt-4">
            <li v-for="z in TABLE_ZONES" :key="z"><i :style="{ background: ZONES[z].color }" />{{ ZONES[z].label }}<b class="tabular-nums">{{ zoneCount(z) }}</b></li>
          </ul>
        </section>

        <aside class="side">
          <div class="insp">
            <Transition name="swap" mode="out-in">
              <div v-if="sel" :key="sel.key" class="insp-in">
                <p class="eyebrow-s">Tanlangan stol</p>
                <div class="mt-2 flex items-center justify-between">
                  <span class="font-serif text-[2.6rem] leading-none">№<b class="num-n inline-block font-normal">{{ sel.number }}</b></span>
                  <span class="stepper"><button type="button" aria-label="Raqamni kamaytirish" @click="num(-1)">−</button><button type="button" aria-label="Raqamni oshirish" @click="num(1)">+</button></span>
                </div>

                <div class="mt-5">
                  <span class="lbl">O'rindiqlar</span>
                  <div class="seat-row">
                    <button type="button" aria-label="Kamaytirish" @click="seats(-1)">−</button>
                    <b class="seat-n tabular-nums">{{ sel.seats }}</b>
                    <button type="button" aria-label="Ko'paytirish" @click="seats(1)">+</button>
                  </div>
                </div>

                <div class="mt-5">
                  <span class="lbl">Shakl</span>
                  <div class="seg mt-1.5">
                    <button type="button" :class="{ on: sel.shape === 'round' }" @click="setShape('round')"><i class="sh sh-round" />Dumaloq</button>
                    <button type="button" :class="{ on: sel.shape === 'rect' }" @click="setShape('rect')"><i class="sh sh-rect" />To'rtburchak</button>
                  </div>
                </div>

                <div class="mt-5">
                  <span class="lbl">Zona</span>
                  <div class="mt-1.5 flex flex-wrap gap-1.5">
                    <button v-for="z in TABLE_ZONES" :key="z" type="button" class="zchip" :class="{ on: sel.zone === z }" :style="{ '--zc': ZONES[z].color }" @click="sel.zone = z"><i />{{ ZONES[z].label }}</button>
                  </div>
                </div>

                <label class="opt mt-5">
                  <span><UIcon name="i-lucide-eye" class="size-4 text-gold" />Saytda ko'rinadi</span>
                  <button type="button" role="switch" class="sw" :class="{ on: sel.isActive }" :aria-checked="sel.isActive" @click="sel.isActive = !sel.isActive"><i /></button>
                </label>
                <p v-if="!sel.isActive" class="mt-1.5 text-xs text-ink/45">Yashirin stol mijoz xaritasida chiqmaydi, lekin eski band qilishlarda saqlanadi.</p>

                <button type="button" class="hold mt-6" :class="{ 'is-deep': holdP > 0.35 }" :style="{ '--p': holdP }" @pointerdown="holdStart" @pointerup="holdEnd" @pointerleave="holdEnd" @keydown.enter.prevent="holdStart" @keyup.enter="holdEnd">
                  <span class="hold-fill" />
                  <span class="relative flex items-center justify-center gap-2"><UIcon name="i-lucide-trash-2" class="size-4" />Bosib turing — o'chirish</span>
                </button>
              </div>
              <div v-else key="empty" class="insp-in empty">
                <span class="empty-ic"><UIcon name="i-lucide-mouse-pointer-click" class="size-5" /></span>
                <p class="mt-4 font-serif text-xl">Stolni tanlang</p>
                <p class="mt-1.5 text-sm text-ink/50">Xaritadagi stolni bosing yoki sudrang. Yangi stol "Stol qo'shish" tugmasi bilan zal markaziga tushadi.</p>
              </div>
            </Transition>
          </div>

          <div class="tip">
            <UIcon name="i-lucide-sparkles" class="size-4 shrink-0 text-gold" />
            <p>Mijoz bosh sahifadagi "Zal xaritasi"da aynan shu joylashuvni ko'radi va stolni o'zi tanlaydi.</p>
          </div>
        </aside>
      </div>

      <div v-show="changes > 0 || state !== 'idle'" class="dock" :class="state">
        <span class="dock-dot" />
        <span class="flex-1 text-sm">
          <template v-if="state === 'done'">Saqlandi — zal xaritasi yangilandi</template>
          <template v-else-if="validation"><span class="text-[#ffb4a2]">{{ validation }}</span></template>
          <template v-else><b class="dock-n inline-block tabular-nums">{{ changes }}</b> ta stol o'zgardi</template>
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
.eyebrow-s { font-size: 0.6rem; font-weight: 600; letter-spacing: 0.24em; text-transform: uppercase; color: var(--color-wine); }
.lbl { display: block; font-size: 0.6rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.stat { display: inline-flex; align-items: center; gap: 0.4rem; height: 2.1rem; padding: 0 0.9rem; border-radius: 9999px; font-size: 0.8rem; background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.stat b { font-family: var(--font-serif); font-size: 1.1rem; font-weight: 400; }
.stat.is-muted { color: rgb(42 26 23 / 0.5); }
.stat.is-hint { font-size: 0.7rem; color: rgb(42 26 23 / 0.5); background: transparent; box-shadow: none; }
.add { display: inline-flex; align-items: center; gap: 0.55rem; height: 2.4rem; padding: 0 1.1rem 0 0.35rem; border-radius: 9999px; font-size: 0.82rem; font-weight: 600; color: var(--color-cream); background: var(--color-ink); transition: scale 0.4s var(--ease-out-expo), box-shadow 0.4s; }
.add:hover { box-shadow: 0 14px 26px -14px rgb(42 26 23 / 0.8); }
.add:active { scale: 0.96; }
.add-plus { display: grid; place-items: center; width: 1.75rem; height: 1.75rem; border-radius: 9999px; color: var(--color-ink); background: var(--color-gold); transition: rotate 0.6s var(--ease-out-expo); }
.add:hover .add-plus { rotate: 90deg; }

/* ── reja: yuqoridan ko'rilgan parket, me'mor chizmasi uslubida ── */
.plan { padding: 1.1rem; border-radius: 1.8rem; background: linear-gradient(160deg, #2b1b16, #1a100d); box-shadow: 0 40px 70px -40px rgb(26 16 13 / 0.9), inset 0 1px 0 rgb(255 255 255 / 0.06); }
.floor { position: relative; aspect-ratio: 1.6; border-radius: 1rem; overflow: hidden; touch-action: none; user-select: none;
  background:
    radial-gradient(120% 80% at 30% 0%, rgb(255 226 170 / 0.16), transparent 60%),
    repeating-linear-gradient(90deg, rgb(255 255 255 / 0.035) 0 1px, transparent 1px 5%),
    repeating-linear-gradient(0deg, rgb(255 255 255 / 0.035) 0 1px, transparent 1px 8%),
    repeating-linear-gradient(90deg, #5a3a28 0 7%, #533523 7% 14%),
    #4e3222; }
.wall { position: absolute; background: linear-gradient(90deg, #e6d6ba, #c7b08c); box-shadow: 0 4px 10px rgb(0 0 0 / 0.4); transform-origin: left; }
.wall-top { left: 0; right: 30%; top: 0; height: 1.4%; }
.wall-left { left: 0; top: 0; bottom: 0; width: 0.9%; transform-origin: top; }
.wall-glass { left: 70%; top: 0; bottom: 38%; width: 0.5%; background: linear-gradient(rgb(180 220 255 / 0.6), rgb(180 220 255 / 0.25)); transform-origin: top; }
.wall-room { left: 66%; right: 0; top: 64%; height: 1.2%; }
.win { position: absolute; top: 0; width: 13%; height: 1.6%; background: linear-gradient(90deg, #cfe6ff, #fff6e0); box-shadow: 0 0 24px rgb(255 240 210 / 0.6); }
.room-l { position: absolute; right: 3%; top: 4%; font-family: var(--font-serif); font-style: italic; font-size: 0.8rem; color: rgb(239 231 217 / 0.35); pointer-events: none; }
.room-l.is-priv { top: auto; bottom: 3%; }
.guide { position: absolute; z-index: 1; pointer-events: none; background: var(--color-gold); box-shadow: 0 0 10px rgb(200 155 90 / 0.8); }
.gx { top: 0; bottom: 0; width: 1px; }
.gy { left: 0; right: 0; height: 1px; }

.ft { position: absolute; z-index: 2; translate: -50% -50%; width: calc(3.2% + var(--s) * 0.8%); aspect-ratio: 1; outline: none; cursor: grab; touch-action: none; }
.ft:active { cursor: grabbing; }
.ft-body { position: absolute; inset: 0; display: block; transition: opacity 0.4s; }
.ft-top { position: absolute; inset: 13%; display: grid; place-items: center; border-radius: 9999px;
  background: radial-gradient(circle at 35% 30%, #fffaf0, #e9dcc4 60%, #cdb894);
  box-shadow: 0 0 0 2px var(--zc), 0 10px 16px rgb(0 0 0 / 0.45), inset 0 -3px 6px rgb(120 90 50 / 0.25);
  transition: border-radius 0.6s var(--ease-out-expo), box-shadow 0.4s; }
.ft-top b { font-family: var(--font-serif); font-size: clamp(0.7rem, 1.1vw, 1rem); font-weight: 400; color: var(--color-ink); }
.is-rect .ft-top { inset: 24% -14%; border-radius: 0.5rem; }
.ft-chair { position: absolute; left: 50%; top: 50%; width: 26%; height: 20%; margin: -10% 0 0 -13%; border-radius: 0.35rem 0.35rem 0.2rem 0.2rem; background: linear-gradient(#7a5a42, #5e4331); box-shadow: 0 3px 5px rgb(0 0 0 / 0.4);
  transform: translate(calc(var(--cx) * 100% * 2.9), calc(var(--cy) * 100% * 3.8)) rotate(var(--cr));
  transition: transform 0.7s var(--ease-out-expo); }
.is-rect .ft-chair { transform: translate(calc(var(--cx) * 100% * 3.8), calc(var(--cy) * 100% * 3.2)) rotate(var(--cr)); }
.ft-halo { position: absolute; inset: -10%; border-radius: 9999px; border: 2px solid var(--color-gold); opacity: 0; pointer-events: none; }
.ft.is-sel .ft-top { box-shadow: 0 0 0 2px var(--color-gold), 0 0 0 7px rgb(200 155 90 / 0.28), 0 14px 22px rgb(0 0 0 / 0.5); }
.ft.is-hidden .ft-body { opacity: 0.35; }
.ft.is-hidden .ft-top { background: repeating-linear-gradient(-45deg, #d9ccb3 0 4px, #cbbd9f 4px 8px); }
.ft:focus-visible .ft-top { box-shadow: 0 0 0 2px var(--color-gold), 0 0 0 7px rgb(200 155 90 / 0.4); }

.legend { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; font-size: 0.78rem; color: rgb(42 26 23 / 0.6); }
.legend li { display: flex; align-items: center; gap: 0.45rem; }
.legend i { width: 0.6rem; height: 0.6rem; border-radius: 9999px; }
.legend b { font-weight: 600; color: var(--color-ink); }

/* ── inspektor ── */
.side { position: sticky; top: 1rem; display: grid; gap: 1rem; }
.insp { min-height: 27rem; padding: 1.4rem 1.4rem 1.5rem; border-radius: 1.7rem; background: linear-gradient(180deg, rgb(255 255 255 / 0.78), rgb(255 255 255 / 0.52)); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 30px 50px -34px rgb(42 26 23 / 0.6); }
.empty { display: grid; justify-items: center; padding-top: 4rem; text-align: center; }
.empty-ic { display: grid; place-items: center; width: 3.2rem; height: 3.2rem; border-radius: 9999px; color: var(--color-wine); background: rgb(106 26 28 / 0.08); animation: bob 2.6s ease-in-out infinite; }
@keyframes bob { 50% { translate: 0 -5px; } }
.stepper { display: inline-flex; gap: 0.2rem; padding: 0.2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.stepper button { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 9999px; font-size: 1.1rem; transition: background-color 0.3s, scale 0.3s; }
.stepper button:hover { background: #fff; }
.stepper button:active { scale: 0.9; }
.seat-row { display: flex; align-items: center; justify-content: space-between; margin-top: 0.4rem; padding: 0.3rem; border-radius: 1.1rem; background: rgb(42 26 23 / 0.05); }
.seat-row button { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 0.85rem; font-size: 1.3rem; background: #fff; box-shadow: 0 4px 10px -6px rgb(42 26 23 / 0.5); transition: scale 0.3s var(--ease-out-expo); }
.seat-row button:active { scale: 0.92; }
.seat-n { font-family: var(--font-serif); font-size: 1.9rem; font-weight: 400; }
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem; padding: 0.25rem; border-radius: 1rem; background: rgb(42 26 23 / 0.06); }
.seg button { display: flex; align-items: center; justify-content: center; gap: 0.5rem; height: 2.4rem; border-radius: 0.8rem; font-size: 0.8rem; color: rgb(42 26 23 / 0.6); transition: background-color 0.4s, color 0.4s, box-shadow 0.4s; }
.seg button.on { color: var(--color-ink); background: #fff; box-shadow: 0 6px 14px -8px rgb(42 26 23 / 0.6); }
.sh { width: 0.85rem; height: 0.85rem; border: 1.5px solid currentColor; }
.sh-round { border-radius: 9999px; }
.sh-rect { width: 1.1rem; height: 0.7rem; border-radius: 0.15rem; }
.zchip { display: inline-flex; align-items: center; gap: 0.4rem; height: 1.95rem; padding: 0 0.75rem; border-radius: 9999px; font-size: 0.74rem; background: rgb(42 26 23 / 0.05); transition: background-color 0.35s, color 0.35s, scale 0.35s var(--ease-out-expo); }
.zchip i { width: 0.5rem; height: 0.5rem; border-radius: 9999px; background: var(--zc); transition: box-shadow 0.35s; }
.zchip:active { scale: 0.95; }
.zchip.on { color: var(--color-cream); background: var(--color-ink); }
.zchip.on i { box-shadow: 0 0 0 3px rgb(255 255 255 / 0.2); }
.opt { display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; font-size: 0.9rem; }
.opt > span:first-child { display: flex; align-items: center; gap: 0.5rem; }
.sw { position: relative; width: 2.7rem; height: 1.6rem; flex-shrink: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.15); transition: background-color 0.4s; }
.sw i { position: absolute; top: 0.15rem; left: 0.15rem; width: 1.3rem; height: 1.3rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / 0.2); transition: translate 0.5s var(--ease-out-expo), width 0.25s; }
.sw:active i { width: 1.55rem; }
.sw.on { background: #3d7d4a; }
.sw.on i { translate: 1.1rem 0; }
.sw.on:active i { translate: 0.85rem 0; }
.hold { --p: 0; position: relative; width: 100%; height: 2.8rem; overflow: hidden; border-radius: 0.95rem; font-size: 0.8rem; color: #a23a22; background: rgb(162 58 34 / 0.08); user-select: none; }
.hold-fill { position: absolute; inset: 0; background: #a23a22; transform: scaleX(var(--p)); transform-origin: left; }
.hold > span:last-child { transition: color 0.2s; }
.hold.is-deep > span:last-child { color: var(--color-cream); }
.tip { display: flex; gap: 0.6rem; padding: 0.9rem 1rem; border-radius: 1.2rem; font-size: 0.78rem; color: rgb(42 26 23 / 0.6); background: rgb(200 155 90 / 0.12); }
.swap-enter-active, .swap-leave-active { transition: opacity 0.3s, translate 0.45s var(--ease-out-expo); }
.swap-enter-from { opacity: 0; translate: 0 10px; }
.swap-leave-to { opacity: 0; translate: 0 -10px; }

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
.skel { height: 32rem; border-radius: 1.8rem; background: linear-gradient(100deg, rgb(255 255 255 / 0.35) 30%, rgb(255 255 255 / 0.75) 50%, rgb(255 255 255 / 0.35) 70%) 0 0 / 300% 100%; animation: shimmer 1.6s infinite linear; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
@media (prefers-reduced-motion: reduce) { .dock-dot, .skel, .empty-ic { animation: none; } }
</style>
