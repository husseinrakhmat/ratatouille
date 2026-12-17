<script setup lang="ts">
/**
 * Sayt kontenti — bosh sahifaning uchta jonli bo'limi.
 *  - Vitrina ("Bugun stolimizda"): taomlarni tanlash va tartiblash (o'rinlar silliq almashadi),
 *    har biri uchun rang, oshpaz, vaqt, achchiqlik, ozuqaviy qiymat va 4 tilda tarkib.
 *    O'ngda likopcha va halqa tanlangan rangda jonli ko'rinadi.
 *  - Ta'm g'ildiragi: beshta ta'mga taom, nur rangi va qizg'inlik.
 *  - Akkordeon: beshta ustun — ko'rinish mijoz saytidagidek kengayadi.
 * O'zgarish bo'lsa pastdan saqlash paneli ko'tariladi (⌘S).
 */
import { blankDetail, siteContent, type AdminMenuCategory, type ShowcaseDetail, type SiteContent } from '@ratatouille/shared';
import { messages } from '@ratatouille/shared/i18n/messages';
import { toCyrillic, type Locale } from '@ratatouille/shared/i18n';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Sayt kontenti — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();
const live = useContent();
const localePath = useLocalePath();

type Tab = 'showcase' | 'taste' | 'accordion';
const TABS: { k: Tab; label: string; icon: string }[] = [
  { k: 'showcase', label: 'Bugun stolimizda', icon: 'i-lucide-utensils' },
  { k: 'taste', label: "Ta'm g'ildiragi", icon: 'i-lucide-disc-3' },
  { k: 'accordion', label: 'Menyu akkordeoni', icon: 'i-lucide-columns-4' },
];
const LANGS: { k: Locale; label: string }[] = [
  { k: 'uz', label: 'UZ' },
  { k: 'uz-Cyrl', label: 'ЎЗ' },
  { k: 'ru', label: 'RU' },
  { k: 'en', label: 'EN' },
];
const PALETTE: [string, string][] = [
  ['#e08a3c', '#f1c9a3'],
  ['#c8443a', '#efb7a8'],
  ['#8a9a6b', '#d6dcc0'],
  ['#b5762e', '#ead2a8'],
  ['#7f9c4a', '#d9e3b8'],
  ['#a0613a', '#e8d3bd'],
  ['#6a1a1c', '#e6c3c0'],
  ['#3f6e8c', '#c6d8e4'],
];
const tasteLabel = (k: string) => (messages.uz.taste as Record<string, string>)[k] ?? k;

// ── Menyu (nom va rasm uchun) ──
interface Dish { slug: string; name: string; category: string; image: string; full: string; photo: boolean; available: boolean }
const menu = ref<Dish[]>([]);
const dishOf = (slug: string): Dish => menu.value.find((d) => d.slug === slug) ?? { slug, name: slug, category: '', image: dishImage(slug, true), full: dishImage(slug), photo: false, available: false };

// ── Forma ──
const form = ref<SiteContent | null>(null);
const base = ref('');
const loaded = ref(false);
const state = ref<'idle' | 'saving' | 'done'>('idle');
const error = ref('');
const tab = ref<Tab>('showcase');
const sel = ref(''); // vitrinada tahrirlanayotgan taom
const ingLang = ref<Locale>('uz');
const tasteSel = ref(3);
const acSel = ref(1);
const picking = ref(false);

function hydrate(c: SiteContent) {
  const copy = JSON.parse(JSON.stringify(c)) as SiteContent;
  for (const s of copy.highlights.slugs) copy.highlights.details[s] ??= blankDetail();
  form.value = copy;
  base.value = JSON.stringify(normalized());
  if (!copy.highlights.slugs.includes(sel.value)) sel.value = copy.highlights.slugs[0] ?? '';
}
/** Saqlanadigan ko'rinish: bo'sh tarjimalar va bo'sh nomli tarkiblar olib tashlanadi. */
function normalized(): SiteContent | null {
  if (!form.value) return null;
  const f = JSON.parse(JSON.stringify(form.value)) as SiteContent;
  const details: SiteContent['highlights']['details'] = {};
  for (const s of f.highlights.slugs) {
    const d = f.highlights.details[s] ?? blankDetail();
    d.chef = d.chef.trim();
    d.ingredients = d.ingredients
      .filter((i) => i.name.uz.trim())
      .map((i) => ({ allergen: i.allergen, name: Object.fromEntries(Object.entries(i.name).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v!.trim()])) as typeof i.name }));
    details[s] = d;
  }
  f.highlights.details = details;
  f.taste = f.taste.map((t) => ({ ...t, heat: Math.round(t.heat * 10) / 10 }));
  return f;
}
const changes = computed(() => {
  const b = normalized();
  if (!b) return 0;
  const a = JSON.parse(base.value) as SiteContent;
  let n = 0;
  if (JSON.stringify(a.highlights.slugs) !== JSON.stringify(b.highlights.slugs)) n++;
  for (const s of b.highlights.slugs) if (JSON.stringify(a.highlights.details[s]) !== JSON.stringify(b.highlights.details[s])) n++;
  b.taste.forEach((t, i) => (JSON.stringify(t) !== JSON.stringify(a.taste[i]) ? n++ : 0));
  if (JSON.stringify(a.accordion) !== JSON.stringify(b.accordion)) n++;
  return n;
});
const validation = computed(() => {
  const n = normalized();
  if (!n) return '';
  const r = siteContent.safeParse(n);
  if (r.success) return '';
  const i = r.error.issues[0];
  return i?.path.includes('chef') ? 'Oshpaz ismi juda uzun' : (i?.message ?? "Ma'lumotda xato bor");
});

async function load() {
  try {
    const [c, cats] = await Promise.all([
      $fetch<SiteContent>('/content', { baseURL: useRuntimeConfig().public.apiUrl, query: { t: Date.now() } }),
      api<AdminMenuCategory[]>('/admin/menu'),
    ]);
    menu.value = cats.flatMap((cat) =>
      cat.items.map((i) => ({
        slug: i.slug,
        name: i.name.uz,
        category: cat.name.uz,
        image: dishImage(i.slug, true, i.imageUrl),
        full: dishImage(i.slug, false, i.imageUrl),
        photo: !isCutout(i.slug),
        available: i.isAvailable,
      })),
    );
    hydrate(c);
  } catch {
    hydrate(live.value);
    error.value = "Kontentni serverdan o'qib bo'lmadi — joriy ko'rinish ko'rsatilmoqda.";
  }
  loaded.value = true;
  await nextTick();
  entrance();
}

// ── Vitrina ──
const detail = computed<ShowcaseDetail | null>(() => (form.value && sel.value ? (form.value.highlights.details[sel.value] ??= blankDetail()) : null));
const available = computed(() => menu.value.filter((d) => !form.value?.highlights.slugs.includes(d.slug)));
const selIndex = computed(() => form.value?.highlights.slugs.indexOf(sel.value) ?? -1);

async function flipList(mutate: () => void, sel_ = '.sl-item') {
  const els = q(sel_);
  const state0 = motion && !motion.reduced ? motion.Flip.getState(els) : null;
  mutate();
  await nextTick();
  if (state0 && motion) motion.Flip.from(state0, { duration: 0.7, ease: 'expo.out', absolute: false, onEnter: (e) => motion!.gsap.fromTo(e, { opacity: 0, scale: 0.85, y: 16 }, { opacity: 1, scale: 1, y: 0, duration: 0.6, ease: 'expo.out' }) });
}
function move(i: number, d: number) {
  const list = form.value!.highlights.slugs;
  const j = i + d;
  if (j < 0 || j >= list.length) return;
  flipList(() => {
    [list[i], list[j]] = [list[j]!, list[i]!];
  });
}
async function removeDish(slug: string) {
  const list = form.value!.highlights.slugs;
  if (list.length <= 1) return void shake('.sl');
  const el = q(`.sl-item[data-s="${slug}"]`)[0];
  if (el && motion && !motion.reduced) await motion.gsap.to(el, { x: -30, opacity: 0, scale: 0.9, duration: 0.3, ease: 'power2.in' });
  flipList(() => {
    form.value!.highlights.slugs = list.filter((s) => s !== slug);
    if (sel.value === slug) sel.value = form.value!.highlights.slugs[0] ?? '';
  });
}
function addDish(slug: string, e: MouseEvent) {
  const f = form.value!;
  if (f.highlights.slugs.length >= 12) return void shake('.sl');
  f.highlights.details[slug] ??= blankDetail();
  const from = (e.currentTarget as HTMLElement).querySelector('img')?.getBoundingClientRect();
  flipList(() => {
    f.highlights.slugs.push(slug);
    sel.value = slug;
  }).then(() => {
    const to = q(`.sl-item[data-s="${slug}"] img`)[0];
    if (from && to && motion && !motion.reduced) {
      const r = to.getBoundingClientRect();
      motion.gsap.fromTo(to, { x: from.left - r.left, y: from.top - r.top, scale: from.width / r.width, rotate: -90 }, { x: 0, y: 0, scale: 1, rotate: 0, duration: 0.9, ease: 'expo.out' });
    }
  });
  if (f.highlights.slugs.length >= 12) picking.value = false;
}
function pick(slug: string) {
  if (slug === sel.value) return;
  sel.value = slug;
  nextTick(() => {
    if (!motion || motion.reduced) return;
    motion.gsap.fromTo(q('.ed-in'), { y: 12, opacity: 0, filter: 'blur(4px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.03, duration: 0.6, ease: 'expo.out', clearProps: 'filter' });
    motion.gsap.fromTo(q('.pv-plate'), { rotate: -120, scale: 0.8, opacity: 0 }, { rotate: 0, scale: 1, opacity: 1, duration: 1, ease: 'expo.out' });
  });
}
function setPalette(p: [string, string], e: MouseEvent) {
  detail.value!.accent = p[0];
  detail.value!.ring = p[1];
  pop(e.currentTarget as HTMLElement);
}
function setSpice(n: number, e: MouseEvent) {
  detail.value!.spice = detail.value!.spice === n ? 0 : n;
  pop(e.currentTarget as HTMLElement);
}
function addIngredient() {
  detail.value!.ingredients.push({ name: { uz: '' }, allergen: false });
  ingLang.value = 'uz';
  nextTick(() => {
    const rows = q('.ing');
    const last = rows.at(-1);
    last?.querySelector('input')?.focus();
    if (last && motion && !motion.reduced) motion.gsap.fromTo(last, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.5, ease: 'expo.out' });
  });
}
async function removeIngredient(i: number) {
  const el = q('.ing')[i];
  if (el && motion && !motion.reduced) await motion.gsap.to(el, { height: 0, opacity: 0, x: 20, duration: 0.3, ease: 'power2.in' });
  detail.value!.ingredients.splice(i, 1);
  if (el) motion?.gsap.set(el, { clearProps: 'all' });
}
function autoCyr() {
  for (const ing of detail.value!.ingredients) if (ing.name.uz && !ing.name['uz-Cyrl']) ing.name['uz-Cyrl'] = toCyrillic(ing.name.uz);
}
const macros = computed(() => {
  const d = detail.value;
  if (!d) return [];
  const max = Math.max(d.protein, d.fat, d.carbs, 1);
  return [
    { k: 'protein' as const, label: 'Oqsil', v: d.protein, r: d.protein / max },
    { k: 'fat' as const, label: "Yog'", v: d.fat, r: d.fat / max },
    { k: 'carbs' as const, label: 'Uglevod', v: d.carbs, r: d.carbs / max },
  ];
});

// ── Ta'm g'ildiragi ──
const tasteRow = computed(() => form.value?.taste[tasteSel.value]);
function focusTaste(i: number) {
  if (i === tasteSel.value) return;
  const dir = i > tasteSel.value ? 1 : -1;
  tasteSel.value = i;
  if (!motion || motion.reduced) return;
  motion.gsap.fromTo(q('.tw-plate'), { rotate: 90 * dir, scale: 0.85, opacity: 0 }, { rotate: 0, scale: 1, opacity: 1, duration: 0.9, ease: 'expo.out' });
}
const heatLabel = (h: number) => (h < 0.8 ? 'Mayin' : h < 1.6 ? "O'rtacha" : h < 2.4 ? 'Qizg\'in' : 'Olovli');

// ── Akkordeon ──
function setAccordion(i: number, slug: string) {
  const list = form.value!.accordion.slugs;
  const j = list.indexOf(slug);
  if (j >= 0 && j !== i) list[j] = list[i]!; // takror bo'lmasin: joy almashadi
  list[i] = slug;
  acSel.value = i;
  nextTick(() => {
    const img = q(`.ac-mini[data-i="${i}"] img`)[0];
    if (img && motion && !motion.reduced) motion.gsap.fromTo(img, { scale: 1.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 1, ease: 'expo.out' });
  });
}

// ── Tab almashishi ──
const tabsEl = ref<HTMLElement>();
function moveTabPill(instant = false) {
  const b = tabsEl.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`);
  const pill = q('.tab-pill')[0];
  if (!b || !pill || !motion) return;
  const to = { x: b.offsetLeft, width: b.offsetWidth };
  if (instant || motion.reduced) motion.gsap.set(pill, to);
  else motion.gsap.to(pill, { ...to, duration: 0.7, ease: 'expo.out' });
}
async function setTab(k: Tab) {
  if (k === tab.value) return;
  const dir = TABS.findIndex((t) => t.k === k) > TABS.findIndex((t) => t.k === tab.value) ? 1 : -1;
  if (motion && !motion.reduced) await motion.gsap.to(q('.pane'), { x: -30 * dir, opacity: 0, filter: 'blur(6px)', duration: 0.22, ease: 'power2.in' });
  tab.value = k;
  moveTabPill();
  await nextTick();
  if (motion && !motion.reduced) {
    motion.gsap.fromTo(q('.pane'), { x: 40 * dir, opacity: 0, filter: 'blur(6px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', duration: 0.8, ease: 'expo.out', clearProps: 'filter,transform' });
    motion.gsap.fromTo(q('.pane .stg'), { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.04, duration: 0.8, ease: 'expo.out', delay: 0.05 });
  }
}

// ── Saqlash ──
async function save() {
  if (state.value !== 'idle') return;
  if (validation.value) return void shake('.dock');
  state.value = 'saving';
  error.value = '';
  try {
    const saved = await api<SiteContent>('/admin/content', { method: 'PUT', body: normalized()! });
    state.value = 'done';
    hydrate(saved);
    refreshNuxtData('content');
    setTimeout(() => (state.value = 'idle'), 1400);
  } catch (e) {
    state.value = 'idle';
    const d = (e as { data?: { message?: string | string[] } }).data?.message;
    error.value = (e as { statusCode?: number }).statusCode === 403 ? "Sayt kontentini faqat restoran egasi o'zgartira oladi." : ((Array.isArray(d) ? d[0] : d) ?? "Saqlab bo'lmadi — internetni tekshiring.");
    shake('.dock');
  }
}
function revert() {
  hydrate(JSON.parse(base.value));
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.pane'), { opacity: 0.4 }, { opacity: 1, duration: 0.6 });
}

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);
function shake(sel_: string) {
  const el = q(sel_)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 3, 0] }, duration: 0.5 });
}
function pop(el: HTMLElement) {
  if (motion && !motion.reduced) motion.gsap.fromTo(el, { scale: 0.75 }, { scale: 1, duration: 0.6, ease: 'back.out(3)' });
}
function entrance() {
  moveTabPill(true);
  if (!motion || motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.tabs'), { y: -16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9 }, 0)
    .fromTo(q('.card'), { y: 44, opacity: 0, rotationX: -8, transformPerspective: 1000 }, { y: 0, opacity: 1, rotationX: 0, stagger: 0.08, duration: 1.1, clearProps: 'transform' }, 0.05)
    .fromTo(q('.sl-item'), { x: -24, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.8 }, 0.2)
    .fromTo(q('.pv-plate'), { rotate: -160, scale: 0.6, opacity: 0 }, { rotate: 0, scale: 1, opacity: 1, duration: 1.5 }, 0.3)
    .fromTo(q('.pv-halo'), { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.6 }, 0.25);
}
watch(changes, (n, o) => {
  const dock = q('.dock')[0];
  if (!dock || !motion || motion.reduced) return;
  if (n && !o) motion.gsap.fromTo(dock, { yPercent: 160 }, { yPercent: 0, duration: 0.8, ease: 'expo.out' });
  if (n && o && n !== o) motion.gsap.fromTo(q('.dock-n'), { yPercent: n > o ? 60 : -60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.4, ease: 'expo.out' });
});
watch(picking, async (on) => {
  await nextTick();
  if (on && motion && !motion.reduced) motion.gsap.fromTo(q('.pk-item'), { y: 14, opacity: 0, scale: 0.92 }, { y: 0, opacity: 1, scale: 1, stagger: 0.025, duration: 0.6, ease: 'expo.out' });
});

const onKey = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    if (changes.value) save();
  }
};
onMounted(() => {
  motion = useMotion();
  load();
  addEventListener('keydown', onKey);
});
onBeforeUnmount(() => removeEventListener('keydown', onKey));
onBeforeRouteLeave(() => (changes.value ? confirm("Saqlanmagan o'zgarishlar bor. Baribir chiqasizmi?") : true));
</script>

<template>
  <AdminShell title="Sayt kontenti" eyebrow="Bosh sahifa">
    <div ref="root" class="pb-28">
      <Transition name="err"><p v-if="error" class="mb-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ error }}</p></Transition>
      <div v-if="!loaded" class="grid gap-5"><div v-for="n in 2" :key="n" class="skel" /></div>

      <template v-else-if="form">
        <div ref="tabsEl" class="tabs" role="tablist">
          <span class="tab-pill" aria-hidden="true" />
          <button v-for="t in TABS" :key="t.k" type="button" role="tab" :data-tab="t.k" :aria-selected="tab === t.k" class="tab" :class="{ on: tab === t.k }" @click="setTab(t.k)">
            <UIcon :name="t.icon" class="size-4" />{{ t.label }}
          </button>
        </div>

        <!-- ═══ Vitrina ═══ -->
        <div v-if="tab === 'showcase'" class="pane grid grid-cols-[17rem_minmax(0,1fr)_19rem] items-start gap-5">
          <section class="card sl stg">
            <header class="card-h"><div><p class="eyebrow-s">Tartib</p><h2 class="card-t">Taomlar</h2></div><span class="text-xs text-ink/40 tabular-nums">{{ form.highlights.slugs.length }}/12</span></header>
            <ol class="grid gap-1.5">
              <li v-for="(s, i) in form.highlights.slugs" :key="s" class="sl-item" :class="{ on: s === sel }" :data-s="s">
                <button type="button" class="sl-main" :aria-current="s === sel" @click="pick(s)">
                  <b class="sl-n tabular-nums">{{ i + 1 }}</b>
                  <img :src="dishOf(s).image" alt="" :class="{ photo: dishOf(s).photo }" />
                  <span class="min-w-0 text-left">
                    <span class="block truncate text-[0.88rem] font-medium">{{ dishOf(s).name }}</span>
                    <small class="block truncate text-[0.66rem] text-ink/45">{{ dishOf(s).available ? dishOf(s).category : 'Menyuda yashirin' }}</small>
                  </span>
                </button>
                <span class="sl-act">
                  <button type="button" :disabled="i === 0" :aria-label="`${dishOf(s).name} — yuqoriga`" @click="move(i, -1)"><UIcon name="i-lucide-chevron-up" class="size-3.5" /></button>
                  <button type="button" :disabled="i === form.highlights.slugs.length - 1" :aria-label="`${dishOf(s).name} — pastga`" @click="move(i, 1)"><UIcon name="i-lucide-chevron-down" class="size-3.5" /></button>
                  <button type="button" class="del" :aria-label="`${dishOf(s).name} — vitrinadan olib tashlash`" @click="removeDish(s)"><UIcon name="i-lucide-x" class="size-3.5" /></button>
                </span>
              </li>
            </ol>
            <button type="button" class="add-btn mt-3" :class="{ on: picking }" :disabled="!available.length || form.highlights.slugs.length >= 12" @click="picking = !picking">
              <UIcon name="i-lucide-plus" class="add-ic size-4" />{{ picking ? 'Yopish' : "Taom qo'shish" }}
            </button>
            <Transition name="pk">
              <div v-if="picking" class="pk">
                <button v-for="d in available" :key="d.slug" type="button" class="pk-item" :title="d.name" @click="addDish(d.slug, $event)">
                  <img :src="d.image" alt="" :class="{ photo: d.photo }" /><span class="truncate">{{ d.name }}</span>
                </button>
              </div>
            </Transition>
          </section>

          <section v-if="detail" :key="sel" class="card stg">
            <header class="card-h ed-in">
              <div><p class="eyebrow-s">#{{ selIndex + 1 }} oshpaz tavsiyasi</p><h2 class="card-t">{{ dishOf(sel).name }}</h2></div>
              <NuxtLink :to="localePath('/admin/menu')" class="mini"><UIcon name="i-lucide-pencil" class="size-3" />Nom, narx, rasm — menyuda</NuxtLink>
            </header>

            <div class="ed-in">
              <span class="lbl">Rang</span>
              <div class="mt-1.5 flex flex-wrap items-center gap-2">
                <button v-for="p in PALETTE" :key="p[0]" type="button" class="sw-c" :class="{ on: detail.accent === p[0] }" :style="{ '--a': p[0], '--r': p[1] }" :aria-label="`Rang ${p[0]}`" @click="setPalette(p, $event)" />
                <label class="sw-own" title="O'z rangingiz"><input v-model="detail.accent" type="color" aria-label="Asosiy rang" /><input v-model="detail.ring" type="color" aria-label="Halqa rangi" /></label>
              </div>
            </div>

            <div class="ed-in mt-4 grid grid-cols-[1.4fr_1fr_1fr] gap-3">
              <label><span class="lbl">Oshpaz</span><input v-model="detail.chef" class="inp mt-1.5" maxlength="80" placeholder="Masalan: Akmal Yusupov" /></label>
              <label><span class="lbl">Tayyorlanadi</span><span class="num"><input v-model.number="detail.minutes" type="number" min="0" max="600" /><i>daq</i></span></label>
              <label><span class="lbl">Porsiya</span><span class="num"><input v-model.number="detail.grams" type="number" min="0" max="5000" step="10" /><i>g</i></span></label>
            </div>

            <div class="ed-in mt-4 flex items-center justify-between gap-4">
              <div>
                <span class="lbl">Achchiqligi</span>
                <span class="mt-1.5 flex gap-1">
                  <button v-for="n in 3" :key="n" type="button" class="chili" :class="{ on: n <= detail.spice }" :aria-label="`Achchiqlik ${n}`" :aria-pressed="n <= detail.spice" @click="setSpice(n, $event)"><UIcon name="i-lucide-flame" class="size-4" /></button>
                </span>
              </div>
              <div class="grid flex-1 grid-cols-4 gap-2">
                <label><span class="lbl">Kkal</span><span class="num"><input v-model.number="detail.kcal" type="number" min="0" max="5000" /></span></label>
                <label v-for="m in macros" :key="m.k"><span class="lbl">{{ m.label }}</span><span class="num"><input v-model.number="detail[m.k]" type="number" min="0" max="500" /><i>g</i></span></label>
              </div>
            </div>

            <div class="ed-in mt-5">
              <div class="flex items-center justify-between">
                <span class="lbl">Tarkibi</span>
                <span class="flex items-center gap-2">
                  <button v-if="ingLang === 'uz-Cyrl'" type="button" class="mini" @click="autoCyr"><UIcon name="i-lucide-languages" class="size-3" />Lotinchadan o'girish</button>
                  <span class="mini-tabs"><button v-for="l in LANGS" :key="l.k" type="button" :class="{ on: ingLang === l.k }" @click="ingLang = l.k">{{ l.label }}</button></span>
                </span>
              </div>
              <ul class="mt-2 grid gap-1.5">
                <li v-for="(ing, i) in detail.ingredients" :key="i" class="ing">
                  <span class="ing-dot" :style="{ background: ing.allergen ? '#c8443a' : detail.accent }" />
                  <input v-model="ing.name[ingLang]" class="ing-in" maxlength="80" :placeholder="ingLang === 'uz' ? 'Masalan: Devzira guruch' : ing.name.uz || 'Tarjima'" />
                  <button type="button" class="alg" :class="{ on: ing.allergen }" :aria-pressed="ing.allergen" title="Allergen" @click="ing.allergen = !ing.allergen">Allergen</button>
                  <button type="button" class="ghost-i" :aria-label="`${ing.name.uz || 'Tarkib'} — o'chirish`" @click="removeIngredient(i)"><UIcon name="i-lucide-trash-2" class="size-3.5" /></button>
                </li>
              </ul>
              <button type="button" class="mini mt-2" :disabled="detail.ingredients.length >= 20" @click="addIngredient"><UIcon name="i-lucide-plus" class="size-3" />Tarkib qo'shish</button>
            </div>
          </section>

          <aside class="pv stg">
            <p class="eyebrow-s px-1">Mijoz shunday ko'radi</p>
            <div v-if="detail" class="pv-card mt-2">
              <div class="pv-stage">
                <svg class="pv-halo" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" fill="none" :stroke="detail.ring" stroke-width="22" /></svg>
                <img class="pv-plate" :src="dishOf(sel).full" :class="{ photo: dishOf(sel).photo }" alt="" />
              </div>
              <div class="flex items-center gap-3">
                <span class="pv-badge" :style="{ background: detail.accent }"><small>#</small>{{ selIndex + 1 }}</span>
                <span class="min-w-0">
                  <b class="block truncate font-serif text-[1.25rem] font-normal">{{ dishOf(sel).name }}</b>
                  <small class="text-[0.68rem] text-ink/50">Bosh oshpaz · {{ detail.chef || '—' }}</small>
                </span>
              </div>
              <div class="mt-3 flex gap-3 text-[0.72rem] text-ink/60">
                <span><UIcon name="i-lucide-timer" class="mr-1 size-3.5 align-[-3px]" />{{ detail.minutes }} daq</span>
                <span><UIcon name="i-lucide-scale" class="mr-1 size-3.5 align-[-3px]" />{{ detail.grams }} g</span>
                <span class="flex gap-0.5"><UIcon v-for="n in 3" :key="n" name="i-lucide-flame" class="size-3.5" :class="n <= detail.spice ? 'text-[#c8443a]' : 'opacity-20'" /></span>
              </div>
              <div class="mt-3 grid gap-1.5">
                <div v-for="m in macros" :key="m.k" class="grid grid-cols-[4rem_1fr_2.4rem] items-center gap-2 text-[0.68rem]">
                  <span class="text-ink/55">{{ m.label }}</span>
                  <span class="h-1.5 overflow-hidden rounded-full bg-ink/8"><span class="block h-full origin-left rounded-full transition-transform duration-700" :style="{ background: detail.accent, transform: `scaleX(${m.r})` }" /></span>
                  <b class="text-right font-semibold tabular-nums">{{ m.v }} g</b>
                </div>
              </div>
              <TransitionGroup tag="ul" name="chip" class="mt-3 flex flex-wrap gap-1">
                <li v-for="(ing, i) in detail.ingredients.filter((x) => x.name.uz.trim())" :key="ing.name.uz + i" class="pv-chip"><i :style="{ background: ing.allergen ? '#c8443a' : detail.accent }" />{{ ing.name.uz }}</li>
              </TransitionGroup>
            </div>
          </aside>
        </div>

        <!-- ═══ Ta'm g'ildiragi ═══ -->
        <div v-else-if="tab === 'taste'" class="pane grid grid-cols-[minmax(0,1fr)_22rem] items-start gap-5">
          <section class="card stg">
            <header class="card-h"><div><p class="eyebrow-s">Beshta kayfiyat</p><h2 class="card-t">Har bir ta'mga — bitta taom</h2></div><p class="text-xs text-ink/45">Qatorni bosing — o'ngda g'ildirak buriladi</p></header>
            <div v-for="(row, i) in form.taste" :key="row.key" class="tr" :class="{ on: tasteSel === i }" :style="{ '--g': row.glow }" @click="focusTaste(i)" @focusin="focusTaste(i)">
              <span class="tr-key"><i />{{ tasteLabel(row.key) }}</span>
              <label class="sel-wrap">
                <img :src="dishOf(row.slug).image" alt="" :class="{ photo: dishOf(row.slug).photo }" />
                <select v-model="row.slug" class="sel" :aria-label="`${tasteLabel(row.key)} — taom`">
                  <option v-for="d in menu" :key="d.slug" :value="d.slug">{{ d.name }}</option>
                </select>
                <UIcon name="i-lucide-chevrons-up-down" class="size-3.5 opacity-40" />
              </label>
              <label class="glow" title="Nur rangi"><input v-model="row.glow" type="color" :aria-label="`${tasteLabel(row.key)} — nur rangi`" /></label>
              <label class="heat">
                <span class="lbl flex justify-between">Olov <b class="text-ink">{{ heatLabel(row.heat) }}</b></span>
                <input v-model.number="row.heat" type="range" min="0" max="3" step="0.1" class="rng" :style="{ '--p': row.heat / 3, '--c': row.glow }" :aria-label="`${tasteLabel(row.key)} — qizg'inlik`" />
              </label>
            </div>
            <p class="mt-3 text-[0.72rem] text-ink/45"><UIcon name="i-lucide-info" class="mr-1 size-3.5 align-[-3px]" />Ta'm nomlari va qisqa izohlar barcha tillarda tayyor — siz faqat taomni tanlaysiz.</p>
          </section>
          <aside class="pv stg">
            <p class="eyebrow-s px-1">Mijoz shunday ko'radi</p>
            <div v-if="tasteRow" class="tw mt-2" :style="{ '--g': tasteRow.glow, '--h': tasteRow.heat / 3 }">
              <div class="tw-glow" />
              <svg class="tw-dial" :style="{ transform: `rotate(${-72 * tasteSel}deg)` }" viewBox="-110 -110 220 220" aria-hidden="true">
                <circle r="100" fill="none" stroke="rgb(239 231 217 / 0.14)" stroke-width="1" />
                <line v-for="n in 60" :key="n" x1="0" y1="-100" x2="0" :y2="n % 12 === 0 ? -90 : -95" stroke="rgb(239 231 217 / 0.3)" :transform="`rotate(${n * 6})`" />
                <text v-for="(r, i) in form.taste" :key="r.key" :transform="`rotate(${i * 72}) translate(0 -76)`" text-anchor="middle" class="tw-word" :class="{ on: i === tasteSel }">{{ tasteLabel(r.key) }}</text>
              </svg>
              <span class="tw-needle" />
              <img :key="tasteRow.slug" class="tw-plate" :src="dishOf(tasteRow.slug).full" :class="{ photo: dishOf(tasteRow.slug).photo }" alt="" />
              <p class="tw-name">{{ dishOf(tasteRow.slug).name }}</p>
            </div>
          </aside>
        </div>

        <!-- ═══ Akkordeon ═══ -->
        <div v-else class="pane grid gap-5">
          <section class="card stg">
            <header class="card-h"><div><p class="eyebrow-s">Beshta ustun</p><h2 class="card-t">Menyu akkordeoni</h2></div><p class="text-xs text-ink/45">Bir taomni ikki ustunga qo'ysangiz, ular joy almashadi</p></header>
            <div class="grid grid-cols-5 gap-3">
              <label v-for="(s, i) in form.accordion.slugs" :key="i" class="ac-slot" :class="{ on: acSel === i }" @focusin="acSel = i">
                <span class="lbl">{{ i + 1 }}-ustun</span>
                <span class="sel-wrap mt-1.5">
                  <img :src="dishOf(s).image" alt="" :class="{ photo: dishOf(s).photo }" />
                  <select :value="s" class="sel" :aria-label="`${i + 1}-ustun taomi`" @change="setAccordion(i, ($event.target as HTMLSelectElement).value)">
                    <option v-for="d in menu" :key="d.slug" :value="d.slug">{{ d.name }}</option>
                  </select>
                </span>
              </label>
            </div>
          </section>
          <div class="stg">
            <p class="eyebrow-s px-1">Mijoz shunday ko'radi — ustun ustiga olib boring</p>
            <div class="ac-strip mt-2" @mouseleave="acSel = acSel">
              <div v-for="(s, i) in form.accordion.slugs" :key="i" class="ac-mini" :class="{ on: acSel === i }" :data-i="i" @mouseenter="acSel = i">
                <img :src="isCutout(s) ? `/images/home/fx/cat-${s}.webp` : dishOf(s).image" alt="" />
                <span class="ac-letter">{{ [...dishOf(s).name][0]?.toUpperCase() }}</span>
                <span class="ac-name">{{ dishOf(s).name }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Saqlash paneli -->
      <div v-show="changes > 0 || state !== 'idle'" class="dock" :class="state">
        <span class="dock-dot" />
        <span class="flex-1 text-sm">
          <template v-if="state === 'done'">Saqlandi — bosh sahifa yangilandi</template>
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
img.photo { border-radius: 9999px; object-fit: cover; }

/* Tablar: shisha kapsula, ostidagi pill FLIP bilan suriladi */
.tabs { position: relative; display: inline-flex; gap: 0.2rem; margin-bottom: 1.4rem; padding: 0.3rem; border-radius: 9999px; background: rgb(255 255 255 / 0.55); -webkit-backdrop-filter: blur(14px) saturate(160%); backdrop-filter: blur(14px) saturate(160%); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 14px 30px -22px rgb(42 26 23 / 0.5); }
.tab-pill { position: absolute; top: 0.3rem; bottom: 0.3rem; left: 0; border-radius: 9999px; background: var(--color-ink); box-shadow: 0 8px 18px -10px rgb(42 26 23 / 0.8); }
.tab { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 0.45rem; height: 2.4rem; padding: 0 1.1rem; border-radius: 9999px; font-size: 0.82rem; color: rgb(42 26 23 / 0.6); white-space: nowrap; transition: color 0.5s; }
.tab:hover:not(.on) { color: var(--color-ink); }
.tab.on { color: var(--color-cream); }

/* Vitrina ro'yxati */
.sl-item { position: relative; display: flex; align-items: center; border-radius: 1rem; transition: background-color 0.35s; }
.sl-item:hover { background: rgb(42 26 23 / 0.04); }
.sl-item.on { background: #fff; box-shadow: 0 10px 24px -18px rgb(42 26 23 / 0.6), inset 0 0 0 1px rgb(200 155 90 / 0.35); }
.sl-main { display: flex; flex: 1; min-width: 0; align-items: center; gap: 0.6rem; padding: 0.4rem 0.5rem; }
.sl-n { width: 1.2rem; font-family: var(--font-serif); font-size: 1.05rem; font-weight: 400; color: rgb(42 26 23 / 0.35); transition: color 0.35s; }
.sl-item.on .sl-n { color: var(--color-wine); }
.sl-main img { width: 2.6rem; height: 2.6rem; flex-shrink: 0; object-fit: contain; transition: rotate 0.8s var(--ease-out-expo); }
.sl-item:hover .sl-main img { rotate: 40deg; }
.sl-act { display: flex; padding-right: 0.3rem; opacity: 0; transition: opacity 0.3s; }
.sl-item:hover .sl-act, .sl-item.on .sl-act, .sl-item:focus-within .sl-act { opacity: 1; }
.sl-act button { display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 0.5rem; color: rgb(42 26 23 / 0.5); transition: background-color 0.3s, color 0.3s; }
.sl-act button:hover:not(:disabled) { color: var(--color-ink); background: rgb(42 26 23 / 0.07); }
.sl-act button:disabled { opacity: 0.25; }
.sl-act .del:hover { color: #a23a22 !important; background: rgb(162 58 34 / 0.1) !important; }
.add-btn { display: flex; align-items: center; justify-content: center; gap: 0.4rem; width: 100%; height: 2.6rem; border-radius: 1rem; font-size: 0.8rem; font-weight: 600; color: #6b4a16; background: rgb(200 155 90 / 0.16); box-shadow: inset 0 0 0 1px rgb(200 155 90 / 0.3); transition: background-color 0.3s, scale 0.3s var(--ease-out-expo); }
.add-btn:hover:not(:disabled) { background: rgb(200 155 90 / 0.26); }
.add-btn:active:not(:disabled) { scale: 0.97; }
.add-btn:disabled { opacity: 0.4; }
.add-ic { transition: rotate 0.5s var(--ease-out-expo); }
.add-btn.on .add-ic { rotate: 45deg; }
.pk { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.35rem; max-height: 16rem; margin-top: 0.6rem; overflow: auto; }
.pk-item { display: flex; align-items: center; gap: 0.4rem; padding: 0.35rem; border-radius: 0.8rem; font-size: 0.72rem; text-align: left; background: rgb(255 255 255 / 0.7); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.06); transition: background-color 0.3s, translate 0.4s var(--ease-out-expo); }
.pk-item:hover { background: #fff; translate: 0 -2px; }
.pk-item img { width: 1.8rem; height: 1.8rem; flex-shrink: 0; object-fit: contain; }
.pk-enter-active, .pk-leave-active { transition: opacity 0.4s, translate 0.5s var(--ease-out-expo); }
.pk-enter-from, .pk-leave-to { opacity: 0; translate: 0 -8px; }

/* Tahrirlovchi */
.sw-c { position: relative; width: 2rem; height: 2rem; border-radius: 9999px; background: conic-gradient(var(--a) 0 50%, var(--r) 0); box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06); transition: scale 0.4s var(--ease-out-expo); }
.sw-c:hover { scale: 1.1; }
.sw-c::after { content: ''; position: absolute; inset: -4px; border-radius: inherit; border: 2px solid var(--a); opacity: 0; scale: 0.8; transition: opacity 0.3s, scale 0.5s var(--ease-out-expo); }
.sw-c.on::after { opacity: 1; scale: 1; }
.sw-own { display: inline-flex; gap: 0.2rem; padding: 0.2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.sw-own input { width: 1.6rem; height: 1.6rem; padding: 0; border: 0; border-radius: 9999px; background: none; cursor: pointer; }
.sw-own input::-webkit-color-swatch-wrapper { padding: 0; }
.sw-own input::-webkit-color-swatch { border: 0; border-radius: 9999px; }
.num { display: flex; align-items: center; margin-top: 0.35rem; padding: 0 0.7rem; height: 2.5rem; border-radius: 0.9rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); transition: box-shadow 0.3s; }
.num:focus-within { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.num input { min-width: 0; flex: 1; background: transparent; outline: none; font-size: 0.95rem; font-weight: 300; text-align: right; }
.num i { margin-left: 0.35rem; font-style: normal; font-size: 0.72rem; color: rgb(42 26 23 / 0.45); }
.inp { width: 100%; height: 2.5rem; padding: 0 0.8rem; border-radius: 0.9rem; font-size: 0.88rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); outline: none; transition: box-shadow 0.3s; }
.inp:focus { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.chili { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 0.8rem; color: rgb(42 26 23 / 0.2); background: rgb(42 26 23 / 0.04); transition: color 0.4s, background-color 0.4s; }
.chili:hover { color: rgb(200 68 58 / 0.55); }
.chili.on { color: #fff; background: linear-gradient(160deg, #e0623f, #b8322a); box-shadow: 0 8px 16px -10px rgb(184 50 42 / 0.9); }
.ing { display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: 0.5rem; overflow: hidden; padding: 0.25rem 0.3rem 0.25rem 0.8rem; border-radius: 0.9rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.06); }
.ing-dot { width: 0.45rem; height: 0.45rem; border-radius: 9999px; transition: background-color 0.4s; }
.ing-in { min-width: 0; height: 2rem; background: transparent; outline: none; font-size: 0.86rem; }
.alg { height: 1.7rem; padding: 0 0.6rem; border-radius: 9999px; font-size: 0.62rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: rgb(42 26 23 / 0.35); background: rgb(42 26 23 / 0.04); transition: color 0.3s, background-color 0.3s; }
.alg.on { color: #fff; background: #c8443a; }
.ghost-i { display: grid; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 0.6rem; color: rgb(42 26 23 / 0.45); transition: background-color 0.3s, color 0.3s; }
.ghost-i:hover { color: #a23a22; background: rgb(162 58 34 / 0.08); }
.mini-tabs { display: flex; gap: 0.15rem; padding: 0.15rem; border-radius: 9999px; background: rgb(42 26 23 / 0.05); }
.mini-tabs button { padding: 0.15rem 0.55rem; border-radius: 9999px; font-size: 0.64rem; font-weight: 600; color: rgb(42 26 23 / 0.5); transition: background-color 0.3s, color 0.3s; }
.mini-tabs button.on { color: var(--color-cream); background: var(--color-ink); }
.mini { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.3rem 0.65rem; border-radius: 9999px; font-size: 0.7rem; color: #6b4a16; background: rgb(200 155 90 / 0.18); transition: background-color 0.3s; }
.mini:hover:not(:disabled) { background: rgb(200 155 90 / 0.3); }
.mini:disabled { opacity: 0.4; }

/* Ko'rinish */
.pv { position: sticky; top: 1rem; }
.pv-card { padding: 1.2rem 1.2rem 1.3rem; border-radius: 1.7rem; background: linear-gradient(180deg, #f7efe3, #efe2cf); box-shadow: 0 34px 60px -34px rgb(42 26 23 / 0.6), inset 0 0 0 1px rgb(255 255 255 / 0.7); }
.pv-stage { position: relative; display: grid; place-items: center; aspect-ratio: 1.15; margin: -0.3rem -0.3rem 0.6rem; }
.pv-halo { position: absolute; width: 92%; transition: none; }
.pv-halo circle { transition: stroke 0.8s; }
.pv-plate { position: relative; width: 78%; aspect-ratio: 1; object-fit: contain; filter: drop-shadow(0 24px 24px rgb(60 30 10 / 0.3)); }
.pv-badge { display: grid; place-items: center; grid-auto-flow: column; width: 3.2rem; height: 3.2rem; flex-shrink: 0; border-radius: 1rem; font-size: 1.45rem; font-weight: 900; color: #fff; transition: background-color 0.8s; }
.pv-badge small { font-size: 0.7rem; opacity: 0.7; }
.pv-chip { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.2rem 0.55rem; border-radius: 9999px; font-size: 0.64rem; background: rgb(255 255 255 / 0.75); }
.pv-chip i { width: 0.35rem; height: 0.35rem; border-radius: 9999px; }
.chip-enter-active, .chip-leave-active { transition: opacity 0.35s, scale 0.45s var(--ease-out-expo); }
.chip-enter-from, .chip-leave-to { opacity: 0; scale: 0.6; }

/* Ta'm qatorlari */
.tr { display: grid; grid-template-columns: 8rem minmax(0, 1fr) 2.4rem 11rem; align-items: center; gap: 0.9rem; padding: 0.65rem 0.7rem; border-radius: 1.1rem; cursor: pointer; transition: background-color 0.4s, box-shadow 0.4s; }
.tr + .tr { margin-top: 0.25rem; }
.tr:hover { background: rgb(42 26 23 / 0.03); }
.tr.on { background: #fff; box-shadow: 0 12px 26px -20px rgb(42 26 23 / 0.6), inset 3px 0 0 var(--g); }
.tr-key { display: flex; align-items: center; gap: 0.55rem; font-family: var(--font-serif); font-size: 1.2rem; }
.tr-key i { width: 0.6rem; height: 0.6rem; border-radius: 9999px; background: var(--g); box-shadow: 0 0 0 4px color-mix(in srgb, var(--g) 22%, transparent); transition: background-color 0.4s, box-shadow 0.4s; }
.sel-wrap { position: relative; display: flex; align-items: center; gap: 0.5rem; height: 2.7rem; padding: 0 0.7rem 0 0.35rem; border-radius: 0.9rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); transition: box-shadow 0.3s; }
.sel-wrap:focus-within { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.sel-wrap img { width: 2.1rem; height: 2.1rem; flex-shrink: 0; object-fit: contain; }
.sel { min-width: 0; flex: 1; appearance: none; background: transparent; outline: none; font-size: 0.88rem; cursor: pointer; }
.glow { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 9999px; background: conic-gradient(from 0deg, #e2482a, #e3b46c, #8fb36a, #3f6e8c, #a0613a, #e2482a); padding: 3px; }
.glow input { width: 100%; height: 100%; padding: 0; border: 2px solid #fff; border-radius: 9999px; background: none; cursor: pointer; }
.glow input::-webkit-color-swatch-wrapper { padding: 0; }
.glow input::-webkit-color-swatch { border: 0; border-radius: 9999px; }
.rng { width: 100%; margin-top: 0.45rem; appearance: none; height: 0.35rem; border-radius: 9999px; background: linear-gradient(90deg, var(--c, var(--color-gold)) calc(var(--p) * 100%), rgb(42 26 23 / 0.1) 0); outline: none; }
.rng::-webkit-slider-thumb { appearance: none; width: 1.2rem; height: 1.2rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 8px rgb(0 0 0 / 0.25); cursor: grab; transition: scale 0.3s; }
.rng:active::-webkit-slider-thumb { scale: 1.2; }

/* Ta'm ko'rinishi — qorong'i "soat bezeli" */
.tw { position: relative; display: grid; place-items: center; aspect-ratio: 0.9; overflow: hidden; border-radius: 1.7rem; color: var(--color-cream); background: #1d0f0c; box-shadow: 0 34px 60px -30px rgb(0 0 0 / 0.8); }
.tw-glow { position: absolute; inset: 0; background: radial-gradient(55% 45% at 50% 52%, color-mix(in srgb, var(--g) calc(25% + var(--h) * 45%), transparent), transparent 70%); transition: background 0.9s; }
.tw-dial { position: absolute; width: 96%; transition: transform 1.1s var(--ease-out-expo); }
.tw-word { font-family: var(--font-serif); font-size: 11px; fill: rgb(239 231 217 / 0.35); transition: fill 0.5s; }
.tw-word.on { fill: var(--color-gold); }
.tw-needle { position: absolute; top: 3.5%; left: 50%; width: 2px; height: 1.1rem; translate: -50% 0; border-radius: 2px; background: var(--color-gold); box-shadow: 0 0 12px var(--color-gold); }
.tw-plate { position: relative; width: 50%; aspect-ratio: 1; object-fit: contain; filter: drop-shadow(0 24px 30px rgb(0 0 0 / 0.55)); }
.tw-name { position: absolute; bottom: 1.2rem; font-family: var(--font-serif); font-size: 1.3rem; }

/* Akkordeon */
.ac-slot { padding: 0.7rem; border-radius: 1.1rem; transition: background-color 0.4s, box-shadow 0.4s; }
.ac-slot.on { background: #fff; box-shadow: 0 12px 26px -20px rgb(42 26 23 / 0.6), inset 0 0 0 1px rgb(200 155 90 / 0.35); }
.ac-strip { display: flex; gap: 0.6rem; height: 19rem; }
.ac-mini { position: relative; flex: 1; overflow: hidden; border-radius: 1.4rem; background: #2a1a17; cursor: pointer; transition: flex-grow 0.9s var(--ease-out-expo); }
.ac-mini.on { flex-grow: 4.2; }
.ac-mini img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.85; transition: scale 1.2s var(--ease-out-expo), opacity 0.6s; }
.ac-mini:not(.on) img { scale: 1.15; opacity: 0.55; }
.ac-mini::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 45%, rgb(20 10 8 / 0.75)); }
.ac-letter { position: absolute; z-index: 1; left: 50%; bottom: 0.9rem; translate: -50% 0; font-family: var(--font-serif); font-size: 2.2rem; color: var(--color-cream); transition: opacity 0.5s, translate 0.8s var(--ease-out-expo); }
.ac-mini.on .ac-letter { opacity: 0; translate: -50% 1rem; }
.ac-name { position: absolute; z-index: 1; left: 1.2rem; bottom: 1rem; font-family: var(--font-serif); font-size: 1.6rem; color: var(--color-cream); white-space: nowrap; opacity: 0; translate: 0 0.8rem; transition: opacity 0.5s, translate 0.8s var(--ease-out-expo); }
.ac-mini.on .ac-name { opacity: 1; translate: 0 0; transition-delay: 0.15s; }

/* Saqlash paneli */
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
.skel { height: 18rem; border-radius: 1.7rem; background: linear-gradient(100deg, rgb(255 255 255 / 0.35) 30%, rgb(255 255 255 / 0.75) 50%, rgb(255 255 255 / 0.35) 70%) 0 0 / 300% 100%; animation: shimmer 1.6s infinite linear; }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
@media (prefers-reduced-motion: reduce) { .dock-dot, .skel { animation: none; } .ac-mini, .ac-mini img { transition: none; } }
</style>
