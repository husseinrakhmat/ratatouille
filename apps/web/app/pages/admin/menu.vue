<script setup lang="ts">
/**
 * Menyu ustaxonasi.
 *  Chapda bo'limlar relsi: sudrab tartiblanadi, ko'z belgisi bilan saytdan yashiriladi,
 *  nomi ikki marta bosib tahrirlanadi.
 *  O'rtada bo'lim taomlari — oq chinni likopchalar. Har birida stop-list kaliti:
 *  o'chirilganda likopcha rangsizlanadi va ustiga qizil "Stop" lentasi tortiladi.
 *  Likopchalarni sudrab tartibini o'zgartirasiz; o'zgarish darhol saytga yoziladi.
 *  Taom bosilsa — o'ngdan tahrirlash varag'i (DishEditor) ochiladi.
 */
import type { AdminMenuCategory, MenuItem } from '@ratatouille/shared';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Menyu — Ratatouille admin', robots: 'noindex' });
const { api, me } = useAdmin();

const cats = ref<AdminMenuCategory[]>([]);
const activeId = ref('');
const loaded = ref(false);
const failed = ref('');
const query = ref('');
const onlyStop = ref(false);
const editing = ref<{ item: MenuItem | null } | null>(null);
const busy = ref(new Set<string>());

const active = computed(() => cats.value.find((c) => c.id === activeId.value) ?? null);
const total = computed(() => cats.value.reduce((n, c) => n + c.items.length, 0));
const stopCount = computed(() => cats.value.reduce((n, c) => n + c.items.filter((i) => !i.isAvailable).length, 0));
const searching = computed(() => query.value.trim().length > 0);
const shown = computed<MenuItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  const pool = searching.value ? cats.value.flatMap((c) => c.items) : active.value?.items ?? [];
  return pool.filter((i) => (!onlyStop.value || !i.isAvailable) && (!q || Object.values(i.name).some((n) => n?.toLowerCase().includes(q))));
});
const canDrag = computed(() => !searching.value && !onlyStop.value);
const catName = (id: string) => cats.value.find((c) => c.id === id)?.name.uz ?? '';

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);
const errMsg = (e: unknown, fb: string) => {
  const d = (e as { data?: { message?: string | string[] }; statusCode?: number }).data?.message;
  if ((e as { statusCode?: number }).statusCode === 403) return "Menyuni faqat restoran egasi o'zgartira oladi.";
  return (Array.isArray(d) ? d[0] : d) ?? fb;
};

async function load() {
  try {
    cats.value = await api<AdminMenuCategory[]>('/admin/menu');
    if (!cats.value.some((c) => c.id === activeId.value)) activeId.value = cats.value[0]?.id ?? '';
    failed.value = '';
    if (!loaded.value) {
      loaded.value = true;
      await nextTick();
      entrance();
    }
  } catch (e) {
    loaded.value = true;
    failed.value = errMsg(e, "Menyuni yuklab bo'lmadi — internetni tekshiring.");
  }
}

// ── Bo'lim almashtirish ──
function placePill(instant = false) {
  const el = q(`.rail-item[data-id="${activeId.value}"]`)[0];
  const pill = q('.rail-pill')[0];
  if (!el || !pill || !motion) return;
  motion.gsap.to(pill, { y: el.offsetTop, height: el.offsetHeight, opacity: 1, duration: instant || motion.reduced ? 0 : 0.7, ease: 'expo.out' });
}
async function pick(id: string) {
  if (id === activeId.value && !searching.value) return;
  query.value = '';
  const from = cats.value.findIndex((c) => c.id === activeId.value);
  const to = cats.value.findIndex((c) => c.id === id);
  const dir = to > from ? 1 : -1;
  if (motion && !motion.reduced) await motion.gsap.to(q('.dish'), { y: -20 * dir, opacity: 0, stagger: 0.015, duration: 0.22, ease: 'power2.in' });
  activeId.value = id;
  placePill();
  await nextTick();
  dealIn(dir);
}
function dealIn(dir = 1) {
  if (!motion || motion.reduced) return;
  motion.gsap.fromTo(q('.dish'), { y: 40 * dir, opacity: 0, rotationX: -18 * dir, transformPerspective: 900 }, { y: 0, opacity: 1, rotationX: 0, stagger: { each: 0.04, from: 'start' }, duration: 0.9, ease: 'expo.out', clearProps: 'transform' });
  motion.gsap.fromTo(q('.dish .d-plate'), { rotation: -50 * dir, scale: 0.8 }, { rotation: 0, scale: 1, stagger: 0.04, duration: 1.3, ease: 'expo.out' });
  motion.gsap.fromTo(q('.head-title'), { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out' });
}

// ── Stop-list ──
async function toggleAvail(i: MenuItem, e: MouseEvent) {
  const card = (e.currentTarget as HTMLElement).closest('.dish');
  busy.value.add(i.id);
  const next = !i.isAvailable;
  patchLocal({ ...i, isAvailable: next });
  if (motion && !motion.reduced && card) {
    const ribbon = card.querySelector('.ribbon');
    if (!next && ribbon) motion.gsap.fromTo(ribbon, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'expo.out', delay: 0.05 });
    motion.gsap.fromTo(card.querySelector('.d-plate'), { rotation: next ? -25 : 0 }, { rotation: next ? 0 : 8, duration: 0.9, ease: 'expo.out' });
  }
  try {
    await api('/admin/menu/items/availability', { method: 'PATCH', body: { ids: [i.id], isAvailable: next } });
  } catch (err) {
    patchLocal({ ...i, isAvailable: !next });
    failed.value = errMsg(err, "O'zgartirib bo'lmadi.");
  } finally {
    busy.value.delete(i.id);
  }
}
function patchLocal(item: MenuItem) {
  cats.value = cats.value.map((c) => ({ ...c, items: c.items.map((x) => (x.id === item.id ? item : x)) }));
}

// ── Taomlarni sudrab tartiblash (Flip bilan) ──
const dragId = ref<string | null>(null);
function onDragStart(id: string, e: DragEvent) {
  if (!canDrag.value) return e.preventDefault();
  dragId.value = id;
  e.dataTransfer?.setData('text/plain', id);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
}
function onDragOver(overId: string) {
  if (!dragId.value || dragId.value === overId || !active.value || !motion) return;
  const list = [...active.value.items];
  const a = list.findIndex((x) => x.id === dragId.value);
  const b = list.findIndex((x) => x.id === overId);
  if (a < 0 || b < 0) return;
  const state = motion.Flip.getState(q('.dish'));
  list.splice(b, 0, list.splice(a, 1)[0]!);
  active.value.items = list;
  nextTick(() => motion!.Flip.from(state, { duration: 0.5, ease: 'expo.out', absolute: false }));
}
async function onDragEnd() {
  if (!dragId.value || !active.value) return;
  dragId.value = null;
  try {
    await api(`/admin/menu/categories/${active.value.id}/items/order`, { method: 'PUT', body: { ids: active.value.items.map((i) => i.id) } });
  } catch (e) {
    failed.value = errMsg(e, "Tartibni saqlab bo'lmadi.");
    load();
  }
}

// ── Bo'limlar ──
const catDrag = ref<string | null>(null);
function onCatOver(overId: string) {
  if (!catDrag.value || catDrag.value === overId || !motion) return;
  const list = [...cats.value];
  const a = list.findIndex((x) => x.id === catDrag.value);
  const b = list.findIndex((x) => x.id === overId);
  const state = motion.Flip.getState(q('.rail-item'));
  list.splice(b, 0, list.splice(a, 1)[0]!);
  cats.value = list;
  nextTick(() => {
    motion!.Flip.from(state, { duration: 0.5, ease: 'expo.out' });
    placePill(true);
  });
}
async function onCatEnd() {
  if (!catDrag.value) return;
  catDrag.value = null;
  try {
    await api('/admin/menu/categories/order', { method: 'PUT', body: { ids: cats.value.map((c) => c.id) } });
  } catch (e) {
    failed.value = errMsg(e, "Tartibni saqlab bo'lmadi.");
    load();
  }
}
async function toggleCat(c: AdminMenuCategory) {
  const next = !c.isActive;
  c.isActive = next;
  try {
    await api(`/admin/menu/categories/${c.id}`, { method: 'PATCH', body: { isActive: next } });
  } catch (e) {
    c.isActive = !next;
    failed.value = errMsg(e, "O'zgartirib bo'lmadi.");
  }
}
const renaming = ref<string | null>(null);
const renameText = ref('');
async function startRename(c: AdminMenuCategory) {
  renaming.value = c.id;
  renameText.value = c.name.uz;
  await nextTick();
  q('.rename')[0]?.focus();
}
async function commitRename(c: AdminMenuCategory) {
  const v = renameText.value.trim();
  renaming.value = null;
  if (!v || v === c.name.uz) return;
  const old = c.name;
  c.name = { ...c.name, uz: v };
  try {
    await api(`/admin/menu/categories/${c.id}`, { method: 'PATCH', body: { name: { ...old, uz: v } } });
  } catch (e) {
    c.name = old;
    failed.value = errMsg(e, "Nomni saqlab bo'lmadi.");
  }
}
const adding = ref(false);
const newCat = ref('');
async function addCat() {
  const v = newCat.value.trim();
  if (!v) return void (adding.value = false);
  try {
    const c = await api<AdminMenuCategory>('/admin/menu/categories', { method: 'POST', body: { name: { uz: v } } });
    cats.value = [...cats.value, c];
    newCat.value = '';
    adding.value = false;
    await nextTick();
    const el = q(`.rail-item[data-id="${c.id}"]`)[0];
    if (motion && !motion.reduced && el) motion.gsap.fromTo(el, { x: -30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.8, ease: 'expo.out' });
    pick(c.id);
  } catch (e) {
    failed.value = errMsg(e, "Bo'lim qo'shib bo'lmadi.");
  }
}
const armedCat = ref<string | null>(null);
async function removeCat(c: AdminMenuCategory) {
  if (c.items.length) return void (failed.value = "Bo'limda taomlar bor — avval ularni boshqa bo'limga o'tkazing yoki o'chiring.");
  if (armedCat.value !== c.id) {
    armedCat.value = c.id;
    setTimeout(() => armedCat.value === c.id && (armedCat.value = null), 2600);
    return;
  }
  try {
    await api(`/admin/menu/categories/${c.id}`, { method: 'DELETE' });
    const el = q(`.rail-item[data-id="${c.id}"]`)[0];
    if (motion && !motion.reduced && el) await motion.gsap.to(el, { x: -40, opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, duration: 0.5, ease: 'expo.in' });
    cats.value = cats.value.filter((x) => x.id !== c.id);
    if (activeId.value === c.id) pick(cats.value[0]?.id ?? '');
    else nextTick(() => placePill());
  } catch (e) {
    failed.value = errMsg(e, "O'chirib bo'lmadi.");
  }
}

// ── Tahrirlash varag'i ──
const sheet = ref<HTMLElement>();
const editor = ref<{ tryClose: () => void }>();
async function openEditor(item: MenuItem | null, from?: HTMLElement) {
  if (!active.value && !item) return;
  editing.value = { item };
  await nextTick();
  if (!motion || motion.reduced || !sheet.value) return;
  const tl = motion.gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo(q('.sheet-bg'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
    .fromTo(sheet.value, { xPercent: 104 }, { xPercent: 0, duration: 0.9 }, 0)
    .fromTo(sheet.value.querySelectorAll('[data-s]'), { x: 36, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.045, duration: 0.8 }, 0.15);
  // Likopcha kartadan varaqqa uchib o'tadi
  const src = from?.querySelector<HTMLElement>('.d-plate');
  const dst = sheet.value.querySelector<HTMLElement>('.slot');
  if (src && dst) {
    const a = src.getBoundingClientRect();
    const b = dst.getBoundingClientRect();
    const ghost = src.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, { position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: '95', pointerEvents: 'none', margin: '0' });
    document.body.appendChild(ghost);
    motion.gsap.set(dst, { opacity: 0 });
    motion.gsap.to(ghost, {
      x: b.left + b.width / 2 - (a.left + a.width / 2),
      y: b.top + b.height / 2 - (a.top + a.height / 2),
      scale: b.width / a.width,
      rotation: 200,
      duration: 1,
      ease: 'expo.inOut',
      onComplete: () => {
        motion!.gsap.set(dst, { opacity: 1 });
        ghost.remove();
      },
    });
  }
}
async function closeEditor() {
  if (motion && !motion.reduced && sheet.value) {
    await motion.gsap.timeline().to(sheet.value, { xPercent: 104, duration: 0.6, ease: 'expo.in' }, 0).to(q('.sheet-bg'), { opacity: 0, duration: 0.4 }, 0.15);
  }
  editing.value = null;
}
async function onSaved(item: MenuItem, isNew: boolean) {
  const state = motion?.Flip.getState(q('.dish'));
  cats.value = cats.value.map((c) => {
    const items = c.items.filter((x) => x.id !== item.id);
    if (c.id !== item.categoryId) return { ...c, items };
    const old = c.items.findIndex((x) => x.id === item.id);
    if (old >= 0 && !isNew && c.items[old]?.categoryId === item.categoryId) items.splice(old, 0, item);
    else items.push(item);
    return { ...c, items };
  });
  await closeEditor();
  if (item.categoryId !== activeId.value) await pick(item.categoryId);
  await nextTick();
  if (state && motion && !motion.reduced) motion.Flip.from(state, { duration: 0.6, ease: 'expo.out', onEnter: (els) => motion!.gsap.fromTo(els, { y: -60, opacity: 0, scale: 0.85 }, { y: 0, opacity: 1, scale: 1, duration: 1, ease: 'expo.out' }) });
  const el = q(`.dish[data-id="${item.id}"]`)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { boxShadow: '0 0 0 4px rgba(200,155,90,0.7)' }, { boxShadow: '0 0 0 0px rgba(200,155,90,0)', duration: 1.8, delay: 0.4 });
}
async function onDeleted(id: string) {
  await closeEditor();
  const el = q(`.dish[data-id="${id}"]`)[0];
  if (el && motion && !motion.reduced) await motion.gsap.to(el, { scale: 0.6, rotation: -12, opacity: 0, y: 30, duration: 0.55, ease: 'expo.in' });
  const state = motion?.Flip.getState(q('.dish'));
  cats.value = cats.value.map((c) => ({ ...c, items: c.items.filter((x) => x.id !== id) }));
  await nextTick();
  if (state && motion && !motion.reduced) motion.Flip.from(state, { duration: 0.6, ease: 'expo.out' });
}

function entrance() {
  if (!motion) return;
  placePill(true);
  if (motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.rail'), { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 1 }, 0)
    .fromTo(q('.rail-item'), { x: -24, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.8 }, 0.15)
    .fromTo(q('.rail-pill'), { scaleY: 0.3, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.8 }, 0.45)
    .fromTo(q('.toolbar > *'), { y: -14, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.8 }, 0.2)
    .add(() => dealIn(1), 0.3);
}

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && editing.value) editor.value?.tryClose();
  if (e.key === 'n' && !editing.value && !(e.target as HTMLElement).closest('input,textarea')) openEditor(null);
};
onMounted(() => {
  motion = useMotion();
  load();
  addEventListener('keydown', onKey);
  addEventListener('resize', () => placePill(true));
});
onBeforeUnmount(() => removeEventListener('keydown', onKey));
const TAG_ICON: Record<string, string> = { spicy: 'i-lucide-flame', vegetarian: 'i-lucide-leaf', new: 'i-lucide-sparkles', popular: 'i-lucide-heart' };
</script>

<template>
  <AdminShell title="Menyu" eyebrow="Ustaxona">
    <template #actions>
      <button type="button" class="new-btn" :disabled="!active" @click="openEditor(null)">
        <span class="new-ic"><UIcon name="i-lucide-plus" class="size-4" /></span>Yangi taom<kbd>N</kbd>
      </button>
    </template>

    <div ref="root">
      <p v-if="me && me.role !== 'admin'" class="note-box"><UIcon name="i-lucide-lock" class="size-4" />Menyuni faqat restoran egasi o'zgartira oladi.</p>
      <Transition name="err"><p v-if="failed" class="mb-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ failed }}<button type="button" class="ml-1 underline" @click="failed = ''">yopish</button></p></Transition>

      <div class="grid grid-cols-[17rem_minmax(0,1fr)] items-start gap-6">
        <!-- Bo'limlar relsi -->
        <aside class="rail">
          <p class="flex items-baseline justify-between px-2 text-[0.62rem] font-semibold tracking-[0.22em] text-ink/45 uppercase">Bo'limlar <span class="tabular-nums">{{ total }} taom</span></p>
          <div class="relative mt-3">
            <span class="rail-pill" aria-hidden="true" />
            <div
              v-for="c in cats"
              :key="c.id"
              class="rail-item"
              :class="{ on: c.id === activeId && !searching, off: !c.isActive, dragging: catDrag === c.id }"
              :data-id="c.id"
              draggable="true"
              @dragstart="catDrag = c.id"
              @dragover.prevent="onCatOver(c.id)"
              @dragend="onCatEnd"
            >
              <UIcon name="i-lucide-grip-vertical" class="grip size-3.5" />
              <input v-if="renaming === c.id" v-model="renameText" class="rename" maxlength="60" @keydown.enter="commitRename(c)" @keydown.esc="renaming = null" @blur="commitRename(c)" />
              <button v-else type="button" class="rail-name" :title="'Ikki marta bosib nomini o‘zgartiring'" @click="pick(c.id)" @dblclick="startRename(c)">
                <span class="truncate">{{ c.name.uz }}</span>
                <small class="tabular-nums">{{ c.items.length }}</small>
              </button>
              <button type="button" class="rail-act" :aria-label="c.isActive ? 'Saytdan yashirish' : 'Saytda ko‘rsatish'" :title="c.isActive ? 'Saytda ko‘rinadi' : 'Saytdan yashirilgan'" @click="toggleCat(c)">
                <UIcon :name="c.isActive ? 'i-lucide-eye' : 'i-lucide-eye-off'" class="size-3.5" />
              </button>
              <button v-if="!c.items.length" type="button" class="rail-act danger" :class="{ armed: armedCat === c.id }" :aria-label="armedCat === c.id ? 'Tasdiqlash: o‘chirish' : 'Bo‘limni o‘chirish'" @click="removeCat(c)">
                <UIcon :name="armedCat === c.id ? 'i-lucide-check' : 'i-lucide-trash-2'" class="size-3.5" />
              </button>
            </div>
          </div>
          <form v-if="adding" class="mt-2 flex gap-1.5 px-1" @submit.prevent="addCat">
            <input v-model="newCat" class="rename flex-1" placeholder="Bo'lim nomi" maxlength="60" autofocus @keydown.esc="adding = false" />
            <button type="submit" class="rail-act on"><UIcon name="i-lucide-check" class="size-3.5" /></button>
          </form>
          <button v-else type="button" class="add-cat" @click="adding = true"><UIcon name="i-lucide-plus" class="size-3.5" />Bo'lim qo'shish</button>
          <p class="mt-4 px-2 text-[0.66rem] leading-relaxed text-ink/40">Sudrab tartiblang · nomini o'zgartirish uchun ikki marta bosing · <UIcon name="i-lucide-eye-off" class="inline size-3" /> — saytdan yashirish</p>
        </aside>

        <!-- Taomlar -->
        <section>
          <div class="toolbar">
            <h2 class="head-title font-serif text-[2.2rem] leading-none">
              <template v-if="searching">Qidiruv</template>
              <template v-else>{{ active?.name.uz ?? 'Menyu' }}</template>
              <span v-if="active && !active.isActive && !searching" class="hidden-chip">saytda yashirin</span>
            </h2>
            <label class="search">
              <UIcon name="i-lucide-search" class="size-4 text-ink/40" />
              <input v-model="query" type="search" placeholder="Taom qidirish" aria-label="Taom qidirish" />
            </label>
            <button type="button" class="stop-chip" :class="{ on: onlyStop }" @click="onlyStop = !onlyStop">
              <i class="stop-dot" />Stop-list <b class="tabular-nums">{{ stopCount }}</b>
            </button>
          </div>

          <div v-if="!loaded" class="grid grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-4">
            <div v-for="n in 8" :key="n" class="skel" />
          </div>
          <div v-else class="grid grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-4">
            <article
              v-for="i in shown"
              :key="i.id"
              class="dish"
              :class="{ stop: !i.isAvailable, dragging: dragId === i.id, nodrag: !canDrag }"
              :data-id="i.id"
              :draggable="canDrag"
              @dragstart="onDragStart(i.id, $event)"
              @dragover.prevent="onDragOver(i.id)"
              @dragend="onDragEnd"
            >
              <button type="button" class="d-open" :aria-label="`${i.name.uz} — tahrirlash`" @click="openEditor(i, ($event.currentTarget as HTMLElement).closest('.dish') as HTMLElement)">
                <span class="d-plate"><MenuPlate :src="menuImage(i)" :name="i.name.uz" /></span>
                <span class="ribbon" aria-hidden="true">Stop</span>
                <span class="mt-3 block truncate font-serif text-[1.3rem] leading-tight">{{ i.name.uz }}</span>
                <span class="mt-0.5 flex items-center gap-1.5 text-[0.72rem] text-ink/45">
                  <template v-if="searching">{{ catName(i.categoryId) }} ·</template>
                  <template v-if="i.weight">{{ i.weight }} g</template>
                  <UIcon v-for="t in i.tags" :key="t" :name="TAG_ICON[t]!" class="size-3 text-gold" />
                  <span v-if="!i.imageUrl && !menuImage(i)" class="text-wine/70">· surat yo'q</span>
                </span>
              </button>
              <div class="d-foot">
                <span class="tabular-nums">{{ sum(i.price) }}</span>
                <button type="button" role="switch" class="sw" :class="{ on: i.isAvailable }" :aria-checked="i.isAvailable" :aria-label="`${i.name.uz} sotuvda`" :disabled="busy.has(i.id)" @click="toggleAvail(i, $event)"><i /></button>
              </div>
            </article>
            <button v-if="active && !searching && !onlyStop" type="button" class="dish add" @click="openEditor(null)">
              <span class="add-plate"><UIcon name="i-lucide-plus" class="size-7" /></span>
              <span class="mt-3 font-serif text-xl">Taom qo'shish</span>
              <span class="text-[0.72rem] text-ink/45">{{ active.name.uz }} bo'limiga</span>
            </button>
          </div>
          <p v-if="loaded && !shown.length && (searching || onlyStop)" class="empty">
            <UIcon :name="onlyStop ? 'i-lucide-circle-check' : 'i-lucide-search-x'" class="size-6 text-gold" />
            <span class="mt-2 font-serif text-xl">{{ onlyStop ? 'Stop-list bo‘sh — hamma taom sotuvda' : 'Hech narsa topilmadi' }}</span>
          </p>
        </section>
      </div>

      <Teleport to="body">
        <div v-if="editing" class="sheet-root">
          <div class="sheet-bg" @click="editor?.tryClose()" />
          <aside ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-label="Taom" data-lenis-prevent>
            <AdminDishEditor ref="editor" :item="editing.item" :categories="cats" :category-id="activeId" @saved="onSaved" @deleted="onDeleted" @close="closeEditor" />
          </aside>
        </div>
      </Teleport>
    </div>
  </AdminShell>
</template>

<style scoped>
.new-btn { display: inline-flex; align-items: center; gap: 0.6rem; height: 2.6rem; padding: 0 0.5rem 0 0.35rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; color: var(--color-cream); background: var(--color-wine); box-shadow: 0 12px 24px -14px rgb(106 26 28 / 0.9); transition: filter 0.3s, scale 0.4s var(--ease-out-expo); }
.new-btn:hover { filter: brightness(1.12); }
.new-btn:hover .new-ic { rotate: 90deg; }
.new-btn:active { scale: 0.96; }
.new-btn:disabled { opacity: 0.5; }
.new-ic { display: grid; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 9999px; background: rgb(255 255 255 / 0.15); transition: rotate 0.5s var(--ease-out-expo); }
.new-btn kbd { padding: 0.05rem 0.4rem; border-radius: 0.35rem; font-family: var(--font-sans); font-size: 0.62rem; background: rgb(255 255 255 / 0.15); }
.note-box { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; padding: 0.7rem 1rem; border-radius: 1rem; font-size: 0.85rem; color: #6b4a16; background: rgb(200 155 90 / 0.16); }

.rail { position: sticky; top: 1rem; padding: 1rem 0.6rem; border-radius: 1.6rem; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.85); }
.rail-pill { position: absolute; top: 0; left: 0; right: 0; border-radius: 1rem; background: var(--color-ink); opacity: 0; box-shadow: 0 14px 26px -16px rgb(42 26 23 / 0.95); pointer-events: none; }
.rail-item { position: relative; display: flex; align-items: center; gap: 0.2rem; padding: 0.15rem 0.3rem 0.15rem 0.2rem; border-radius: 1rem; color: rgb(42 26 23 / 0.75); transition: color 0.4s, opacity 0.3s; }
.rail-item.on { color: var(--color-cream); }
.rail-item.off .rail-name span { opacity: 0.45; text-decoration: line-through; text-decoration-thickness: 1px; }
.rail-item.dragging { opacity: 0.4; }
.grip { flex-shrink: 0; opacity: 0; cursor: grab; transition: opacity 0.3s; }
.rail-item:hover .grip { opacity: 0.45; }
.rail-name { display: flex; flex: 1; min-width: 0; align-items: center; justify-content: space-between; gap: 0.4rem; height: 2.6rem; padding: 0 0.3rem; text-align: left; font-family: var(--font-serif); font-size: 1.15rem; }
.rail-name small { font-family: var(--font-sans); font-size: 0.68rem; opacity: 0.5; }
.rail-act { display: grid; place-items: center; width: 1.8rem; height: 1.8rem; flex-shrink: 0; border-radius: 0.6rem; opacity: 0; transition: opacity 0.3s, background-color 0.3s, color 0.3s; }
.rail-item:hover .rail-act, .rail-item.off .rail-act:first-of-type, .rail-act.armed, .rail-act.on { opacity: 1; }
.rail-act:hover { background: rgb(255 255 255 / 0.15); }
.rail-item:not(.on) .rail-act:hover { background: rgb(42 26 23 / 0.07); }
.rail-act.danger.armed { color: var(--color-cream); background: #a23a22; }
.rename { width: 100%; height: 2.3rem; padding: 0 0.6rem; border-radius: 0.7rem; font-family: var(--font-serif); font-size: 1.05rem; color: var(--color-ink); background: #fff; box-shadow: inset 0 0 0 1.5px var(--color-gold); outline: none; }
.add-cat { display: flex; align-items: center; gap: 0.4rem; width: 100%; margin-top: 0.4rem; padding: 0.6rem 0.8rem; border-radius: 1rem; font-size: 0.8rem; color: rgb(42 26 23 / 0.5); border: 1px dashed rgb(42 26 23 / 0.15); transition: color 0.3s, border-color 0.3s, background-color 0.3s; }
.add-cat:hover { color: var(--color-wine); border-color: rgb(106 26 28 / 0.35); background: rgb(255 255 255 / 0.5); }

.toolbar { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1.2rem; }
.toolbar h2 { flex: 1; display: flex; align-items: baseline; gap: 0.7rem; min-width: 0; overflow: hidden; }
.hidden-chip { font-family: var(--font-sans); font-size: 0.66rem; letter-spacing: 0.12em; text-transform: uppercase; padding: 0.25rem 0.6rem; border-radius: 9999px; color: rgb(42 26 23 / 0.55); background: rgb(42 26 23 / 0.07); }
.search { display: flex; align-items: center; gap: 0.5rem; width: 15rem; height: 2.6rem; padding: 0 0.9rem; border-radius: 9999px; background: rgb(255 255 255 / 0.65); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: width 0.5s var(--ease-out-expo), box-shadow 0.3s; }
.search:focus-within { width: 19rem; background: #fff; box-shadow: inset 0 0 0 1.5px var(--color-gold); }
.search input { flex: 1; min-width: 0; font-size: 0.88rem; background: transparent; outline: none; }
.stop-chip { display: inline-flex; align-items: center; gap: 0.5rem; height: 2.6rem; padding: 0 1rem; border-radius: 9999px; font-size: 0.8rem; color: rgb(42 26 23 / 0.7); background: rgb(255 255 255 / 0.65); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: color 0.35s, background-color 0.35s; }
.stop-chip.on { color: var(--color-cream); background: #a23a22; box-shadow: none; }
.stop-dot { width: 0.45rem; height: 0.45rem; border-radius: 9999px; background: #a23a22; }
.stop-chip.on .stop-dot { background: var(--color-cream); }

.dish {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 1rem 1rem 0.85rem;
  border-radius: 1.6rem;
  background: linear-gradient(180deg, #fffdf8, #f8f1e4);
  box-shadow: 0 0 0 1px rgb(42 26 23 / 0.04), 0 22px 36px -26px rgb(42 26 23 / 0.55);
  transition: translate 0.5s var(--ease-out-expo), box-shadow 0.5s;
  cursor: grab;
}
.dish.nodrag { cursor: default; }
.dish:hover { translate: 0 -4px; box-shadow: 0 0 0 1px rgb(42 26 23 / 0.05), 0 32px 46px -28px rgb(42 26 23 / 0.6); }
.dish.dragging { opacity: 0.35; }
.d-open { display: block; text-align: left; overflow: hidden; }
.d-plate { display: block; width: 78%; margin: 0 auto; transition: rotate 1.2s var(--ease-out-expo), filter 0.6s, opacity 0.6s; }
.dish:hover .d-plate { rotate: 14deg; }
.dish.stop .d-plate { filter: grayscale(1) contrast(0.9); opacity: 0.55; }
.dish.stop .font-serif { color: rgb(42 26 23 / 0.5); }
.ribbon { position: absolute; top: 2.6rem; left: -0.2rem; right: -0.2rem; height: 1.7rem; display: grid; place-items: center; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.4em; text-transform: uppercase; color: var(--color-cream); background: #a23a22; box-shadow: 0 10px 20px -10px rgb(162 58 34 / 0.9); rotate: -8deg; transform: scaleX(0); transform-origin: 0 50%; pointer-events: none; }
.dish.stop .ribbon { transform: scaleX(1); }
.d-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 0.8rem; padding-top: 0.7rem; border-top: 1px dashed rgb(42 26 23 / 0.12); font-size: 0.9rem; font-weight: 300; }
.sw { position: relative; width: 2.7rem; height: 1.6rem; flex-shrink: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.15); transition: background-color 0.4s; cursor: pointer; }
.sw i { position: absolute; top: 0.15rem; left: 0.15rem; width: 1.3rem; height: 1.3rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / 0.2); transition: translate 0.5s var(--ease-out-expo), width 0.25s; }
.sw:active i { width: 1.55rem; }
.sw.on { background: #3d7d4a; }
.sw.on i { translate: 1.1rem 0; }
.sw.on:active i { translate: 0.85rem 0; }
.dish.add { align-items: center; justify-content: center; min-height: 17rem; cursor: pointer; color: rgb(42 26 23 / 0.6); background: transparent; box-shadow: none; border: 1.5px dashed rgb(42 26 23 / 0.15); transition: border-color 0.4s, background-color 0.4s, color 0.4s, translate 0.5s var(--ease-out-expo); }
.dish.add:hover { color: var(--color-wine); border-color: rgb(106 26 28 / 0.4); background: rgb(255 255 255 / 0.45); }
.add-plate { display: grid; place-items: center; width: 7rem; height: 7rem; border-radius: 9999px; background: radial-gradient(circle, #fffdf8 0 55%, #efe5d4 100%); box-shadow: inset 0 -6px 14px rgb(42 26 23 / 0.08); transition: rotate 0.7s var(--ease-out-expo); }
.dish.add:hover .add-plate { rotate: 90deg; }
.skel { height: 17rem; border-radius: 1.6rem; background: linear-gradient(100deg, rgb(255 255 255 / 0.35) 30%, rgb(255 255 255 / 0.75) 50%, rgb(255 255 255 / 0.35) 70%) 0 0 / 300% 100%; animation: shimmer 1.6s infinite linear; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }
.empty { display: flex; flex-direction: column; align-items: center; padding: 4rem 1rem; text-align: center; }

.sheet-root { position: fixed; inset: 0; z-index: 80; }
.sheet-bg { position: absolute; inset: 0; background: rgb(20 8 6 / 0.35); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.sheet { position: absolute; top: 0.75rem; right: 0.75rem; bottom: 0.75rem; width: min(31rem, calc(100vw - 1.5rem)); padding: 1.8rem 2rem 2rem; overflow-y: auto; border-radius: 2rem; background: linear-gradient(180deg, rgb(255 252 246 / 0.96), rgb(239 231 217 / 0.94)); -webkit-backdrop-filter: blur(30px) saturate(170%); backdrop-filter: blur(30px) saturate(170%); box-shadow: inset 0 1px 0 #fff, 0 40px 120px -30px rgb(20 6 6 / 0.7); }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
@media (prefers-reduced-motion: reduce) { .skel { animation: none; } }
</style>
