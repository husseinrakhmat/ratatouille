<script setup lang="ts">
/**
 * Taom tahrirlash varag'i.
 *  - Tepada "mijoz shunday ko'radi": likopcha, nom va narx har bir harf yozilganda yangilanadi.
 *  - Likopcha — rasm uyasi ham: suratni ustiga tashlasangiz (yoki bossangiz) u aylanib
 *    stolga qo'yilgandek joyiga o'tiradi, atrofida oltin halqa yuklanish bilan chiziladi.
 *  - 4 til: yorliqlar orasida chiziq sirpanadi, to'ldirilgan tilda nuqta yonadi;
 *    kirill yorlig'ida lotinchadan bir bosishda o'girish bor.
 *  - Saqlash tugmasi: yozuv → aylanma → belgi. O'chirish: tugmani 1.2 soniya bosib turing.
 */
import type { AdminMenuCategory, MenuItem, MenuTag } from '@ratatouille/shared';
import { toCyrillic, type Locale } from '@ratatouille/shared/i18n';

const props = defineProps<{ item: MenuItem | null; categories: AdminMenuCategory[]; categoryId: string }>();
const emit = defineEmits<{ saved: [item: MenuItem, isNew: boolean]; deleted: [id: string]; close: [] }>();
const { api } = useAdmin();

const LANGS: { k: Locale; label: string }[] = [
  { k: 'uz', label: "O'zbek" },
  { k: 'uz-Cyrl', label: 'Ўзбек' },
  { k: 'ru', label: 'Русский' },
  { k: 'en', label: 'English' },
];
const TAGS: { k: MenuTag; label: string; icon: string }[] = [
  { k: 'popular', label: 'Mashhur', icon: 'i-lucide-heart' },
  { k: 'new', label: 'Yangi', icon: 'i-lucide-sparkles' },
  { k: 'spicy', label: 'Achchiq', icon: 'i-lucide-flame' },
  { k: 'vegetarian', label: 'Vegetarian', icon: 'i-lucide-leaf' },
];

type Txt = Record<Locale, string>;
const blank = (): Txt => ({ uz: '', 'uz-Cyrl': '', ru: '', en: '' });
const fromItem = (i: MenuItem | null) => ({
  name: { ...blank(), ...(i?.name ?? {}) } as Txt,
  desc: { ...blank(), ...(i?.description ?? {}) } as Txt,
  price: i?.price ?? 0,
  weight: i?.weight ?? null as number | null,
  tags: [...(i?.tags ?? [])] as MenuTag[],
  isAvailable: i?.isAvailable ?? true,
  categoryId: i?.categoryId ?? props.categoryId,
  imageUrl: i?.imageUrl ?? null as string | null,
});
const form = reactive(fromItem(props.item));
const initial = JSON.stringify(form);
const dirty = computed(() => JSON.stringify(form) !== initial || !!pendingBlob.value);
const isNew = computed(() => !props.item);
const lang = ref<Locale>('uz');

const preview = ref<string | null>(form.imageUrl ?? (props.item ? menuImage(props.item) : null));
const pendingBlob = ref<Blob | null>(null);
const state = ref<'idle' | 'saving' | 'done'>('idle');
const error = ref('');
const nameErr = ref(false);
const priceText = computed({
  get: () => (form.price ? form.price.toLocaleString('ru-RU').replace(/ /g, ' ') : ''),
  set: (v: string) => (form.price = Math.min(100_000_000, Number(v.replace(/\D/g, '')) || 0)),
});
const filled = (k: Locale) => !!form.name[k].trim();

const root = ref<HTMLElement>();
const plate = ref<HTMLElement>();
const halo = ref<SVGCircleElement>();
const fileInput = ref<HTMLInputElement>();
const drag = ref(false);
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

// ── Til yorliqlari ──
function placeTab(instant = false) {
  const el = q(`.lt[data-k="${lang.value}"]`)[0];
  const bar = q('.lt-bar')[0];
  if (!el || !bar || !motion) return;
  motion.gsap.to(bar, { x: el.offsetLeft, width: el.offsetWidth, duration: instant || motion.reduced ? 0 : 0.6, ease: 'expo.out' });
}
async function pickLang(k: Locale) {
  if (k === lang.value) return;
  const dir = LANGS.findIndex((l) => l.k === k) > LANGS.findIndex((l) => l.k === lang.value) ? 1 : -1;
  if (motion && !motion.reduced) await motion.gsap.to(q('.lf'), { x: -18 * dir, opacity: 0, duration: 0.16, ease: 'power2.in' });
  lang.value = k;
  placeTab();
  await nextTick();
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.lf'), { x: 22 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.55, ease: 'expo.out', stagger: 0.05 });
  q('.lf input')[0]?.focus();
}
function autoCyrillic() {
  form.name['uz-Cyrl'] = toCyrillic(form.name.uz);
  form.desc['uz-Cyrl'] = toCyrillic(form.desc.uz);
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.lf input, .lf textarea'), { backgroundColor: 'rgba(200,155,90,0.28)' }, { backgroundColor: 'rgba(255,255,255,0.7)', duration: 1.2, ease: 'power2.out' });
}

// ── Rasm ──
function pickFile() {
  fileInput.value?.click();
}
async function takeFile(file: File | undefined) {
  if (!file) return;
  error.value = '';
  try {
    const blob = await prepareDishImage(file);
    pendingBlob.value = blob;
    if (preview.value?.startsWith('blob:')) URL.revokeObjectURL(preview.value);
    preview.value = URL.createObjectURL(blob);
    await nextTick();
    const img = plate.value?.querySelector('img');
    if (motion && !motion.reduced && img) {
      motion.gsap.fromTo(img, { scale: 1.35, rotation: -40, opacity: 0, filter: 'blur(8px)' }, { scale: 1, rotation: 0, opacity: 1, filter: 'blur(0px)', duration: 1.3, ease: 'expo.out' });
      motion.gsap.fromTo(plate.value!, { y: -10 }, { y: 0, duration: 1.1, ease: 'elastic.out(1, 0.55)' });
    }
  } catch (e) {
    const m = (e as Error).message;
    error.value = m === 'size' ? "Rasm juda katta (15 MB dan oshmasin)." : m === 'type' ? 'Faqat JPG, PNG yoki WebP rasm.' : "Rasmni o'qib bo'lmadi.";
  }
}
function onDrop(e: DragEvent) {
  drag.value = false;
  takeFile(e.dataTransfer?.files[0]);
}
function clearImage() {
  pendingBlob.value = null;
  form.imageUrl = null;
  preview.value = null;
}

// ── Saqlash ──
const CIRC = 2 * Math.PI * 49;
function haloTo(p: number, d = 0.6) {
  if (halo.value && motion) motion.gsap.to(halo.value, { strokeDashoffset: CIRC * (1 - p), duration: motion.reduced ? 0 : d, ease: 'power2.out' });
}
async function save() {
  if (state.value !== 'idle') return;
  error.value = '';
  if (!form.name.uz.trim()) {
    nameErr.value = true;
    if (lang.value !== 'uz') await pickLang('uz');
    if (motion && !motion.reduced) motion.gsap.fromTo(q('.lf')[0]!, { x: 0 }, { keyframes: { x: [0, -9, 8, -5, 3, 0] }, duration: 0.5 });
    return;
  }
  state.value = 'saving';
  try {
    let imageUrl = form.imageUrl;
    const old = props.item?.imageUrl ?? null;
    if (pendingBlob.value) {
      haloTo(0.15, 0.3);
      const prog = { p: 0.15 };
      const t = motion?.gsap.to(prog, { p: 0.85, duration: 6, ease: 'power1.out', onUpdate: () => haloTo(prog.p, 0.2) });
      imageUrl = await uploadDishImage(pendingBlob.value, props.item?.slug ?? slugifyName(form.name.uz));
      t?.kill();
      haloTo(1, 0.5);
    }
    const body = {
      categoryId: form.categoryId,
      name: form.name,
      description: Object.values(form.desc).some((v) => v.trim()) && form.desc.uz.trim() ? form.desc : null,
      price: form.price,
      weight: form.weight || null,
      tags: form.tags,
      isAvailable: form.isAvailable,
      imageUrl,
    };
    const saved = props.item
      ? await api<MenuItem>(`/admin/menu/items/${props.item.id}`, { method: 'PATCH', body })
      : await api<MenuItem>('/admin/menu/items', { method: 'POST', body });
    if (old && old !== saved.imageUrl) removeDishImage(old);
    pendingBlob.value = null;
    state.value = 'done';
    await new Promise((r) => setTimeout(r, 650));
    emit('saved', saved, isNew.value);
  } catch (e) {
    state.value = 'idle';
    haloTo(0, 0.4);
    const d = (e as { data?: { message?: string | string[] }; message?: string }).data?.message;
    error.value = (Array.isArray(d) ? d[0] : d) ?? "Saqlab bo'lmadi — internetni tekshiring.";
  }
}
const slugifyName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// ── O'chirish: bosib turing ──
const holdFill = ref<HTMLElement>();
let holdTl: { kill: () => void } | undefined;
const holding = ref(false);
function holdStart() {
  if (!props.item || !motion || !holdFill.value) return;
  holding.value = true;
  holdTl = motion.gsap.fromTo(holdFill.value, { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'none', onComplete: doDelete });
}
function holdEnd() {
  if (!holding.value) return;
  holding.value = false;
  holdTl?.kill();
  if (holdFill.value && motion) motion.gsap.to(holdFill.value, { scaleX: 0, duration: 0.35, ease: 'power2.out' });
}
async function doDelete() {
  holding.value = false;
  if (!props.item) return;
  try {
    await api(`/admin/menu/items/${props.item.id}`, { method: 'DELETE' });
    removeDishImage(props.item.imageUrl);
    emit('deleted', props.item.id);
  } catch {
    error.value = "O'chirib bo'lmadi.";
    if (holdFill.value && motion) motion.gsap.to(holdFill.value, { scaleX: 0, duration: 0.3 });
  }
}

// ── Yopish ──
const armedClose = ref(false);
function tryClose() {
  if (dirty.value && state.value === 'idle' && !armedClose.value) {
    armedClose.value = true;
    if (motion && !motion.reduced) motion.gsap.fromTo(q('.save')[0]!, { scale: 1 }, { keyframes: { scale: [1, 1.06, 1] }, duration: 0.5 });
    setTimeout(() => (armedClose.value = false), 2600);
    return;
  }
  emit('close');
}
defineExpose({ tryClose });

function toggleTag(k: MenuTag, e: MouseEvent) {
  form.tags = form.tags.includes(k) ? form.tags.filter((t) => t !== k) : [...form.tags, k];
  const ic = (e.currentTarget as HTMLElement).querySelector('.tg-ic');
  if (motion && !motion.reduced && ic) motion.gsap.fromTo(ic, { scale: 0.4, rotation: -30 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
}
function step(d: number) {
  form.price = Math.max(0, form.price + d);
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.price-in')[0]!, { y: d > 0 ? 8 : -8, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.45, ease: 'expo.out' });
}

onMounted(() => {
  motion = useMotion();
  if (halo.value) {
    halo.value.style.strokeDasharray = `${CIRC}`;
    halo.value.style.strokeDashoffset = `${CIRC}`;
  }
  requestAnimationFrame(() => placeTab(true));
  if (isNew.value) setTimeout(() => q('.lf input')[0]?.focus(), 500);
});
onBeforeUnmount(() => {
  if (preview.value?.startsWith('blob:')) URL.revokeObjectURL(preview.value);
});
const previewName = computed(() => form.name[lang.value]?.trim() || form.name.uz.trim() || 'Yangi taom');
</script>

<template>
  <div ref="root" class="ed">
    <header class="flex items-start justify-between" data-s>
      <div>
        <p class="text-[0.66rem] font-semibold tracking-[0.24em] text-wine uppercase">{{ isNew ? 'Yangi taom' : 'Tahrirlash' }}</p>
        <p class="mt-1 text-xs text-ink/45">Mijoz shunday ko'radi</p>
      </div>
      <button type="button" class="icon-btn" aria-label="Yopish" @click="tryClose"><UIcon name="i-lucide-x" class="size-4" /></button>
    </header>

    <!-- Likopcha = rasm uyasi + jonli ko'rinish -->
    <div class="stage" data-s>
      <button
        ref="plate"
        type="button"
        class="slot"
        :class="{ over: drag, empty: !preview }"
        aria-label="Rasm yuklash"
        @click="pickFile"
        @dragover.prevent="drag = true"
        @dragleave="drag = false"
        @drop.prevent="onDrop"
      >
        <svg class="slot-halo" viewBox="0 0 104 104" aria-hidden="true">
          <circle cx="52" cy="52" r="49" class="slot-track" />
          <circle ref="halo" cx="52" cy="52" r="49" class="slot-ring" />
        </svg>
        <img v-if="preview" :src="preview" alt="" draggable="false" />
        <span v-else class="slot-hint">
          <UIcon name="i-lucide-image-plus" class="size-6" />
          <b>Suratni shu yerga tashlang</b>
          <small>yoki bosing · JPG, PNG, WebP</small>
        </span>
      </button>
      <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="takeFile(($event.target as HTMLInputElement).files?.[0])" />
      <div class="mt-4 text-center">
        <p class="font-serif text-[1.9rem] leading-tight">{{ previewName }}</p>
        <p class="mt-1 font-serif text-xl text-wine italic tabular-nums">{{ form.price ? sum(form.price) : '— so‘m' }}</p>
        <div class="mt-2 flex justify-center gap-1.5">
          <span v-for="t in TAGS.filter((x) => form.tags.includes(x.k))" :key="t.k" class="pv-tag"><UIcon :name="t.icon" class="size-3" />{{ t.label }}</span>
          <span v-if="!form.isAvailable" class="pv-tag stop">Stop-list</span>
        </div>
        <button v-if="preview" type="button" class="mt-2 text-[0.7rem] text-ink/45 underline-offset-2 hover:text-wine hover:underline" @click="clearImage">Rasmni olib tashlash</button>
      </div>
    </div>

    <!-- Nom va tavsif, 4 tilda -->
    <section class="mt-6" data-s>
      <div class="langs">
        <span class="lt-bar" aria-hidden="true" />
        <button v-for="l in LANGS" :key="l.k" type="button" class="lt" :class="{ on: lang === l.k }" :data-k="l.k" @click="pickLang(l.k)">
          {{ l.label }}<i v-if="filled(l.k)" class="lt-dot" />
        </button>
      </div>
      <label class="lf mt-3 block">
        <span class="lbl">Nomi<template v-if="lang === 'uz'"> · majburiy</template></span>
        <input v-model="form.name[lang]" type="text" maxlength="120" class="inp" :class="{ bad: nameErr && lang === 'uz' && !form.name.uz.trim() }" :placeholder="lang === 'uz' ? 'Masalan: Toshkent oshi' : form.name.uz" @input="nameErr = false" />
      </label>
      <label class="lf mt-3 block">
        <span class="lbl">Tavsif</span>
        <textarea v-model="form.desc[lang]" rows="2" maxlength="400" class="inp resize-none" :placeholder="lang === 'uz' ? 'Ikki-uch so‘z: nima bilan, qanday pishiriladi' : form.desc.uz" />
      </label>
      <button v-if="lang === 'uz-Cyrl' && form.name.uz.trim()" type="button" class="mini mt-2" @click="autoCyrillic"><UIcon name="i-lucide-languages" class="size-3.5" />Lotinchadan o'girish</button>
    </section>

    <!-- Narx va og'irlik -->
    <section class="mt-6 grid grid-cols-[1fr_8rem] gap-3" data-s>
      <div>
        <span class="lbl">Narx</span>
        <div class="price">
          <button type="button" class="pstep" aria-label="1000 so'm kamaytirish" @click="step(-1000)"><UIcon name="i-lucide-minus" class="size-4" /></button>
          <input v-model="priceText" inputmode="numeric" class="price-in tabular-nums" placeholder="0" aria-label="Narx, so'm" />
          <span class="text-sm text-ink/45">so'm</span>
          <button type="button" class="pstep" aria-label="1000 so'm oshirish" @click="step(1000)"><UIcon name="i-lucide-plus" class="size-4" /></button>
        </div>
      </div>
      <label class="block">
        <span class="lbl">Og'irlik, g</span>
        <input v-model.number="form.weight" type="number" min="1" max="100000" class="inp tabular-nums" placeholder="350" />
      </label>
    </section>

    <section class="mt-6" data-s>
      <span class="lbl">Belgilar</span>
      <div class="mt-2 flex flex-wrap gap-2">
        <button v-for="t in TAGS" :key="t.k" type="button" class="tg" :class="{ on: form.tags.includes(t.k) }" :aria-pressed="form.tags.includes(t.k)" @click="toggleTag(t.k, $event)">
          <UIcon :name="t.icon" class="tg-ic size-4" />{{ t.label }}
        </button>
      </div>
    </section>

    <section class="mt-6" data-s>
      <span class="lbl">Bo'lim</span>
      <div class="mt-2 flex flex-wrap gap-1.5">
        <button v-for="c in categories" :key="c.id" type="button" class="cat" :class="{ on: form.categoryId === c.id }" @click="form.categoryId = c.id">{{ c.name.uz }}</button>
      </div>
    </section>

    <section class="avail mt-6" data-s>
      <div>
        <p class="font-serif text-lg leading-none">{{ form.isAvailable ? 'Sotuvda' : 'Stop-listda' }}</p>
        <p class="mt-1 text-xs text-ink/50">{{ form.isAvailable ? 'Mijozlar buyurtma bera oladi' : "Saytda ko'rinadi, lekin buyurtma qilib bo'lmaydi" }}</p>
      </div>
      <button type="button" role="switch" class="sw" :class="{ on: form.isAvailable }" :aria-checked="form.isAvailable" aria-label="Sotuvda" @click="form.isAvailable = !form.isAvailable"><i /></button>
    </section>

    <Transition name="err"><p v-if="error" class="mt-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ error }}</p></Transition>

    <footer class="mt-auto grid gap-2 pt-6" data-s>
      <button type="button" class="save" :class="[state, { armed: armedClose }]" :disabled="state !== 'idle' || (!dirty && !isNew)" @click="save">
        <span v-if="state === 'idle'" class="flex items-center gap-2"><UIcon name="i-lucide-check" class="size-4" />{{ armedClose ? 'Saqlanmagan o‘zgarishlar bor — saqlaysizmi?' : isNew ? 'Menyuga qo‘shish' : 'Saqlash' }}</span>
        <span v-else-if="state === 'saving'" class="spin" aria-label="Saqlanmoqda" />
        <svg v-else viewBox="0 0 24 24" class="tick" aria-label="Saqlandi"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </button>
      <button v-if="!isNew" type="button" class="hold" :class="{ holding }" @pointerdown="holdStart" @pointerup="holdEnd" @pointerleave="holdEnd" @keydown.enter.prevent="holdStart" @keyup.enter="holdEnd">
        <span ref="holdFill" class="hold-fill" aria-hidden="true" />
        <span class="relative flex items-center gap-2"><UIcon name="i-lucide-trash-2" class="size-4" />{{ holding ? 'Qo‘yib yuborsangiz bekor bo‘ladi…' : 'O‘chirish uchun bosib turing' }}</span>
      </button>
      <p v-if="armedClose" class="text-center text-[0.7rem] text-ink/45">Saqlamasdan chiqish uchun ✕ ni yana bosing</p>
    </footer>
  </div>
</template>

<style scoped>
.ed { display: flex; flex-direction: column; min-height: 100%; }
.icon-btn { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 9999px; color: rgb(42 26 23 / 0.6); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); transition: transform 0.4s var(--ease-out-expo); }
.icon-btn:hover { transform: rotate(90deg); }
.lbl { display: block; font-size: 0.62rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }

.stage { margin-top: 1.2rem; display: flex; flex-direction: column; align-items: center; }
.slot {
  position: relative;
  display: grid;
  place-items: center;
  width: 15rem;
  height: 15rem;
  border-radius: 9999px;
  background: radial-gradient(circle at 50% 42%, #fffdf8 0 58%, #f1e8d9 70%, #e7dbc6 100%);
  box-shadow: inset 0 -10px 24px rgb(42 26 23 / 0.08), 0 30px 50px -28px rgb(42 26 23 / 0.6);
  transition: transform 0.6s var(--ease-out-expo), box-shadow 0.6s;
}
.slot:hover, .slot.over { transform: translateY(-4px) scale(1.02); box-shadow: inset 0 -10px 24px rgb(42 26 23 / 0.08), 0 44px 60px -30px rgb(42 26 23 / 0.7); }
.slot img { position: relative; width: 86%; height: 86%; object-fit: contain; border-radius: 9999px; filter: drop-shadow(0 14px 16px rgb(42 26 23 / 0.28)); user-select: none; }
.slot-halo { position: absolute; inset: -0.6rem; width: calc(100% + 1.2rem); height: calc(100% + 1.2rem); transform: rotate(-90deg); pointer-events: none; }
.slot-track { fill: none; stroke: rgb(200 155 90 / 0.25); stroke-width: 0.7; stroke-dasharray: 2 3; }
.slot.over .slot-track { stroke: var(--color-gold); animation: spin 8s linear infinite; transform-origin: 50% 50%; }
.slot-ring { fill: none; stroke: var(--color-gold); stroke-width: 1.4; stroke-linecap: round; }
.slot-hint { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; padding: 0 2.5rem; color: rgb(42 26 23 / 0.55); text-align: center; }
.slot-hint b { font-family: var(--font-serif); font-size: 1.15rem; font-weight: 400; line-height: 1.1; color: var(--color-ink); }
.slot-hint small { font-size: 0.66rem; }
@keyframes spin { to { rotate: 360deg; } }
.pv-tag { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.15rem 0.55rem; border-radius: 9999px; font-size: 0.66rem; color: #6b4a16; background: rgb(200 155 90 / 0.18); }
.pv-tag.stop { color: var(--color-cream); background: #a23a22; }

.langs { position: relative; display: flex; gap: 0.2rem; padding: 0.25rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.lt-bar { position: absolute; top: 0.25rem; bottom: 0.25rem; left: 0; border-radius: 9999px; background: #fff; box-shadow: 0 6px 14px -8px rgb(42 26 23 / 0.6); }
.lt { position: relative; flex: 1; height: 2.1rem; border-radius: 9999px; font-size: 0.78rem; color: rgb(42 26 23 / 0.55); transition: color 0.35s; }
.lt.on { color: var(--color-ink); }
.lt-dot { position: absolute; top: 0.45rem; right: 0.6rem; width: 0.3rem; height: 0.3rem; border-radius: 9999px; background: var(--color-gold); }
.inp { width: 100%; margin-top: 0.35rem; padding: 0.7rem 0.9rem; border-radius: 0.9rem; font-size: 0.95rem; background: rgb(255 255 255 / 0.7); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); outline: none; transition: box-shadow 0.3s, background-color 0.3s; }
.inp:focus { background: #fff; box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.inp.bad { box-shadow: inset 0 0 0 1.5px #a23a22; }
.mini { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.7rem; border-radius: 9999px; font-size: 0.72rem; color: #6b4a16; background: rgb(200 155 90 / 0.18); transition: background-color 0.3s; }
.mini:hover { background: rgb(200 155 90 / 0.32); }

.price { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.35rem; padding: 0.3rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.7); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); }
.price:focus-within { background: #fff; box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.price-in { min-width: 0; flex: 1; padding: 0.2rem 0.3rem; font-family: var(--font-sans); font-size: 1.35rem; font-weight: 300; letter-spacing: -0.02em; background: transparent; outline: none; text-align: right; }
.pstep { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; flex-shrink: 0; border-radius: 0.65rem; color: rgb(42 26 23 / 0.6); background: rgb(42 26 23 / 0.05); transition: background-color 0.3s, scale 0.3s; }
.pstep:hover { background: rgb(42 26 23 / 0.1); }
.pstep:active { scale: 0.9; }

.tg { display: inline-flex; align-items: center; gap: 0.45rem; height: 2.3rem; padding: 0 0.9rem; border-radius: 9999px; font-size: 0.82rem; color: rgb(42 26 23 / 0.65); background: rgb(255 255 255 / 0.65); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); transition: color 0.35s, background-color 0.35s, box-shadow 0.35s; }
.tg.on { color: var(--color-cream); background: var(--color-ink); box-shadow: none; }
.tg.on .tg-ic { color: var(--color-gold); }
.cat { height: 2rem; padding: 0 0.8rem; border-radius: 0.7rem; font-size: 0.8rem; background: rgb(42 26 23 / 0.05); transition: background-color 0.35s, color 0.35s; }
.cat.on { color: var(--color-cream); background: var(--color-wine); }

.avail { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.9rem 1rem; border-radius: 1.1rem; background: rgb(255 255 255 / 0.55); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.sw { position: relative; width: 3.3rem; height: 2rem; flex-shrink: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.15); transition: background-color 0.4s; }
.sw i { position: absolute; top: 0.2rem; left: 0.2rem; width: 1.6rem; height: 1.6rem; border-radius: 9999px; background: #fff; box-shadow: 0 3px 8px rgb(0 0 0 / 0.2); transition: translate 0.5s var(--ease-out-expo), width 0.25s; }
.sw:active i { width: 1.9rem; }
.sw.on { background: #3d7d4a; }
.sw.on i { translate: 1.3rem 0; }
.sw.on:active i { translate: 1rem 0; }

.save { display: grid; place-items: center; height: 3.3rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.06em; color: var(--color-cream); background: var(--color-ink); transition: background-color 0.4s, scale 0.4s var(--ease-out-expo), opacity 0.3s; }
.save:hover:not(:disabled) { background: var(--color-wine); }
.save:active:not(:disabled) { scale: 0.97; }
.save:disabled:not(.saving):not(.done) { opacity: 0.4; }
.save.done { background: #3d7d4a; }
.save.armed { background: var(--color-wine); }
.spin { width: 1.2rem; height: 1.2rem; border-radius: 9999px; border: 2px solid rgb(239 231 217 / 0.3); border-top-color: var(--color-cream); animation: spin 0.8s linear infinite; }
.tick { width: 1.5rem; height: 1.5rem; fill: none; stroke: var(--color-cream); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 24; stroke-dashoffset: 24; animation: draw 0.5s 0.05s var(--ease-out-expo) forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.hold { position: relative; overflow: hidden; display: grid; place-items: center; height: 2.9rem; border-radius: 9999px; font-size: 0.78rem; color: #a23a22; background: rgb(162 58 34 / 0.08); user-select: none; touch-action: none; }
.hold-fill { position: absolute; inset: 0; background: #a23a22; transform: scaleX(0); transform-origin: 0 50%; }
.hold.holding { color: var(--color-cream); }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
@media (prefers-reduced-motion: reduce) { .slot.over .slot-track, .spin { animation: none; } }
</style>
