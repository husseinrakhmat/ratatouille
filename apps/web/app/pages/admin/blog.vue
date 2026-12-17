<script setup lang="ts">
/**
 * Blog tahririyati.
 *  - "Maqolalar": chapda jurnal mundarijasi (nashrda / rejada / qoralama), o'ngda muharrir varag'i.
 *    Muqova — yumaloq likopcha: rasm yuklanadi yoki menyudagi taom tanlanadi. Matn 4 tilda,
 *    kirill lotindan bir bosishda o'giriladi. Xatboshilar qo'shiladi, suriladi, o'chiriladi.
 *    Tepada "saytda shunday ko'rinadi" kartasi jonli yangilanadi. O'qish vaqti so'zlardan hisoblanadi.
 *  - "Oshpazlar so'zi": iqtibos kartalari, tartibi va ko'rinishi; pastdagi panel bilan bir martada saqlanadi.
 */
import { BLOG_CATEGORIES, slugify, type AdminMenuCategory, type BlogCategory, type BlogFeed, type BlogPost, type ChefWord } from '@ratatouille/shared';
import { toCyrillic, type Locale, type LocalizedText } from '@ratatouille/shared/i18n';
import { dishImage } from '~/data/showcase';
import { formatDay } from '~/data/blog';

definePageMeta({ middleware: 'admin' });
useSeoMeta({ title: 'Blog — Ratatouille admin', robots: 'noindex' });
const { api } = useAdmin();

const LANGS: { k: Locale; label: string }[] = [
  { k: 'uz', label: "O'zbek" },
  { k: 'uz-Cyrl', label: 'Ўзбек' },
  { k: 'ru', label: 'Русский' },
  { k: 'en', label: 'English' },
];
const CAT: Record<BlogCategory, string> = { recipes: 'Retseptlar', secrets: 'Oshxona sirlari', news: 'Yangiliklar' };
type L4 = Record<Locale, string>;
const blank = (): L4 => ({ uz: '', 'uz-Cyrl': '', ru: '', en: '' });
const fill = (t?: LocalizedText | null): L4 => ({ ...blank(), ...(t ?? {}) });
const strip = (t: L4) => Object.fromEntries(Object.entries(t).filter(([, v]) => v.trim())) as LocalizedText;

const view = ref<'posts' | 'chefs'>('posts');
const loaded = ref(false);
const error = ref('');
const posts = ref<BlogPost[]>([]);
const dishes = ref<{ slug: string; name: string; image: string | null }[]>([]);

// ── Mundarija ──
type Status = 'live' | 'planned' | 'draft';
const statusOf = (p: { publishedAt: string | null }): Status => (!p.publishedAt ? 'draft' : new Date(p.publishedAt).getTime() > Date.now() ? 'planned' : 'live');
const STATUS: Record<Status, string> = { live: 'Nashrda', planned: 'Rejada', draft: 'Qoralama' };
const filter = ref<'all' | Status>('all');
const shownPosts = computed(() =>
  posts.value
    .filter((p) => filter.value === 'all' || statusOf(p) === filter.value)
    .sort((a, b) => (b.publishedAt ?? '9999').localeCompare(a.publishedAt ?? '9999')),
);
const countBy = (s: 'all' | Status) => (s === 'all' ? posts.value.length : posts.value.filter((p) => statusOf(p) === s).length);
const coverOf = (p: { imageUrl: string | null; dishSlug: string | null }) => p.imageUrl ?? dishImage(p.dishSlug ?? '');
const dayOf = (iso: string | null) => (iso ? formatDay(new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 10), 'uz') : '—');

// ── Muharrir ──
interface Form {
  id: string | null;
  slug: string;
  category: BlogCategory;
  title: L4;
  excerpt: L4;
  body: { key: number; t: L4 }[];
  author: string;
  minutes: number;
  imageUrl: string | null;
  dishSlug: string | null;
  mode: 'draft' | 'now' | 'date';
  date: string; // YYYY-MM-DDTHH:mm (Toshkent)
}
let keySeq = 0;
const form = ref<Form | null>(null);
const base = ref('');
const lang = ref<Locale>('uz');
const saving = ref<'idle' | 'saving' | 'done'>('idle');
const uploading = ref(false);

const tashLocal = (iso: string) => new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 16);
function toForm(p: BlogPost | null): Form {
  const st = p ? statusOf(p) : 'draft';
  return {
    id: p?.id ?? null,
    slug: p?.slug ?? '',
    category: p?.category ?? 'recipes',
    title: fill(p?.title),
    excerpt: fill(p?.excerpt),
    body: (p?.body.length ? p.body : [{ uz: '' }]).map((t) => ({ key: ++keySeq, t: fill(t) })),
    author: p?.author ?? '',
    minutes: p?.minutes ?? 4,
    imageUrl: p?.imageUrl ?? null,
    dishSlug: p?.dishSlug ?? null,
    mode: st === 'draft' ? 'draft' : st === 'planned' ? 'date' : 'now',
    date: p?.publishedAt ? tashLocal(p.publishedAt) : tashLocal(new Date().toISOString()),
  };
}
const snap = (f: Form | null) => (f ? JSON.stringify({ ...f, body: f.body.map((b) => b.t) }) : '');
const dirty = computed(() => !!form.value && snap(form.value) !== base.value);

function payload(f: Form) {
  const publishedAt = f.mode === 'draft' ? null : f.mode === 'now' ? (f.id && statusOf(posts.value.find((p) => p.id === f.id)!) === 'live' ? posts.value.find((p) => p.id === f.id)!.publishedAt : new Date().toISOString()) : `${f.date}:00+05:00`;
  return {
    ...(f.slug ? { slug: f.slug } : {}),
    category: f.category,
    title: strip(f.title),
    excerpt: strip(f.excerpt),
    body: f.body.map((b) => strip(b.t)).filter((t) => t.uz),
    author: f.author.trim(),
    minutes: f.minutes,
    imageUrl: f.imageUrl,
    dishSlug: f.dishSlug,
    publishedAt: publishedAt ? new Date(publishedAt).toISOString().replace('Z', '+00:00') : null,
  };
}
const problem = computed(() => {
  const f = form.value;
  if (!f) return '';
  if (!f.title.uz.trim()) return "Sarlavhani o'zbekcha yozing";
  if (!f.excerpt.uz.trim()) return "Qisqa mazmunni o'zbekcha yozing";
  if (!f.body.some((b) => b.t.uz.trim())) return 'Kamida bitta xatboshi yozing';
  if (!f.author.trim()) return 'Muallifni yozing';
  if (f.slug && !/^[a-z0-9-]{2,80}$/.test(f.slug)) return 'Havola: faqat kichik lotin harflari, raqam va chiziqcha';
  return '';
});

async function openPost(p: BlogPost | null) {
  if (dirty.value && !confirm("Saqlanmagan o'zgarishlar bor. Baribir boshqa maqolaga o'tasizmi?")) return;
  const card = p ? q(`[data-post="${p.id}"]`)[0] : null;
  form.value = toForm(p);
  base.value = p ? snap(form.value) : '';
  lang.value = 'uz';
  saving.value = 'idle';
  error.value = '';
  await nextTick();
  if (!motion || motion.reduced) return;
  const g = motion.gsap;
  const sheet = q('.sheet')[0];
  // likopcha mundarijadan varaqqa "uchib o'tadi"
  const from = card?.querySelector('.row-plate')?.getBoundingClientRect();
  const to = q('.cover-plate')[0]?.getBoundingClientRect();
  if (from && to) g.fromTo(q('.cover-plate'), { x: from.left - to.left, y: from.top - to.top, scale: from.width / to.width, rotate: -60 }, { x: 0, y: 0, scale: 1, rotate: 0, duration: 1, ease: 'expo.out' });
  else g.fromTo(q('.cover-plate'), { scale: 0.6, rotate: 90, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 1, ease: 'expo.out' });
  if (sheet) g.fromTo(sheet.querySelectorAll('[data-in]'), { y: 18, opacity: 0, filter: 'blur(5px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.035, duration: 0.7, ease: 'expo.out', clearProps: 'filter' });
}

function setLang(k: Locale) {
  if (k === lang.value) return;
  const dir = LANGS.findIndex((l) => l.k === k) > LANGS.findIndex((l) => l.k === lang.value) ? 1 : -1;
  lang.value = k;
  if (motion && !motion.reduced) nextTick(() => motion!.gsap.fromTo(q('.ml'), { x: 18 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'expo.out', stagger: 0.03 }));
}
const filled = (k: Locale) => !!form.value && !!form.value.title[k].trim() && form.value.body.every((b) => !b.t.uz.trim() || b.t[k].trim());
function autoCyr() {
  const f = form.value!;
  f.title['uz-Cyrl'] = toCyrillic(f.title.uz);
  f.excerpt['uz-Cyrl'] = toCyrillic(f.excerpt.uz);
  f.body.forEach((b) => (b.t['uz-Cyrl'] = toCyrillic(b.t.uz)));
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.ml'), { backgroundColor: 'rgba(200,155,90,0.25)' }, { backgroundColor: 'rgba(255,255,255,1)', duration: 1.2, ease: 'expo.out', stagger: 0.04 });
}
function addPara(after: number) {
  const f = form.value!;
  const item = { key: ++keySeq, t: blank() };
  f.body.splice(after + 1, 0, item);
  nextTick(() => {
    const el = q(`[data-para="${item.key}"]`)[0];
    el?.querySelector('textarea')?.focus();
    if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.6, ease: 'expo.out', clearProps: 'height' });
  });
}
function movePara(i: number, d: -1 | 1) {
  const f = form.value!;
  const j = i + d;
  if (j < 0 || j >= f.body.length) return;
  const st = motion?.Flip?.getState(q('.para'));
  [f.body[i], f.body[j]] = [f.body[j]!, f.body[i]!];
  if (st && motion && !motion.reduced) nextTick(() => motion!.Flip!.from(st, { duration: 0.6, ease: 'expo.out' }));
}
function dropPara(i: number) {
  const f = form.value!;
  if (f.body.length === 1) return void (f.body[0]!.t = blank());
  const el = q(`[data-para="${f.body[i]!.key}"]`)[0];
  const done = () => f.body.splice(i, 1);
  if (el && motion && !motion.reduced) motion.gsap.to(el, { height: 0, opacity: 0, x: -30, duration: 0.4, ease: 'power2.in', onComplete: done });
  else done();
}
const words = computed(() => (form.value ? form.value.body.reduce((s, b) => s + b.t.uz.split(/\s+/).filter(Boolean).length, 0) : 0));
function estimate() {
  form.value!.minutes = Math.max(1, Math.round(words.value / 180) || 1);
  pop('.min-n');
}

// Muqova
const fileIn = ref<HTMLInputElement>();
async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!file) return;
  uploading.value = true;
  error.value = '';
  try {
    const blob = await prepareDishImage(file);
    const url = await uploadDishImage(blob, slugify(form.value!.title.uz) || 'maqola', 'blog');
    form.value!.imageUrl = url;
    if (motion && !motion.reduced) motion.gsap.fromTo(q('.cover-plate'), { rotate: -200, scale: 0.7 }, { rotate: 0, scale: 1, duration: 1.3, ease: 'expo.out' });
  } catch (err) {
    const m = (err as Error).message;
    error.value = m === 'type' ? 'Faqat JPG, PNG, WEBP yoki HEIC rasm' : m === 'size' ? 'Rasm 15 MB dan katta' : "Rasmni yuklab bo'lmadi";
  } finally {
    uploading.value = false;
  }
}
function pickDish(slug: string) {
  const d = dishes.value.find((x) => x.slug === slug);
  form.value!.dishSlug = slug || null;
  form.value!.imageUrl = d?.image ?? null;
  if (motion && !motion.reduced) motion.gsap.fromTo(q('.cover-plate'), { rotate: 140, scale: 0.8 }, { rotate: 0, scale: 1, duration: 1.1, ease: 'expo.out' });
}
const previewDate = computed(() => {
  const f = form.value;
  if (!f || f.mode === 'draft') return 'Qoralama';
  if (f.mode === 'date') return dayOf(`${f.date}:00+05:00`);
  const orig = posts.value.find((p) => p.id === f.id);
  return dayOf(orig && statusOf(orig) === 'live' ? orig.publishedAt : new Date().toISOString());
});
const coverNow = computed(() => (form.value ? coverOf(form.value) : ''));

async function savePost() {
  const f = form.value;
  if (!f || saving.value !== 'idle') return;
  if (problem.value) return void shake('.save');
  saving.value = 'saving';
  error.value = '';
  try {
    const body = payload(f);
    const saved = f.id ? await api<BlogPost>(`/admin/blog/posts/${f.id}`, { method: 'PATCH', body }) : await api<BlogPost>('/admin/blog/posts', { method: 'POST', body });
    const i = posts.value.findIndex((p) => p.id === saved.id);
    if (i >= 0) posts.value[i] = saved;
    else posts.value.unshift(saved);
    form.value = toForm(saved);
    base.value = snap(form.value);
    refreshNuxtData('blog');
    saving.value = 'done';
    nextTick(() => {
      const row = q(`[data-post="${saved.id}"]`)[0];
      if (row && motion && !motion.reduced) motion.gsap.fromTo(row, { backgroundColor: 'rgba(200,155,90,0.35)' }, { backgroundColor: 'rgba(255,255,255,0)', duration: 1.6, ease: 'expo.out', clearProps: 'backgroundColor' });
    });
    setTimeout(() => (saving.value = 'idle'), 1400);
  } catch (e) {
    saving.value = 'idle';
    error.value = apiError(e);
    shake('.save');
  }
}
// bosib turib o'chirish
const holdP = ref(0);
let holdTw: { kill: () => void } | null = null;
function holdStart() {
  if (!form.value?.id) return;
  if (!motion) return void removePost();
  const o = { p: 0 };
  holdTw = motion.gsap.to(o, { p: 1, duration: 1.1, ease: 'none', onUpdate: () => (holdP.value = o.p), onComplete: () => ((holdP.value = 0), removePost()) });
}
function holdEnd() {
  holdTw?.kill();
  holdTw = null;
  if (holdP.value > 0 && motion) {
    const o = { p: holdP.value };
    motion.gsap.to(o, { p: 0, duration: 0.35, ease: 'expo.out', onUpdate: () => (holdP.value = o.p) });
  }
}
async function removePost() {
  const f = form.value;
  if (!f?.id) return;
  try {
    const r = await api<{ imageUrl: string | null }>(`/admin/blog/posts/${f.id}`, { method: 'DELETE' });
    if (r.imageUrl?.includes('/menu/blog/')) removeDishImage(r.imageUrl);
    const row = q(`[data-post="${f.id}"]`)[0];
    const done = () => (posts.value = posts.value.filter((p) => p.id !== f.id));
    form.value = null;
    base.value = '';
    refreshNuxtData('blog');
    if (row && motion && !motion.reduced) motion.gsap.to(row, { x: -40, opacity: 0, height: 0, duration: 0.5, ease: 'power2.in', onComplete: done });
    else done();
  } catch (e) {
    error.value = apiError(e);
  }
}

// ── Oshpazlar so'zi ──
interface ChefDraft {
  key: number;
  id?: string;
  name: string;
  role: L4;
  quote: L4;
  imageUrl: string | null;
  dishSlug: string | null;
  isActive: boolean;
}
const chefs = ref<ChefDraft[]>([]);
const chefBase = ref('[]');
const chefLang = ref<Locale>('uz');
const chefState = ref<'idle' | 'saving' | 'done'>('idle');
const chefSnap = (a: ChefDraft[]) => JSON.stringify(a.map(({ key: _k, ...c }) => c));
const toChefDraft = (c: ChefWord): ChefDraft => ({ key: ++keySeq, id: c.id, name: c.name, role: fill(c.role), quote: fill(c.quote), imageUrl: c.imageUrl, dishSlug: c.dishSlug, isActive: c.isActive });
const chefChanges = computed(() => {
  const a = JSON.parse(chefBase.value) as Omit<ChefDraft, 'key'>[];
  const b = JSON.parse(chefSnap(chefs.value)) as Omit<ChefDraft, 'key'>[];
  let n = Math.abs(a.length - b.length);
  b.forEach((c, i) => (JSON.stringify(c) !== JSON.stringify(a[i]) ? n++ : 0));
  return n;
});
const chefProblem = computed(() => {
  const bad = chefs.value.find((c) => !c.name.trim() || !c.role.uz.trim() || !c.quote.uz.trim());
  return bad ? `"${bad.name || 'Yangi oshpaz'}": ism, lavozim va iqtibosni o'zbekcha to'ldiring` : '';
});
function addChef() {
  const c: ChefDraft = { key: ++keySeq, name: '', role: blank(), quote: blank(), imageUrl: null, dishSlug: dishes.value[0]?.slug ?? null, isActive: true };
  c.imageUrl = dishes.value[0]?.image ?? null;
  chefs.value.push(c);
  nextTick(() => {
    const el = q(`[data-chef="${c.key}"]`)[0];
    el?.querySelector('input')?.focus();
    if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { y: 40, opacity: 0, rotationX: -20, transformPerspective: 900 }, { y: 0, opacity: 1, rotationX: 0, duration: 0.9, ease: 'expo.out', clearProps: 'transform' });
  });
}
function moveChef(i: number, d: -1 | 1) {
  const j = i + d;
  if (j < 0 || j >= chefs.value.length) return;
  const st = motion?.Flip?.getState(q('.chef'));
  const a = chefs.value;
  [a[i], a[j]] = [a[j]!, a[i]!];
  if (st && motion && !motion.reduced) nextTick(() => motion!.Flip!.from(st, { duration: 0.7, ease: 'expo.out' }));
}
function dropChef(i: number) {
  const c = chefs.value[i]!;
  const el = q(`[data-chef="${c.key}"]`)[0];
  const done = () => chefs.value.splice(chefs.value.indexOf(c), 1);
  if (el && motion && !motion.reduced) motion.gsap.to(el, { scale: 0.9, opacity: 0, y: 20, duration: 0.4, ease: 'power2.in', onComplete: done });
  else done();
}
function chefDish(c: ChefDraft, slug: string) {
  c.dishSlug = slug || null;
  c.imageUrl = dishes.value.find((d) => d.slug === slug)?.image ?? null;
}
function cyrChefs() {
  chefs.value.forEach((c) => {
    c.role['uz-Cyrl'] = toCyrillic(c.role.uz);
    c.quote['uz-Cyrl'] = toCyrillic(c.quote.uz);
  });
}
async function saveChefs() {
  if (chefState.value !== 'idle' || !chefChanges.value) return;
  if (chefProblem.value) return void shake('.dock');
  chefState.value = 'saving';
  error.value = '';
  try {
    const body = { chefs: chefs.value.map((c) => ({ ...(c.id ? { id: c.id } : {}), name: c.name.trim(), role: strip(c.role), quote: strip(c.quote), imageUrl: c.imageUrl, dishSlug: c.dishSlug, isActive: c.isActive })) };
    const saved = await api<ChefWord[]>('/admin/blog/chefs', { method: 'PUT', body });
    chefs.value = saved.map(toChefDraft);
    chefBase.value = chefSnap(chefs.value);
    refreshNuxtData('blog');
    chefState.value = 'done';
    setTimeout(() => (chefState.value = 'idle'), 1400);
  } catch (e) {
    chefState.value = 'idle';
    error.value = apiError(e);
    shake('.dock');
  }
}
function revertChefs() {
  chefs.value = (JSON.parse(chefBase.value) as Omit<ChefDraft, 'key'>[]).map((c) => ({ ...c, key: ++keySeq }));
}

// ── Yuklash ──
function apiError(e: unknown) {
  const d = (e as { data?: { message?: string | string[] } }).data?.message;
  if ((e as { statusCode?: number }).statusCode === 403) return "Blogni faqat restoran egasi o'zgartira oladi.";
  return (Array.isArray(d) ? d[0] : d) ?? "Saqlab bo'lmadi — internetni tekshiring.";
}
async function load() {
  try {
    const [feed, menu] = await Promise.all([api<BlogFeed>('/admin/blog'), api<AdminMenuCategory[]>('/admin/menu').catch(() => [] as AdminMenuCategory[])]);
    posts.value = feed.posts;
    chefs.value = feed.chefs.map(toChefDraft);
    chefBase.value = chefSnap(chefs.value);
    dishes.value = menu.flatMap((c) => c.items.map((i) => ({ slug: i.slug, name: i.name.uz, image: i.imageUrl })));
  } catch {
    error.value = "Blogni o'qib bo'lmadi — internetni tekshiring.";
  }
  loaded.value = true;
  await nextTick();
  entrance();
}

// ── Harakat ──
const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);
function shake(s: string) {
  const el = q(s)[0];
  if (el && motion && !motion.reduced) motion.gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 3, 0] }, duration: 0.5 });
}
function pop(s: string) {
  if (motion && !motion.reduced) motion.gsap.fromTo(q(s), { scale: 1.3 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
}
function entrance() {
  if (!motion || motion.reduced) return;
  motion.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.vtab'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.7 }, 0)
    .fromTo(q('.row'), { x: -30, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.9 }, 0.1)
    .fromTo(q('.row-plate'), { rotate: -120, scale: 0.6 }, { rotate: 0, scale: 1, stagger: 0.05, duration: 1.3 }, 0.1)
    .fromTo(q('.sheet, .chef'), { y: 40, opacity: 0, rotationX: -10, transformPerspective: 1000 }, { y: 0, opacity: 1, rotationX: 0, stagger: 0.07, duration: 1.1, clearProps: 'transform' }, 0.15);
}
async function switchView(v: 'posts' | 'chefs') {
  if (v === view.value) return;
  view.value = v;
  await nextTick();
  if (!motion || motion.reduced) return;
  const pill = q('.vpill')[0];
  const btn = q(`[data-view="${v}"]`)[0];
  if (pill && btn) motion.gsap.to(pill, { x: btn.offsetLeft - 4, width: btn.offsetWidth, duration: 0.6, ease: 'expo.out' });
  motion.gsap.fromTo(q(v === 'posts' ? '.row, .sheet' : '.chef'), { y: 30, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.05, duration: 0.8, ease: 'expo.out', clearProps: 'filter' });
}
watch(chefChanges, (n, o) => {
  const dock = q('.dock')[0];
  if (!dock || !motion || motion.reduced) return;
  if (n && !o) motion.gsap.fromTo(dock, { yPercent: 160 }, { yPercent: 0, duration: 0.8, ease: 'expo.out' });
});
const onKey = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    if (view.value === 'posts') savePost();
    else saveChefs();
  }
};
onMounted(() => {
  motion = useMotion();
  load();
  addEventListener('keydown', onKey);
  nextTick(() => {
    const pill = q('.vpill')[0];
    const btn = q('[data-view="posts"]')[0];
    if (pill && btn) Object.assign(pill.style, { width: `${btn.offsetWidth}px`, transform: `translateX(${btn.offsetLeft - 4}px)` });
  });
});
onBeforeUnmount(() => removeEventListener('keydown', onKey));
onBeforeRouteLeave(() => (dirty.value || chefChanges.value ? confirm("Saqlanmagan o'zgarishlar bor. Baribir chiqasizmi?") : true));
</script>

<template>
  <AdminShell title="Blog" eyebrow="Tahririyat">
    <div ref="root" class="pb-28">
      <div class="mb-5 flex items-center gap-3">
        <div class="vtabs">
          <span class="vpill" />
          <button type="button" class="vtab" :class="{ on: view === 'posts' }" data-view="posts" @click="switchView('posts')"><UIcon name="i-lucide-newspaper" class="size-4" />Maqolalar<b>{{ posts.length }}</b></button>
          <button type="button" class="vtab" :class="{ on: view === 'chefs' }" data-view="chefs" @click="switchView('chefs')"><UIcon name="i-lucide-quote" class="size-4" />Oshpazlar so'zi<b>{{ chefs.length }}</b></button>
        </div>
        <span class="flex-1" />
        <button v-if="view === 'posts'" type="button" class="add" @click="openPost(null)"><span class="add-plus"><UIcon name="i-lucide-feather" class="size-4" /></span>Yangi maqola</button>
        <button v-else type="button" class="add" @click="addChef"><span class="add-plus"><UIcon name="i-lucide-plus" class="size-4" /></span>Oshpaz qo'shish</button>
      </div>
      <Transition name="err"><p v-if="error" class="mb-4 flex items-center gap-2 text-sm text-wine" role="alert"><UIcon name="i-lucide-circle-alert" class="size-4" />{{ error }}</p></Transition>
      <div v-if="!loaded" class="skel" />

      <!-- ── Maqolalar ── -->
      <div v-else-if="view === 'posts'" class="grid grid-cols-[22rem_minmax(0,1fr)] items-start gap-6">
        <aside class="toc">
          <div class="mb-3 flex flex-wrap gap-1.5">
            <button v-for="s in (['all', 'live', 'planned', 'draft'] as const)" :key="s" type="button" class="fchip" :class="[{ on: filter === s }, `st-${s}`]" @click="filter = s">
              <i v-if="s !== 'all'" />{{ s === 'all' ? 'Barchasi' : STATUS[s] }}<b>{{ countBy(s) }}</b>
            </button>
          </div>
          <TransitionGroup tag="ul" name="rows" class="grid gap-1.5">
            <li v-for="p in shownPosts" :key="p.id">
              <button type="button" class="row" :class="{ on: form?.id === p.id }" :data-post="p.id" @click="openPost(p)">
                <img :src="coverOf(p)" alt="" class="row-plate" />
                <span class="min-w-0 flex-1 text-left">
                  <span class="row-meta"><i :class="`st-${statusOf(p)}`" />{{ STATUS[statusOf(p)] }} · {{ dayOf(p.publishedAt) }}</span>
                  <b class="row-t">{{ p.title.uz }}</b>
                  <span class="row-c">{{ CAT[p.category] }} · {{ p.minutes }} daq</span>
                </span>
              </button>
            </li>
          </TransitionGroup>
          <p v-if="!shownPosts.length" class="py-10 text-center text-sm text-ink/45">Bu bo'limda maqola yo'q</p>
        </aside>

        <section class="sheet-wrap">
          <Transition name="swap" mode="out-in">
            <div v-if="!form" key="none" class="sheet empty">
              <span class="empty-ic"><UIcon name="i-lucide-feather" class="size-6" /></span>
              <p class="mt-5 font-serif text-2xl">Maqolani tanlang yoki yangisini yozing</p>
              <p class="mt-2 max-w-sm text-sm text-ink/50">Saqlangan maqola saytdagi blogda darhol chiqadi. Qoralama faqat shu yerda ko'rinadi, rejadagisi esa belgilangan vaqtda o'zi chiqadi.</p>
              <button type="button" class="add mt-6" @click="openPost(null)"><span class="add-plus"><UIcon name="i-lucide-feather" class="size-4" /></span>Yangi maqola</button>
            </div>

            <article v-else :key="form.id ?? 'new'" class="sheet">
              <!-- Muqova va saytdagi karta -->
              <div class="grid grid-cols-[13rem_1fr] gap-6" data-in>
                <div class="cover">
                  <button type="button" class="cover-slot" :class="{ busy: uploading }" aria-label="Muqova rasmini yuklash" @click="fileIn?.click()">
                    <img :src="coverNow" alt="" class="cover-plate" />
                    <span class="cover-hint"><UIcon :name="uploading ? 'i-lucide-loader' : 'i-lucide-image-up'" class="size-5" :class="{ 'animate-spin': uploading }" />{{ uploading ? 'Yuklanmoqda' : 'Rasm yuklash' }}</span>
                  </button>
                  <input ref="fileIn" type="file" accept="image/*" class="hidden" @change="onFile" />
                  <label class="mt-3 block">
                    <span class="lbl">Yoki menyudagi taom</span>
                    <select class="inp mt-1.5" :value="form.dishSlug ?? ''" @change="pickDish(($event.target as HTMLSelectElement).value)">
                      <option value="">— tanlanmagan —</option>
                      <option v-for="d in dishes" :key="d.slug" :value="d.slug">{{ d.name }}</option>
                    </select>
                  </label>
                </div>
                <div>
                  <span class="lbl">Saytda shunday ko'rinadi</span>
                  <div class="pv mt-2">
                    <img :src="coverNow" alt="" class="pv-plate" />
                    <span class="pv-meta"><span class="pv-chip">{{ CAT[form.category] }}</span>{{ previewDate }} · {{ form.minutes }} daqiqa</span>
                    <b class="pv-t">{{ form.title[lang] || form.title.uz || 'Sarlavha' }}</b>
                    <span class="pv-x">{{ form.excerpt[lang] || form.excerpt.uz || "Qisqa mazmun shu yerda chiqadi" }}</span>
                  </div>
                </div>
              </div>

              <div class="mt-6 flex flex-wrap items-end justify-between gap-4" data-in>
                <div>
                  <span class="lbl">Bo'lim</span>
                  <div class="seg seg-cat mt-1.5">
                    <button v-for="c in BLOG_CATEGORIES" :key="c" type="button" :class="{ on: form.category === c }" @click="form.category = c">{{ CAT[c] }}</button>
                  </div>
                </div>
                <div class="mini-tabs">
                  <button v-for="l in LANGS" :key="l.k" type="button" :class="{ on: lang === l.k }" @click="setLang(l.k)"><i :class="{ ok: filled(l.k) }" />{{ l.label }}</button>
                </div>
              </div>
              <button v-if="lang === 'uz-Cyrl' && form.title.uz" type="button" class="mini mt-3" data-in @click="autoCyr"><UIcon name="i-lucide-languages" class="size-3.5" />Hammasini lotinchadan o'girish</button>

              <label class="mt-5 block" data-in>
                <span class="lbl">Sarlavha <em v-if="lang === 'uz'">*</em></span>
                <input v-model="form.title[lang]" class="ml inp-l title-in" :placeholder="lang === 'uz' ? 'Masalan: Toshkent oshi: qozon, zirvak va sabr' : form.title.uz" maxlength="400" />
              </label>
              <label class="mt-4 block" data-in>
                <span class="lbl">Qisqa mazmun <em v-if="lang === 'uz'">*</em></span>
                <textarea v-model="form.excerpt[lang]" rows="2" class="ml inp-l" :placeholder="lang === 'uz' ? 'Bir-ikki jumla: nega bu maqolani o\'qish kerak' : form.excerpt.uz" maxlength="400" />
              </label>

              <div class="mt-5" data-in>
                <div class="flex items-center justify-between">
                  <span class="lbl">Matn · {{ words }} so'z</span>
                </div>
                <div class="mt-2 grid gap-2">
                  <div v-for="(b, i) in form.body" :key="b.key" class="para" :data-para="b.key">
                    <span class="para-n">{{ i + 1 }}</span>
                    <textarea v-model="b.t[lang]" rows="3" class="ml inp-l" :placeholder="lang === 'uz' ? (i === 0 ? 'Birinchi xatboshi — sahifada katta bosh harf bilan boshlanadi' : 'Keyingi xatboshi') : b.t.uz" maxlength="3000" />
                    <span class="para-tools">
                      <button type="button" aria-label="Yuqoriga" :disabled="i === 0" @click="movePara(i, -1)"><UIcon name="i-lucide-arrow-up" class="size-3.5" /></button>
                      <button type="button" aria-label="Pastga" :disabled="i === form.body.length - 1" @click="movePara(i, 1)"><UIcon name="i-lucide-arrow-down" class="size-3.5" /></button>
                      <button type="button" aria-label="Xatboshini o'chirish" @click="dropPara(i)"><UIcon name="i-lucide-x" class="size-3.5" /></button>
                    </span>
                    <button type="button" class="para-add" aria-label="Shu yerdan keyin xatboshi qo'shish" @click="addPara(i)"><UIcon name="i-lucide-plus" class="size-3.5" /></button>
                  </div>
                </div>
              </div>

              <div class="mt-6 grid grid-cols-[1fr_11rem] gap-4" data-in>
                <label class="block">
                  <span class="lbl">Muallif <em>*</em></span>
                  <input v-model="form.author" class="inp mt-1.5" placeholder="Masalan: Akmal Yusupov" maxlength="80" />
                </label>
                <div>
                  <span class="lbl">O'qish vaqti</span>
                  <div class="stepper mt-1.5 w-full justify-between">
                    <button type="button" aria-label="Kamaytirish" @click="form.minutes = Math.max(1, form.minutes - 1)">−</button>
                    <b class="min-n tabular-nums">{{ form.minutes }}<small> daq</small></b>
                    <button type="button" aria-label="Ko'paytirish" @click="form.minutes = Math.min(60, form.minutes + 1)">+</button>
                  </div>
                  <button type="button" class="mini mt-1.5" @click="estimate"><UIcon name="i-lucide-timer" class="size-3.5" />Matndan hisoblash</button>
                </div>
              </div>

              <div class="mt-6" data-in>
                <span class="lbl">Nashr</span>
                <div class="seg seg-3 mt-1.5">
                  <button type="button" :class="{ on: form.mode === 'draft' }" @click="form.mode = 'draft'"><UIcon name="i-lucide-file-pen-line" class="size-4" />Qoralama</button>
                  <button type="button" :class="{ on: form.mode === 'now' }" @click="form.mode = 'now'"><UIcon name="i-lucide-send" class="size-4" />Hozir nashr</button>
                  <button type="button" :class="{ on: form.mode === 'date' }" @click="form.mode = 'date'"><UIcon name="i-lucide-calendar-clock" class="size-4" />Vaqtini belgilash</button>
                </div>
                <Transition name="err"><input v-if="form.mode === 'date'" v-model="form.date" type="datetime-local" class="inp mt-2 max-w-64" /></Transition>
              </div>

              <details class="mt-5 text-sm" data-in>
                <summary class="cursor-pointer text-ink/50">Havola (ixtiyoriy)</summary>
                <input v-model="form.slug" class="inp mt-2" placeholder="Bo'sh qolsa sarlavhadan yasaladi, masalan: toshkent-oshi" />
              </details>

              <div class="mt-7 flex items-center gap-3" data-in>
                <button type="button" class="save" :class="saving" :disabled="saving !== 'idle'" @click="savePost">
                  <span v-if="saving === 'idle'" class="flex items-center gap-2"><UIcon name="i-lucide-check" class="size-4" />{{ form.id ? 'Saqlash' : form.mode === 'draft' ? 'Qoralamani saqlash' : 'Nashr qilish' }} <kbd>⌘S</kbd></span>
                  <span v-else-if="saving === 'saving'" class="spin" />
                  <svg v-else viewBox="0 0 24 24" class="tick-i"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </button>
                <span class="flex-1 text-xs" :class="problem ? 'text-wine' : 'text-ink/40'">{{ problem || (dirty ? "Saqlanmagan o'zgarishlar bor" : 'Hammasi saqlangan') }}</span>
                <button v-if="form.id" type="button" class="hold" :class="{ 'is-deep': holdP > 0.35 }" :style="{ '--p': holdP }" @pointerdown="holdStart" @pointerup="holdEnd" @pointerleave="holdEnd">
                  <span class="hold-fill" />
                  <span class="relative flex items-center gap-2"><UIcon name="i-lucide-trash-2" class="size-4" />Bosib turing — o'chirish</span>
                </button>
              </div>
            </article>
          </Transition>
        </section>
      </div>

      <!-- ── Oshpazlar so'zi ── -->
      <div v-else class="grid gap-4">
        <div class="flex items-center gap-3">
          <div class="mini-tabs">
            <button v-for="l in LANGS" :key="l.k" type="button" :class="{ on: chefLang === l.k }" @click="chefLang = l.k">{{ l.label }}</button>
          </div>
          <button v-if="chefLang === 'uz-Cyrl'" type="button" class="mini" @click="cyrChefs"><UIcon name="i-lucide-languages" class="size-3.5" />Lotinchadan o'girish</button>
          <span class="flex-1" />
          <span class="text-xs text-ink/45">Saytda chapdagi tartibda, 8 soniyada almashib turadi</span>
        </div>
        <div v-for="(c, i) in chefs" :key="c.key" class="chef" :class="{ off: !c.isActive }" :data-chef="c.key">
          <div class="chef-plate-wrap">
            <img :src="c.imageUrl ?? dishImage(c.dishSlug ?? '')" alt="" class="chef-plate" />
            <span class="chef-n">{{ String(i + 1).padStart(2, '0') }}</span>
          </div>
          <div class="grid min-w-0 flex-1 gap-3">
            <div class="grid grid-cols-[1fr_1fr_12rem] gap-3">
              <label><span class="lbl">Ism *</span><input v-model="c.name" class="inp mt-1.5" placeholder="Oshpaz ismi" maxlength="80" /></label>
              <label><span class="lbl">Lavozim{{ chefLang === 'uz' ? ' *' : '' }}</span><input v-model="c.role[chefLang]" class="inp mt-1.5" :placeholder="chefLang === 'uz' ? 'Masalan: Bosh oshpaz' : c.role.uz" maxlength="400" /></label>
              <label><span class="lbl">Likopcha</span>
                <select class="inp mt-1.5" :value="c.dishSlug ?? ''" @change="chefDish(c, ($event.target as HTMLSelectElement).value)">
                  <option value="">—</option>
                  <option v-for="d in dishes" :key="d.slug" :value="d.slug">{{ d.name }}</option>
                </select>
              </label>
            </div>
            <label><span class="lbl">Iqtibos{{ chefLang === 'uz' ? ' *' : '' }}</span><textarea v-model="c.quote[chefLang]" rows="2" class="inp-l mt-1.5 quote-in" :placeholder="chefLang === 'uz' ? 'Oshpazning o\'z so\'zlari' : c.quote.uz" maxlength="3000" /></label>
          </div>
          <div class="chef-side">
            <button type="button" role="switch" class="sw" :class="{ on: c.isActive }" :aria-checked="c.isActive" aria-label="Saytda ko'rinadi" @click="c.isActive = !c.isActive"><i /></button>
            <span class="flex flex-col gap-1">
              <button type="button" class="ghost-i" aria-label="Yuqoriga" :disabled="i === 0" @click="moveChef(i, -1)"><UIcon name="i-lucide-arrow-up" class="size-4" /></button>
              <button type="button" class="ghost-i" aria-label="Pastga" :disabled="i === chefs.length - 1" @click="moveChef(i, 1)"><UIcon name="i-lucide-arrow-down" class="size-4" /></button>
              <button type="button" class="ghost-i danger" aria-label="O'chirish" @click="dropChef(i)"><UIcon name="i-lucide-trash-2" class="size-4" /></button>
            </span>
          </div>
        </div>
        <p v-if="!chefs.length" class="py-16 text-center text-sm text-ink/45">Hali iqtibos yo'q — "Oshpaz qo'shish" bilan boshlang. Bo'sh bo'lsa saytda bu bo'lim ko'rinmaydi.</p>
      </div>

      <div v-show="view === 'chefs' && (chefChanges > 0 || chefState !== 'idle')" class="dock" :class="chefState">
        <span class="dock-dot" />
        <span class="flex-1 text-sm">
          <template v-if="chefState === 'done'">Saqlandi — blog yangilandi</template>
          <template v-else-if="chefProblem"><span class="text-[#ffb4a2]">{{ chefProblem }}</span></template>
          <template v-else><b class="tabular-nums">{{ chefChanges }}</b> ta o'zgarish saqlanmagan</template>
        </span>
        <button v-if="chefState === 'idle'" type="button" class="dock-ghost" @click="revertChefs">Bekor qilish</button>
        <button type="button" class="dock-save" :disabled="chefState !== 'idle' || !!chefProblem" @click="saveChefs">
          <span v-if="chefState === 'idle'">Saqlash <kbd>⌘S</kbd></span>
          <span v-else-if="chefState === 'saving'" class="spin" />
          <svg v-else viewBox="0 0 24 24" class="tick-i"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </button>
      </div>
    </div>
  </AdminShell>
</template>

<style scoped>
.lbl { display: block; font-size: 0.6rem; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: rgb(42 26 23 / 0.45); }
.lbl em { font-style: normal; color: var(--color-wine); }
.vtabs { position: relative; display: inline-flex; gap: 0.25rem; padding: 0.25rem; border-radius: 9999px; background: rgb(255 255 255 / 0.55); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.vpill { position: absolute; left: 0.25rem; top: 0.25rem; bottom: 0.25rem; border-radius: 9999px; background: var(--color-ink); box-shadow: 0 10px 20px -12px rgb(42 26 23 / 0.8); }
.vtab { position: relative; display: inline-flex; align-items: center; gap: 0.45rem; height: 2.3rem; padding: 0 1rem; border-radius: 9999px; font-size: 0.82rem; color: rgb(42 26 23 / 0.6); transition: color 0.45s; }
.vtab.on { color: var(--color-cream); }
.vtab b { min-width: 1.3rem; padding: 0 0.35rem; border-radius: 9999px; font-size: 0.66rem; background: rgb(42 26 23 / 0.08); transition: background-color 0.45s; }
.vtab.on b { background: rgb(255 255 255 / 0.14); }
.add { display: inline-flex; align-items: center; gap: 0.55rem; height: 2.4rem; padding: 0 1.1rem 0 0.35rem; border-radius: 9999px; font-size: 0.82rem; font-weight: 600; color: var(--color-cream); background: var(--color-ink); transition: scale 0.4s var(--ease-out-expo), box-shadow 0.4s; }
.add:hover { box-shadow: 0 14px 26px -14px rgb(42 26 23 / 0.8); }
.add:active { scale: 0.96; }
.add-plus { display: grid; place-items: center; width: 1.75rem; height: 1.75rem; border-radius: 9999px; color: var(--color-ink); background: var(--color-gold); transition: rotate 0.6s var(--ease-out-expo); }
.add:hover .add-plus { rotate: -18deg; }

/* mundarija */
.toc { position: sticky; top: 1rem; max-height: calc(100vh - 9rem); overflow-y: auto; padding: 0.9rem; border-radius: 1.7rem; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.fchip { display: inline-flex; align-items: center; gap: 0.35rem; height: 1.85rem; padding: 0 0.7rem; border-radius: 9999px; font-size: 0.72rem; color: rgb(42 26 23 / 0.6); transition: background-color 0.35s, color 0.35s; }
.fchip:hover { background: rgb(42 26 23 / 0.05); }
.fchip.on { color: var(--color-ink); background: #fff; box-shadow: 0 6px 14px -10px rgb(42 26 23 / 0.6); }
.fchip b { font-size: 0.66rem; opacity: 0.55; }
.fchip i, .row-meta i { width: 0.45rem; height: 0.45rem; border-radius: 9999px; display: inline-block; }
.st-live i, i.st-live { background: #3d7d4a; }
.st-planned i, i.st-planned { background: var(--color-gold); }
.st-draft i, i.st-draft { background: rgb(42 26 23 / 0.3); }
.row { display: flex; align-items: center; gap: 0.8rem; width: 100%; padding: 0.55rem 0.7rem 0.55rem 0.55rem; border-radius: 1.1rem; transition: background-color 0.35s, box-shadow 0.35s; }
.row:hover { background: rgb(255 255 255 / 0.7); }
.row.on { background: #fff; box-shadow: 0 12px 24px -16px rgb(42 26 23 / 0.6), inset 3px 0 0 var(--color-gold); }
.row-plate { width: 3.3rem; height: 3.3rem; flex-shrink: 0; object-fit: cover; border-radius: 9999px; box-shadow: 0 6px 12px -6px rgb(42 26 23 / 0.6); transition: rotate 0.9s var(--ease-out-expo); }
.row:hover .row-plate { rotate: 35deg; }
.row-meta { display: flex; align-items: center; gap: 0.35rem; font-size: 0.62rem; letter-spacing: 0.08em; text-transform: uppercase; color: rgb(42 26 23 / 0.5); }
.row-t { display: -webkit-box; margin-top: 0.15rem; overflow: hidden; font-family: var(--font-serif); font-size: 1.02rem; font-weight: 400; line-height: 1.2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.row-c { display: block; margin-top: 0.15rem; font-size: 0.7rem; color: rgb(42 26 23 / 0.45); }
.rows-move { transition: transform 0.6s var(--ease-out-expo); }
.rows-enter-active { transition: opacity 0.5s, translate 0.6s var(--ease-out-expo); }
.rows-enter-from { opacity: 0; translate: -20px 0; }

/* muharrir varag'i */
.sheet { position: relative; padding: 1.8rem 2rem 2rem; border-radius: 2rem; background: linear-gradient(180deg, #fffdf9, #fbf6ee); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.95), 0 40px 70px -40px rgb(42 26 23 / 0.55); }
.sheet::before { content: ''; position: absolute; inset: 0.6rem 0.6rem auto auto; width: 5rem; height: 5rem; border-radius: 9999px; background: radial-gradient(circle, rgb(200 155 90 / 0.18), transparent 70%); pointer-events: none; }
.sheet.empty { display: grid; justify-items: center; padding: 6rem 2rem; text-align: center; }
.empty-ic { display: grid; place-items: center; width: 4rem; height: 4rem; border-radius: 9999px; color: var(--color-wine); background: rgb(106 26 28 / 0.08); animation: bob 2.6s ease-in-out infinite; }
@keyframes bob { 50% { translate: 0 -6px; rotate: -6deg; } }
.cover-slot { position: relative; display: grid; place-items: center; width: 13rem; aspect-ratio: 1; border-radius: 9999px; background: radial-gradient(circle, rgb(42 26 23 / 0.04), rgb(42 26 23 / 0.09)); box-shadow: inset 0 0 0 2px rgb(42 26 23 / 0.06); }
.cover-plate { width: 100%; height: 100%; object-fit: cover; border-radius: 9999px; filter: drop-shadow(0 22px 26px rgb(42 26 23 / 0.35)); }
.cover-hint { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.35rem; border-radius: 9999px; font-size: 0.75rem; color: var(--color-cream); background: rgb(30 14 12 / 0.55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); opacity: 0; transition: opacity 0.4s; }
.cover-slot:hover .cover-hint, .cover-slot.busy .cover-hint, .cover-slot:focus-visible .cover-hint { opacity: 1; }
.pv { position: relative; overflow: hidden; padding: 1.1rem 1.2rem 1.2rem 7.2rem; min-height: 8.4rem; border-radius: 1.4rem; background: var(--color-cream); box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.06); }
.pv-plate { position: absolute; left: -1.6rem; top: 50%; width: 8rem; height: 8rem; translate: 0 -50%; border-radius: 9999px; object-fit: cover; filter: drop-shadow(0 12px 16px rgb(42 26 23 / 0.35)); animation: spin 40s linear infinite; }
.pv-meta { display: flex; align-items: center; gap: 0.5rem; font-size: 0.66rem; color: rgb(42 26 23 / 0.5); }
.pv-chip { padding: 0.15rem 0.55rem; border-radius: 9999px; font-size: 0.6rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-cream); background: var(--color-wine); }
.pv-t { display: block; margin-top: 0.5rem; font-family: var(--font-serif); font-size: 1.35rem; font-weight: 400; line-height: 1.15; }
.pv-x { display: -webkit-box; margin-top: 0.35rem; overflow: hidden; font-size: 0.8rem; color: rgb(42 26 23 / 0.6); -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem; padding: 0.25rem; border-radius: 1rem; background: rgb(42 26 23 / 0.06); }
.seg button { display: flex; align-items: center; justify-content: center; gap: 0.45rem; height: 2.4rem; padding: 0 0.8rem; border-radius: 0.8rem; font-size: 0.8rem; color: rgb(42 26 23 / 0.6); transition: background-color 0.4s, color 0.4s, box-shadow 0.4s; }
.seg-cat { min-width: 25rem; }
.seg button { white-space: nowrap; }
.seg button.on { color: var(--color-ink); background: #fff; box-shadow: 0 6px 14px -8px rgb(42 26 23 / 0.6); }
.mini-tabs { display: flex; gap: 0.2rem; padding: 0.2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.mini-tabs button { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.75rem; border-radius: 9999px; font-size: 0.72rem; color: rgb(42 26 23 / 0.55); transition: background-color 0.35s, color 0.35s; }
.mini-tabs button i { width: 0.35rem; height: 0.35rem; border-radius: 9999px; background: rgb(42 26 23 / 0.2); transition: background-color 0.35s; }
.mini-tabs button i.ok { background: #3d7d4a; }
.mini-tabs button.on { color: var(--color-cream); background: var(--color-ink); }
.mini { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.3rem 0.65rem; border-radius: 9999px; font-size: 0.7rem; color: #6b4a16; background: rgb(200 155 90 / 0.18); transition: background-color 0.3s; }
.mini:hover { background: rgb(200 155 90 / 0.3); }
.inp { width: 100%; height: 2.5rem; padding: 0 0.8rem; border-radius: 0.8rem; font-size: 0.88rem; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); outline: none; transition: box-shadow 0.3s; }
.inp:focus, .inp-l:focus { box-shadow: inset 0 0 0 1.5px var(--color-gold), 0 0 0 4px rgb(200 155 90 / 0.15); }
.inp-l { display: block; width: 100%; margin-top: 0.4rem; padding: 0.7rem 0.9rem; border-radius: 0.9rem; font-size: 0.95rem; line-height: 1.6; background: #fff; box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.08); outline: none; resize: vertical; transition: box-shadow 0.3s; }
.title-in { font-family: var(--font-serif); font-size: 1.5rem; line-height: 1.2; }
.para { position: relative; display: grid; grid-template-columns: 1.6rem 1fr auto; gap: 0.6rem; align-items: start; overflow: hidden; }
.para-n { margin-top: 1rem; font-family: var(--font-serif); font-size: 0.95rem; color: rgb(42 26 23 / 0.35); text-align: right; }
.para .inp-l { margin-top: 0; }
.para:first-child .inp-l::first-letter { font-family: var(--font-serif); font-size: 1.6em; color: var(--color-wine); }
.para-tools { display: flex; flex-direction: column; gap: 0.15rem; padding-top: 0.3rem; opacity: 0.3; transition: opacity 0.3s; }
.para:hover .para-tools, .para:focus-within .para-tools { opacity: 1; }
.para-tools button { display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 0.5rem; color: rgb(42 26 23 / 0.6); transition: background-color 0.3s; }
.para-tools button:hover:not(:disabled) { background: rgb(42 26 23 / 0.07); }
.para-tools button:disabled { opacity: 0.25; }
.para-add { position: absolute; left: 2.2rem; bottom: -0.1rem; display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 9999px; color: var(--color-cream); background: var(--color-gold); opacity: 0; scale: 0.6; transition: opacity 0.3s, scale 0.4s var(--ease-out-expo); z-index: 2; }
.para:hover .para-add, .para:focus-within .para-add { opacity: 1; scale: 1; }
.para { padding-bottom: 0.6rem; }
.stepper { display: flex; align-items: center; gap: 0.2rem; padding: 0.2rem; border-radius: 9999px; background: rgb(42 26 23 / 0.06); }
.stepper button { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 9999px; font-size: 1.05rem; transition: background-color 0.3s; }
.stepper button:hover { background: #fff; }
.stepper b { font-family: var(--font-serif); font-size: 1.25rem; font-weight: 400; }
.stepper small { font-family: var(--font-sans); font-size: 0.65rem; color: rgb(42 26 23 / 0.5); }
.save { display: grid; place-items: center; min-width: 11rem; height: 3rem; padding: 0 1.4rem; border-radius: 9999px; font-size: 0.85rem; font-weight: 600; color: var(--color-cream); background: var(--color-ink); transition: background-color 0.4s, scale 0.4s var(--ease-out-expo), box-shadow 0.4s; }
.save:hover:not(:disabled) { box-shadow: 0 16px 30px -16px rgb(42 26 23 / 0.9); }
.save:active:not(:disabled) { scale: 0.96; }
.save.done { background: #3d7d4a; }
.save kbd { padding: 0.05rem 0.35rem; border-radius: 0.3rem; font-family: var(--font-sans); font-size: 0.6rem; background: rgb(255 255 255 / 0.14); }
.save .spin { border-color: rgb(255 255 255 / 0.25); border-top-color: #fff; }
.hold { --p: 0; position: relative; height: 3rem; padding: 0 1.1rem; overflow: hidden; border-radius: 9999px; font-size: 0.78rem; color: #a23a22; background: rgb(162 58 34 / 0.08); user-select: none; }
.hold-fill { position: absolute; inset: 0; background: #a23a22; transform: scaleX(var(--p)); transform-origin: left; }
.hold.is-deep > span:last-child { color: var(--color-cream); }

/* oshpazlar */
.chef { display: flex; align-items: flex-start; gap: 1.4rem; padding: 1.2rem 1.3rem 1.2rem 1.2rem; border-radius: 1.7rem; background: linear-gradient(180deg, rgb(255 255 255 / 0.78), rgb(255 255 255 / 0.5)); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9), 0 24px 40px -30px rgb(42 26 23 / 0.5); transition: opacity 0.4s; }
.chef.off { opacity: 0.55; }
.chef-plate-wrap { position: relative; flex-shrink: 0; }
.chef-plate { width: 7rem; height: 7rem; border-radius: 9999px; object-fit: cover; filter: drop-shadow(0 14px 18px rgb(42 26 23 / 0.35)); transition: rotate 1.2s var(--ease-out-expo); }
.chef:hover .chef-plate { rotate: 50deg; }
.chef-n { position: absolute; left: -0.3rem; top: -0.3rem; display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 9999px; font-family: var(--font-serif); font-size: 0.85rem; color: var(--color-cream); background: var(--color-wine); }
.quote-in { font-family: var(--font-serif); font-size: 1.1rem; font-style: italic; }
.chef-side { display: flex; flex-direction: column; align-items: center; gap: 0.6rem; }
.ghost-i { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 0.65rem; color: rgb(42 26 23 / 0.5); transition: background-color 0.3s, color 0.3s; }
.ghost-i:hover:not(:disabled) { color: var(--color-ink); background: rgb(42 26 23 / 0.07); }
.ghost-i:disabled { opacity: 0.25; }
.ghost-i.danger:hover { color: #a23a22; background: rgb(162 58 34 / 0.1); }
.sw { position: relative; width: 2.7rem; height: 1.6rem; flex-shrink: 0; border-radius: 9999px; background: rgb(42 26 23 / 0.15); transition: background-color 0.4s; }
.sw i { position: absolute; top: 0.15rem; left: 0.15rem; width: 1.3rem; height: 1.3rem; border-radius: 9999px; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / 0.2); transition: translate 0.5s var(--ease-out-expo), width 0.25s; }
.sw:active i { width: 1.55rem; }
.sw.on { background: #3d7d4a; }
.sw.on i { translate: 1.1rem 0; }

.swap-enter-active, .swap-leave-active { transition: opacity 0.3s, translate 0.45s var(--ease-out-expo); }
.swap-enter-from { opacity: 0; translate: 0 14px; }
.swap-leave-to { opacity: 0; translate: 0 -14px; }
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
@media (prefers-reduced-motion: reduce) { .dock-dot, .skel, .empty-ic, .pv-plate { animation: none; } }
</style>
