<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';
import { blankDetail, type ShowcaseDetail } from '@ratatouille/shared';

/**
 * "Bugun stolimizda" — taom vitrinasi.
 * Chapda likopcha (taom almashganda aylanib chiqib ketadi, yangisi yoy bo'ylab dumalab keladi),
 * o'rtada nom (ikki qator: ingichka va qalin, "yozilib" ochiladi), o'ngda shisha karta
 * (Umumiy / Tarkibi / Ozuqaviy, baho, layk, miqdor, savat), pastda taomlar karuseli.
 * Fonda rangli halqa aylanadi, osma chiroq har almashishda mayin tebranadi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const content = useContent();
const FALLBACK = blankDetail();
const cart = useCart();
const cartPulse = useCartPulse();

interface Dish {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  price: number;
  available: boolean;
  imageUrl: string | null;
  sc: ShowcaseDetail;
  rank: number;
}

/** Restoran egasi admin panelda tanlagan taomlar, o'sha tartibda (menyuda yo'qlari tushib qoladi). */
const dishes = computed<Dish[]>(() => {
  const all = new Map(
    (menu.value ?? []).flatMap((c) =>
      c.items.map((i) => [i.slug, {
        id: i.id,
        slug: i.slug,
        name: pickText(i.name, lang.value),
        category: pickText(c.name, lang.value),
        description: i.description ? pickText(i.description, lang.value) : '',
        price: i.price,
        available: i.isAvailable,
        imageUrl: i.imageUrl,
        sc: content.value.highlights.details[i.slug] ?? FALLBACK,
        rank: 0,
      }] as const),
    ),
  );
  return content.value.highlights.slugs
    .map((s) => all.get(s))
    .filter((d): d is NonNullable<typeof d> => !!d)
    .map((d, n) => ({ ...d, rank: n + 1 }));
});

/** active — tanlangan taom; shown — ekranda ko'rinib turgani (almashish animatsiyasi o'rtasida yangilanadi). */
const active = ref(0);
const shown = ref(0);
const dish = computed(() => dishes.value[shown.value]);
const tab = ref<'overview' | 'ingredients' | 'nutrition'>('overview');
/** Admin to'ldirmagan bo'limlar (tarkib, ozuqaviy qiymat) ko'rsatilmaydi. */
const tabs = computed(() => {
  const sc = dish.value?.sc;
  return (['overview', 'ingredients', 'nutrition'] as const).filter((k) => k === 'overview' || (k === 'ingredients' ? !!sc?.ingredients.length : !!sc?.kcal));
});
watch(tabs, (list) => {
  if (!list.includes(tab.value)) tab.value = 'overview';
});
const qty = ref(1);
const justAdded = ref(false);
const autoplay = ref(true);

// ── Layk / dizlayk (brauzerda eslab qolinadi) ───────────────────────
const votes = ref<Record<string, 1 | -1>>({});

const root = ref<HTMLElement>();
const tabsEl = ref<HTMLElement>();
const thumbsEl = ref<HTMLElement>();
let ctx: gsap.Context | undefined;
let motion: ReturnType<typeof useMotion> | undefined;
let busy = false;
let queued: number | null = null;
let timer: gsap.core.Tween | undefined;
let inView = false;
let hovering = false;
let entered = false;

const AUTO = 7; // soniya
const price = computed(() => (dish.value ? formatPrice(dish.value.price * qty.value, lang.value) : ''));

const q = (s: string) => root.value?.querySelectorAll<HTMLElement>(s) ?? [];
const q1 = (s: string) => root.value?.querySelector<HTMLElement>(s) ?? null;

// ── Indikatorlar (FLIP: pill/tab chizig'i nishon ostiga suriladi) ────
function moveThumbPill(instant = false) {
  const list = thumbsEl.value;
  const btn = list?.querySelector<HTMLElement>(`[data-i="${active.value}"]`);
  const pill = q1('.thumb-pill');
  if (!list || !btn || !pill || !motion) return;
  const to = { x: btn.offsetLeft, width: btn.offsetWidth, height: btn.offsetHeight, y: btn.offsetTop };
  if (instant) motion.gsap.set(pill, to);
  else motion.gsap.to(pill, { ...to, duration: 0.75, ease: 'expo.out', overwrite: true });
  // tanlangan rasm ko'rinib tursin (telefonda gorizontal scroll)
  const left = btn.offsetLeft - list.clientWidth / 2 + btn.offsetWidth / 2;
  list.scrollTo({ left, behavior: instant ? 'auto' : 'smooth' });
}

function moveTabLine(instant = false) {
  const b = tabsEl.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`);
  const line = q1('.tab-line');
  if (!b || !line || !motion) return;
  const to = { x: b.offsetLeft, width: b.offsetWidth };
  if (instant) motion.gsap.set(line, to);
  else motion.gsap.to(line, { ...to, duration: 0.6, ease: 'expo.out', overwrite: true });
}

// ── Avtomatik almashish (aktiv rasm atrofida progress halqasi) ───────
function restartTimer() {
  timer?.kill();
  const ring = q1(`[data-i="${active.value}"] .thumb-progress`);
  q('.thumb-progress').forEach((r) => (r.style.strokeDashoffset = '1'));
  if (!motion || !ring || motion.reduced || dishes.value.length < 2) return;
  timer = motion.gsap.fromTo(ring, { strokeDashoffset: 1 }, {
    strokeDashoffset: 0, duration: AUTO, ease: 'none',
    onComplete: () => go(active.value + 1, 1),
  });
  syncTimer();
}
function syncTimer() {
  if (!timer) return;
  if (autoplay.value && inView && !hovering && !document.hidden) timer.resume();
  else timer.pause();
}

// ── Taom almashishi ─────────────────────────────────────────────────
function go(index: number, dir?: number) {
  const n = dishes.value.length;
  if (!n) return;
  const next = ((index % n) + n) % n;
  if (next === active.value && !busy) return;
  if (busy) {
    queued = next;
    return;
  }
  const d = dir ?? (next > active.value ? 1 : -1);
  active.value = next;
  qty.value = 1;
  moveThumbPill();
  if (!motion || motion.reduced || !entered) {
    motion?.gsap.set(q('.plate'), { autoAlpha: 0 });
    motion?.gsap.set(q1(`.plate[data-p="${next}"]`), { autoAlpha: 1, xPercent: 0, yPercent: 0, rotate: 0, scale: 1 });
    shown.value = next;
    nextTick(() => { moveTabLine(true); restartTimer(); });
    return;
  }
  transition(d);
}

function transition(dir: number) {
  const { gsap } = motion!;
  busy = true;
  const oldPlate = q1(`.plate[data-p="${shown.value}"]`);
  const newPlate = q1(`.plate[data-p="${active.value}"]`);
  const sc = dishes.value[active.value]!.sc;
  const tl = gsap.timeline({ defaults: { ease: 'power3.inOut' } });

  // 1) "uzatish": avval eski likopcha joyidan ko'chadi, u yo'lning bir qismini bosib o'tgach yangisi
  //    yuqoridan tushadi. Ikkalasi bir lahza birga ko'rinadi, lekin yangisi eskisi ketmasdan markazga kirmaydi.
  if (oldPlate) {
    tl.set(oldPlate, { zIndex: 1 }, 0)
      .to(oldPlate, { xPercent: -42 * dir, yPercent: 70, rotate: -70 * dir, scale: 0.88, duration: 1.0, ease: 'power3.inOut' }, 0)
      .to(oldPlate, { autoAlpha: 0, filter: 'blur(6px)', duration: 0.5, ease: 'power1.in' }, 0.4)
      .set(oldPlate, { zIndex: 0, filter: 'none' });
  }
  if (newPlate) {
    tl.set(newPlate, { zIndex: 2 }, 0)
      .fromTo(newPlate, { autoAlpha: 0, xPercent: 34 * dir, yPercent: -70, rotate: 80 * dir, scale: 0.9, filter: 'blur(6px)' }, { autoAlpha: 1, filter: 'blur(0px)', duration: 0.5, ease: 'power1.out' }, 0.3)
      .to(newPlate, { xPercent: 0, yPercent: 0, rotate: 0, scale: 1, duration: 1.1, ease: 'power3.out', clearProps: 'filter' }, 0.3)
      .fromTo(q('.plate-shadow'), { opacity: 0.35, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.9, ease: 'power3.out' }, 0.6);
  }
  tl.to(q('.ttl-1'), { '--p': 0, duration: 0.32, ease: 'power2.in' }, 0)
    .to(q('.ttl-2'), { '--p': 0, duration: 0.36, ease: 'power2.in' }, 0.03)
    .to(q('.rank'), { y: -10, opacity: 0, filter: 'blur(4px)', duration: 0.26, ease: 'power2.in' }, 0)
    .to(q('.swap-out'), { y: -8, opacity: 0, filter: 'blur(6px)', stagger: 0.02, duration: 0.26, ease: 'power2.in' }, 0)
    .to(q('.rate-num'), { yPercent: -110, duration: 0.3, ease: 'power2.in' }, 0)
    // fon halqasi buriladi va rangi o'zgaradi, chiroq tebranadi
    .to(q('.halo'), { rotate: `+=${80 * dir}`, duration: 1.3, ease: 'power3.inOut' }, 0)
    .to(q('.halo circle'), { stroke: sc.ring, duration: 1.1 }, 0.1)
    .to(q('.rate-badge'), { backgroundColor: sc.accent, duration: 0.8 }, 0.2)
    .to(q('.lamp'), {
      keyframes: [{ rotate: 3.2 * dir, duration: 0.5, ease: 'sine.out' }, { rotate: -1.8 * dir, duration: 0.9, ease: 'sine.inOut' }, { rotate: 0.7 * dir, duration: 0.8, ease: 'sine.inOut' }, { rotate: 0, duration: 0.9, ease: 'sine.inOut' }],
    }, 0)
    .add(() => {
      shown.value = active.value;
    }, 0.48);

  // 3) yangi matn: 1-qator o'ngdan chapga, 2-qator chapdan o'ngga "yoziladi"
  tl.add(() => {
    nextTick(() => {
      const t2 = gsap.timeline();
      t2.fromTo(q('.rank'), { y: 10, opacity: 0, filter: 'blur(4px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' }, 0)
        .fromTo(q('.ttl-1'), { '--p': 0 }, { '--p': 1, duration: 0.75, ease: 'power3.out' }, 0.05)
        .fromTo(q('.ttl-2'), { '--p': 0 }, { '--p': 1, duration: 0.85, ease: 'power3.out' }, 0.2)
        .fromTo(q('.rate-num'), { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.1)
        .fromTo(q('.swap-out'), { y: 12, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 0.8, ease: 'expo.out' }, 0.15)
        .fromTo(q('.panel-item'), { y: 10, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.04, duration: 0.6, ease: 'expo.out' }, 0.25)
        .add(animatePanelValues, 0.3);
      countUp(q1('.rate-val'), dishes.value[shown.value]!.rank);
      moveTabLine(true);
    });
  }, 0.5);
  // keyingi bosish faqat ikkala likopcha joyiga tushgach bajariladi — o'rtada uzilmaydi
  tl.eventCallback('onComplete', () => {
    busy = false;
    restartTimer();
    if (queued !== null) {
      const qd = queued;
      queued = null;
      go(qd);
    }
  });
}

function countUp(el: HTMLElement | null, to: number, decimals = 0) {
  if (!el || !motion) return;
  const o = { v: Math.max(0, to - (decimals ? 0.6 : to * 0.35)) };
  motion.gsap.to(o, { v: to, duration: 0.9, ease: 'expo.out', onUpdate: () => { el.textContent = o.v.toFixed(decimals); } });
}

/** Ozuqaviy panel: chiziqlar o'sadi, raqamlar sanaladi. */
function animatePanelValues() {
  if (!motion) return;
  const { gsap } = motion;
  q('.bar-fill').forEach((b, i) => gsap.fromTo(b, { scaleX: 0 }, { scaleX: Number(b.dataset.v), duration: 1.1, delay: i * 0.08, ease: 'expo.out' }));
  q('[data-count]').forEach((el) => countUp(el, Number(el.dataset.count)));
}

// ── Tab almashishi: chiziq suriladi, kontent xiralikdan chiqadi ───────
async function setTab(next: typeof tab.value) {
  if (next === tab.value) return;
  const { gsap } = motion ?? useMotion();
  await gsap.to(q('.panel'), { opacity: 0, y: -6, filter: 'blur(6px)', duration: 0.22, ease: 'power2.in' });
  tab.value = next;
  moveTabLine();
  await nextTick();
  gsap.fromTo(q('.panel'), { opacity: 0, y: 10, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' });
  gsap.fromTo(q('.panel-item'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.045, duration: 0.65, ease: 'expo.out' });
  animatePanelValues();
}

function showIngredients() {
  setTab(tabs.value.includes('ingredients') ? 'ingredients' : 'overview');
  motion?.gsap.fromTo(q('.info-card'), { scale: 1 }, { keyframes: [{ scale: 1.025, duration: 0.18, ease: 'power2.out' }, { scale: 1, duration: 0.6, ease: 'expo.out' }] });
}

// ── Layk: ikonka "otilib" chiqadi, atrofga zarrachalar sochiladi ──────
function vote(v: 1 | -1, e: MouseEvent) {
  const d = dish.value;
  if (!d) return;
  const cur = votes.value[d.slug];
  const next = { ...votes.value };
  if (cur === v) delete next[d.slug];
  else next[d.slug] = v;
  votes.value = next;
  localStorage.setItem('ratatouille-votes', JSON.stringify(next));
  if (!motion || motion.reduced) return;
  const { gsap } = motion;
  const btn = e.currentTarget as HTMLElement;
  const icon = btn.querySelector('.vote-ico');
  if (v === 1 && next[d.slug] === 1) {
    gsap.fromTo(icon, { scale: 0.6, rotate: -18 }, { scale: 1, rotate: 0, duration: 0.7, ease: 'back.out(3)' });
    for (let k = 0; k < 7; k++) {
      const p = document.createElement('span');
      p.className = 'burst';
      p.style.background = d.sc.accent;
      btn.appendChild(p);
      const a = (k / 7) * Math.PI * 2;
      gsap.fromTo(p, { x: 0, y: 0, scale: 1, opacity: 1 }, { x: Math.cos(a) * 26, y: Math.sin(a) * 26, scale: 0, opacity: 0, duration: 0.7, ease: 'expo.out', onComplete: () => p.remove() });
    }
  } else {
    gsap.fromTo(icon, { rotate: 0 }, { keyframes: [{ rotate: v === -1 ? 14 : -10, duration: 0.12 }, { rotate: v === -1 ? -10 : 6, duration: 0.14 }, { rotate: 0, duration: 0.4, ease: 'expo.out' }] });
  }
}

function step(delta: number, e: MouseEvent) {
  const nq = Math.min(20, Math.max(1, qty.value + delta));
  if (nq === qty.value) {
    motion?.gsap.fromTo(q('.qty-box'), { x: 0 }, { keyframes: [{ x: delta * 4, duration: 0.08 }, { x: -delta * 3, duration: 0.1 }, { x: 0, duration: 0.3, ease: 'expo.out' }] });
    return;
  }
  qty.value = nq;
  if (!motion) return;
  motion.gsap.fromTo(q('.qty-num'), { yPercent: delta * 70, opacity: 0, filter: 'blur(3px)' }, { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 0.45, ease: 'expo.out' });
  motion.gsap.fromTo(e.currentTarget as HTMLElement, { scale: 0.82 }, { scale: 1, duration: 0.5, ease: 'expo.out' });
}

// ── Savatga: likopcha nusxasi yoy bo'ylab savat belgisiga uchadi ──────
function addToCart() {
  const d = dish.value;
  if (!d || !d.available || justAdded.value) return;
  cart.add({ id: d.id, slug: d.slug, price: d.price }, qty.value);
  justAdded.value = true;
  setTimeout(() => {
    justAdded.value = false;
    qty.value = 1;
  }, 1800);
  const target = document.querySelector<HTMLElement>('[data-cart-target]');
  const src = q1(`.plate[data-p="${shown.value}"] img`);
  if (!motion || motion.reduced || !target || !src) {
    cartPulse.value++;
    return;
  }
  const { gsap } = motion;
  const a = src.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const fly = document.createElement('img');
  fly.src = dishImage(d.slug, true, d.imageUrl);
  fly.className = 'fly-plate';
  Object.assign(fly.style, { left: `${a.left + a.width / 2 - 40}px`, top: `${a.top + a.height / 2 - 40}px` });
  document.body.appendChild(fly);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  gsap.timeline({ onComplete: () => { fly.remove(); cartPulse.value++; } })
    .fromTo(fly, { scale: 2.6, opacity: 0 }, { scale: 1.6, opacity: 1, duration: 0.25, ease: 'power2.out' })
    .to(fly, { x: dx, duration: 0.85, ease: 'power1.inOut' }, 0.2)
    .to(fly, { y: dy, duration: 0.85, ease: 'back.in(1.4)' }, 0.2)
    .to(fly, { scale: 0.3, rotate: 320, duration: 0.85, ease: 'power2.in' }, 0.2);
}

// ── 3D: likopcha, karta va chiroq sichqonchaga javob beradi ──────────
let tilt: ((nx: number, ny: number) => void) | undefined;
function onMove(e: PointerEvent) {
  if (!tilt || e.pointerType === 'touch') return;
  const r = root.value!.getBoundingClientRect();
  tilt((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
}
function onLeave() {
  hovering = false;
  syncTimer();
  tilt?.(0, 0);
}

// ── Svayp (telefon) ─────────────────────────────────────────────────
let sx = 0;
let sy = 0;
function onDown(e: PointerEvent) {
  sx = e.clientX;
  sy = e.clientY;
}
function onUp(e: PointerEvent) {
  const dx = e.clientX - sx;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - sy)) go(active.value + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') go(active.value + 1, 1);
  else if (e.key === 'ArrowLeft') go(active.value - 1, -1);
}

function toggleAuto() {
  autoplay.value = !autoplay.value;
  syncTimer();
}

// ── Sahnaga kirish (scroll orqali, bir marta) ────────────────────────
function entrance() {
  const { gsap } = motion!;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: () => { entered = true; restartTimer(); } });
  const plate = q1(`.plate[data-p="${shown.value}"]`);
  tl.set(q('.stage [data-reveal]'), { opacity: 1 })
    .fromTo(q('.wall'), { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1, duration: 1.6 }, 0)
    .fromTo(q('.halo circle'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.2, ease: 'power3.inOut' }, 0.1)
    .fromTo(q('.halo'), { rotate: -40 }, { rotate: 0, duration: 2.4, ease: 'power3.out' }, 0.1)
    // chiroq shiftdan tushadi va to'xtaguncha mayin tebranadi (mayatnik)
    .fromTo(q('.lamp'), { yPercent: -120 }, { yPercent: 0, duration: 1.4, ease: 'power3.out' }, 0.2)
    .to(q('.lamp'), { keyframes: [{ rotate: 4, duration: 0.6, ease: 'sine.out' }, { rotate: -2.4, duration: 1, ease: 'sine.inOut' }, { rotate: 1, duration: 0.9, ease: 'sine.inOut' }, { rotate: 0, duration: 1, ease: 'sine.inOut' }] }, 0.6)
    .fromTo(q('.lamp-glow'), { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'power2.inOut', repeat: 1, yoyo: false }, 1.2);
  if (plate) {
    tl.fromTo(plate, { autoAlpha: 1, xPercent: 140, yPercent: -40, rotate: 260, scale: 0.8, filter: 'blur(10px)' }, { xPercent: 0, yPercent: 0, rotate: 0, scale: 1, filter: 'blur(0px)', duration: 1.8, clearProps: 'filter' }, 0.35)
      .fromTo(q('.plate-shadow'), { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 1.4 }, 0.8);
  }
  tl.fromTo(q('.rank'), { y: 14, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.9 }, 0.8)
    .fromTo(q('.ttl-1'), { '--p': 0 }, { '--p': 1, duration: 1.1, ease: 'power3.out' }, 0.9)
    .fromTo(q('.ttl-2'), { '--p': 0 }, { '--p': 1, duration: 1.2, ease: 'power3.out' }, 1.05)
    .fromTo(q('.act'), { y: 18, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.08, duration: 0.9 }, 1.3)
    // karta: orqasidan ikki "arvoh" nusxa ergashadi va unga qo'shilib ketadi
    .fromTo(q('.ghost-a'), { yPercent: 40, opacity: 0.35 }, { yPercent: 0, opacity: 0, duration: 1.3, ease: 'expo.out' }, 0.75)
    .fromTo(q('.ghost-b'), { yPercent: 30, opacity: 0.2 }, { yPercent: 0, opacity: 0, duration: 1.4, ease: 'expo.out' }, 0.85)
    .fromTo(q('.info-card'), { yPercent: 22, opacity: 0, rotateX: 14, filter: 'blur(10px)' }, { yPercent: 0, opacity: 1, rotateX: 0, filter: 'blur(0px)', duration: 1.3, clearProps: 'filter' }, 0.7)
    .fromTo(q('.card-item'), { y: 14, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 0.9 }, 1.05)
    .fromTo(q('.thumb, .nav-arrow'), { y: 30, opacity: 0, scale: 0.85 }, { y: 0, opacity: 1, scale: 1, stagger: 0.05, duration: 1 }, 1.2)
    .fromTo(q('.thumb-pill'), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.9 }, 1.5)
    .fromTo(q('.counter'), { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.9 }, 1.4)
    .add(() => {
      countUp(q1('.rate-val'), dish.value?.rank ?? 1);
      animatePanelValues();
    }, 1.2);
}

onMounted(() => {
  motion = useMotion();
  const { gsap, ScrollTrigger, reduced } = motion;
  try {
    votes.value = JSON.parse(localStorage.getItem('ratatouille-votes') ?? '{}');
  } catch {
    /* buzilgan qiymat */
  }
  ctx = gsap.context(() => {
    gsap.fromTo('.hl-title .split-char', { yPercent: 115, rotateX: -80, opacity: 0 }, {
      yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.025, duration: 1.2,
      scrollTrigger: { trigger: '.hl-title', start: 'top 85%' },
    });
    gsap.fromTo('.hl-fade', { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.1, scrollTrigger: { trigger: '.hl-head', start: 'top 85%' } });

    moveThumbPill(true);
    moveTabLine(true);
    const sc = dish.value?.sc ?? FALLBACK;
    gsap.set('.halo circle', { stroke: sc.ring });
    gsap.set('.rate-badge', { backgroundColor: sc.accent });

    if (reduced) {
      gsap.set('.stage [data-reveal]', { opacity: 1 });
      gsap.set('.wipe', { '--p': 1 });
      entered = true;
    } else {
      ScrollTrigger.create({ trigger: '.stage', start: 'top 72%', once: true, onEnter: entrance });
    }
    ScrollTrigger.create({ trigger: '.stage', start: 'top bottom', end: 'bottom top', onToggle: (s) => { inView = s.isActive; syncTimer(); } });

    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      const o = { duration: 1.2, ease: 'power3.out' };
      const prx = gsap.quickTo('.plate-tilt', 'rotationX', o);
      const pry = gsap.quickTo('.plate-tilt', 'rotationY', o);
      const shx = gsap.quickTo('.plate-shadow', 'x', o);
      const shy = gsap.quickTo('.plate-shadow', 'y', o);
      const cry = gsap.quickTo('.card-tilt', 'rotationY', o);
      const crx = gsap.quickTo('.card-tilt', 'rotationX', o);
      const ringX = gsap.quickTo('.halo-wrap', 'x', { duration: 2, ease: 'power3.out' });
      const ringY = gsap.quickTo('.halo-wrap', 'y', { duration: 2, ease: 'power3.out' });
      tilt = (nx, ny) => {
        prx(-ny * 16); pry(nx * 18);
        shx(-nx * 24); shy(-ny * 18 + 18);
        cry(nx * 5); crx(-ny * 4);
        ringX(nx * -18); ringY(ny * -12);
      };
    }
    // Yumshoq "o'tirish": scroll to'xtaganda sahna ekranga yaqin turgan bo'lsa, u ekranga to'liq moslanadi
    // (faqat kompyuterda; foydalanuvchi o'zi aylantirayotganda hech narsa qilinmaydi).
    if (!reduced && motion?.lenis && window.matchMedia('(min-width: 768px) and (pointer: fine)').matches) {
      motion!.lenis.on('scroll', settleSoon);
    }
    // juda sekin "nafas olish": likopcha o'z o'qi atrofida aylanadi
    if (!reduced) gsap.to('.plate-spin', { rotate: 360, duration: 90, ease: 'none', repeat: -1 });
  }, root.value);

  document.addEventListener('visibilitychange', syncTimer);
  window.addEventListener('resize', onResize);
});

let settleT: ReturnType<typeof setTimeout> | undefined;
let settling = false;
const SETTLE_TOP = 76; // header kapsulasi ostidan joy
function settleSoon() {
  if (settling) return;
  clearTimeout(settleT);
  settleT = setTimeout(() => {
    const st = q1('.stage');
    const lenis = motion?.lenis;
    if (!st || !lenis) return;
    const top = st.getBoundingClientRect().top;
    const delta = top - SETTLE_TOP;
    // allaqachon joyida yoki juda uzoqda bo'lsa — tegmaymiz
    if (Math.abs(delta) < 6 || Math.abs(delta) > window.innerHeight * 0.22) return;
    settling = true;
    lenis.scrollTo(st, { offset: -SETTLE_TOP, duration: 0.9, easing: (t: number) => 1 - Math.pow(1 - t, 4), onComplete: () => { settling = false; } });
    setTimeout(() => { settling = false; }, 1100);
  }, 140);
}

function onResize() {
  moveThumbPill(true);
  moveTabLine(true);
}

watch(() => dishes.value.length, () => nextTick(() => moveThumbPill(true)));

onBeforeUnmount(() => {
  timer?.kill();
  clearTimeout(settleT);
  motion?.lenis?.off('scroll', settleSoon);
  ctx?.revert();
  document.removeEventListener('visibilitychange', syncTimer);
  window.removeEventListener('resize', onResize);
});

const spiceDots = [1, 2, 3];
const nutrition = computed(() => {
  const s = dish.value?.sc ?? FALLBACK;
  const max = Math.max(s.protein, s.fat, s.carbs, 1);
  return [
    { key: 'protein', v: s.protein, r: s.protein / max },
    { key: 'fat', v: s.fat, r: s.fat / max },
    { key: 'carbs', v: s.carbs, r: s.carbs / max },
  ] as const;
});
</script>

<template>
  <section id="menu" ref="root" data-tone="dark" class="hl relative overflow-hidden bg-cream pt-28 text-ink md:pt-40">
    <div class="hl-head mb-12 flex flex-wrap items-end justify-between gap-8 px-6 sm:px-[9vw] md:mb-16">
      <div>
        <p class="hl-fade eyebrow mb-5 opacity-70">{{ t('highlights.eyebrow') }}</p>
        <SplitText tag="h2" chars :text="t('highlights.title')" class="hl-title display text-[clamp(2.4rem,6vw,6rem)]" />
      </div>
      <RButton class="hl-fade" :label="t('highlights.all')" to="/menu" variant="outline-ink" />
    </div>

    <p v-if="!dishes.length" class="px-6 pb-28 font-serif text-xl italic opacity-70 sm:px-[9vw]">{{ t('menu.empty') }}</p>

    <div
      v-else
      class="stage relative mx-3 mb-3 overflow-hidden rounded-[2rem] sm:mx-6 md:mx-[3vw] md:flex md:h-[calc(100svh-6.25rem)] md:max-h-[62rem] md:min-h-[38rem] md:flex-col md:rounded-[2.5rem]"
      tabindex="0"
      role="region"
      :aria-roledescription="'carousel'"
      :aria-label="t('highlights.title')"
      @keydown="onKey"
      @pointermove="onMove"
      @pointerenter="hovering = true; syncTimer()"
      @pointerleave="onLeave"
    >
      <!-- Devor: iliq kulrang, yumshoq yorug'lik va donadorlik -->
      <div class="wall pointer-events-none absolute inset-0" data-reveal />
      <div class="halo-wrap pointer-events-none absolute inset-0">
        <svg class="halo absolute" viewBox="0 0 100 100" aria-hidden="true" data-reveal>
          <circle cx="50" cy="50" r="40" pathLength="1" fill="none" stroke-width="11" stroke-linecap="round" />
        </svg>
      </div>
      <!-- Osma chiroq -->
      <div class="lamp pointer-events-none absolute hidden md:block" aria-hidden="true" data-reveal>
        <span class="lamp-cord" />
        <svg class="lamp-shade" viewBox="0 0 64 92">
          <defs>
            <linearGradient id="shade" x1="0" x2="1">
              <stop offset="0" stop-color="#1b1716" />
              <stop offset="0.42" stop-color="#3a3431" />
              <stop offset="1" stop-color="#0f0c0b" />
            </linearGradient>
          </defs>
          <rect x="29" y="0" width="6" height="12" rx="1.5" fill="#b8925a" />
          <path d="M26 12 h12 c2 18 8 40 22 66 c1 2 0 4 -2 4 H6 c-2 0 -3 -2 -2 -4 C18 52 24 30 26 12z" fill="url(#shade)" />
          <ellipse cx="32" cy="82" rx="26" ry="3.2" fill="#f6dca4" />
        </svg>
        <span class="lamp-glow" />
      </div>

      <div class="relative z-10 grid gap-y-8 px-5 pt-10 pb-6 sm:px-10 md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_20.5rem] md:gap-x-8 md:px-[4vw] md:py-[clamp(1rem,3svh,2.5rem)] lg:gap-x-12" @pointerdown="onDown" @pointerup="onUp">
        <!-- Hisoblagich -->
        <div class="counter absolute top-1/2 left-3 hidden -translate-y-1/2 flex-col items-center gap-3 text-[0.65rem] font-semibold tracking-[0.2em] md:flex" data-reveal>
          <span class="tabular-nums">{{ String(active + 1).padStart(2, '0') }}</span>
          <span class="relative block h-16 w-px bg-ink/15"><span class="absolute inset-x-0 top-0 bg-ink transition-[height] duration-700" :style="{ height: `${((active + 1) / dishes.length) * 100}%` }" /></span>
          <span class="tabular-nums opacity-40">{{ String(dishes.length).padStart(2, '0') }}</span>
        </div>

        <!-- Likopcha -->
        <div class="plate-area relative mx-auto aspect-square w-[min(78vw,26rem)] [perspective:1100px] md:mx-0 md:w-full md:max-w-[min(30rem,52svh)] md:self-center">
          <span class="plate-shadow absolute inset-[6%] rounded-full" />
          <div class="plate-tilt absolute inset-0 [transform-style:preserve-3d]">
            <div
              v-for="(d, i) in dishes"
              :key="d.id"
              class="plate absolute inset-0"
              :data-p="i"
              :data-reveal="i === 0 ? '' : undefined"
            >
              <div class="plate-spin size-full">
                <img :src="dishImage(d.slug, false, d.imageUrl)" :alt="d.name" width="900" height="900" class="size-full select-none" :class="isCutout(d.slug) ? 'object-contain' : 'photo-plate'" draggable="false" :loading="i === 0 ? 'eager' : 'lazy'" />
              </div>
            </div>
          </div>
        </div>

        <!-- Nom va amallar -->
        <div v-if="dish" class="title-area relative self-center text-center md:text-left">
          <p class="rank mb-3 text-[0.7rem] font-semibold tracking-[0.12em] uppercase" data-reveal>{{ t('highlights.rank', { n: dish.rank }) }}</p>
          <h3 class="ttl leading-[0.92]" :aria-label="`${dish.category} — ${dish.name}`">
            <span class="ttl-1 wipe block text-[clamp(1.6rem,3.6vw,3.4rem)] font-extralight tracking-tight uppercase" aria-hidden="true"><span class="caret" />{{ dish.category }}</span>
            <span class="ttl-2 wipe block text-[clamp(2.3rem,4.7vw,4.8rem)] font-black tracking-[-0.03em] uppercase" aria-hidden="true">{{ dish.name }}<span class="caret" /></span>
          </h3>
          <p class="act mt-5 font-serif text-2xl italic tabular-nums" data-reveal>{{ formatPrice(dish.price, lang) }}<span class="ml-2 align-middle font-sans text-xs not-italic opacity-50">/ {{ t('highlights.per') }}</span></p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-[0.8rem] font-medium md:justify-start">
            <button v-show="tabs.includes('ingredients')" type="button" class="act link-act" data-cursor="link" data-reveal @click="showIngredients">
              <span class="link-ico"><UIcon name="i-lucide-leaf" class="size-3.5" /></span>{{ t('highlights.ingredients') }}
            </button>
            <a href="#tables" class="act link-act" data-cursor="link" data-reveal>
              <span class="link-ico"><UIcon name="i-lucide-calendar-check" class="size-3.5" /></span>{{ t('highlights.reserve') }}
            </a>
          </div>
        </div>

        <!-- Shisha karta (tushuntirish qismi) -->
        <div v-if="dish" class="card-area relative self-center [perspective:1200px]">
          <span class="ghost ghost-b" aria-hidden="true" />
          <span class="ghost ghost-a" aria-hidden="true" />
          <div class="card-tilt [transform-style:preserve-3d]">
            <article class="info-card glass glass-light relative overflow-hidden rounded-[1.75rem] p-5" data-reveal>
              <!-- Tablar -->
              <div ref="tabsEl" class="card-item relative mb-5 flex rounded-full bg-ink/5 p-1 text-[0.72rem] font-semibold" role="tablist">
                <span class="tab-line absolute top-1 bottom-1 left-0 rounded-full bg-white shadow-[0_4px_14px_-6px_rgb(42_26_23/0.35)]" />
                <button
                  v-for="k in tabs"
                  :key="k"
                  type="button"
                  role="tab"
                  :data-tab="k"
                  :aria-selected="tab === k"
                  class="tab-btn relative z-10 flex-1 rounded-full px-2 py-2 transition-opacity duration-500"
                  :class="tab === k ? 'opacity-100' : 'opacity-50 hover:opacity-80'"
                  data-cursor="link"
                  @click="setTab(k)"
                >
                  {{ t(`highlights.${k}`) }}
                </button>
              </div>

              <!-- Baho -->
              <div class="card-item mb-4 flex items-center gap-4">
                <div class="rate-badge relative grid size-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-2xl text-white">
                  <span class="rate-num block text-[1.9rem] leading-none font-black tracking-tight"><span class="text-[0.95rem] font-bold opacity-70">#</span><span class="rate-val">{{ dish.rank }}</span></span>
                  <UIcon name="i-lucide-chef-hat" class="absolute bottom-1.5 size-3.5" aria-hidden="true" />
                </div>
                <div class="min-w-0">
                  <p class="swap-out text-[0.78rem] font-semibold">{{ t('highlights.pick') }}</p>
                  <p class="swap-out text-[0.7rem] font-medium opacity-55">{{ t('highlights.votes', { n: dishes.length }) }}</p>
                  <p class="swap-out mt-1.5 flex gap-1" aria-hidden="true">
                    <span v-for="s in dishes.length" :key="s" class="rank-dot h-1 rounded-full transition-all duration-700" :class="s === dish.rank ? 'w-4' : 'w-1 bg-ink/15'" :style="s === dish.rank ? { background: dish.sc.accent } : undefined" />
                  </p>
                </div>
              </div>

              <h4 class="card-item swap-out text-[1.35rem] leading-tight font-extrabold tracking-tight">{{ dish.name }}</h4>
              <p class="card-item swap-out mb-4 text-[0.72rem] opacity-55"><template v-if="dish.sc.chef">{{ t('highlights.chef') }} · {{ dish.sc.chef }}</template><template v-else>{{ dish.category }}</template></p>

              <!-- Panellar -->
              <div class="card-item panel min-h-[6rem]" role="tabpanel">
                <template v-if="tab === 'overview'">
                  <p v-if="dish.description" class="panel-item swap-out mb-4 text-[0.82rem] leading-relaxed opacity-75">{{ dish.description }}</p>
                  <div class="flex gap-2 text-center *:flex-1">
                    <div v-if="dish.sc.minutes" class="panel-item meta"><UIcon name="i-lucide-timer" class="size-4 opacity-60" /><span>{{ t('highlights.minutes', { n: dish.sc.minutes }) }}</span></div>
                    <div v-if="dish.sc.grams" class="panel-item meta"><UIcon name="i-lucide-scale" class="size-4 opacity-60" /><span>{{ t('highlights.grams', { n: dish.sc.grams }) }}</span></div>
                    <div class="panel-item meta" :aria-label="`${t('highlights.spice')}: ${dish.sc.spice}/3`">
                      <span class="flex gap-0.5"><UIcon v-for="s in spiceDots" :key="s" name="i-lucide-flame" class="size-3.5" :class="s <= dish.sc.spice ? 'text-[#c8443a]' : 'opacity-20'" /></span>
                      <span>{{ t('highlights.spice') }}</span>
                    </div>
                  </div>
                </template>
                <ul v-else-if="tab === 'ingredients'" class="flex flex-wrap gap-1.5">
                  <li v-for="(ing, k) in dish.sc.ingredients" :key="k" class="panel-item chip" :class="{ 'is-allergen': ing.allergen }">
                    <span class="chip-dot" :style="{ background: ing.allergen ? '#c8443a' : dish.sc.accent }" />{{ ing.name[lang] }}
                    <span v-if="ing.allergen" class="sr-only">({{ t('highlights.allergen') }})</span>
                  </li>
                  <li v-if="dish.sc.ingredients.some((x) => x.allergen)" class="panel-item mt-2 flex w-full items-center gap-1.5 text-[0.68rem] opacity-60">
                    <span class="chip-dot bg-[#c8443a]" />{{ t('highlights.allergen') }}
                  </li>
                </ul>
                <div v-else class="space-y-3">
                  <p class="panel-item flex items-baseline gap-1.5"><span class="text-3xl font-black tabular-nums" :data-count="dish.sc.kcal">{{ dish.sc.kcal }}</span><span class="text-xs opacity-60">{{ t('highlights.kcal') }} · {{ t('highlights.per') }}</span></p>
                  <div v-for="n in nutrition" :key="n.key" class="panel-item">
                    <div class="mb-1 flex justify-between text-[0.7rem]"><span class="opacity-65">{{ t(`highlights.${n.key}`) }}</span><span class="font-semibold tabular-nums"><span :data-count="n.v">{{ n.v }}</span> g</span></div>
                    <span class="block h-1.5 overflow-hidden rounded-full bg-ink/8"><span class="bar-fill block h-full origin-left rounded-full" :data-v="n.r" :style="{ background: dish.sc.accent, transform: `scaleX(${n.r})` }" /></span>
                  </div>
                </div>
              </div>

              <!-- Layk + miqdor + savat -->
              <div class="card-item mt-5 flex items-center gap-2 border-t border-ink/8 pt-4">
                <button type="button" class="vote" :class="{ 'is-on': votes[dish.slug] === 1 }" :aria-pressed="votes[dish.slug] === 1" :aria-label="t('highlights.like')" data-cursor="link" @click="vote(1, $event)">
                  <UIcon name="i-lucide-thumbs-up" class="vote-ico size-4" />
                </button>
                <button type="button" class="vote !px-2.5" :class="{ 'is-on': votes[dish.slug] === -1 }" :aria-pressed="votes[dish.slug] === -1" :aria-label="t('highlights.dislike')" data-cursor="link" @click="vote(-1, $event)">
                  <UIcon name="i-lucide-thumbs-down" class="vote-ico size-4" />
                </button>
                <div class="qty-box ml-auto flex items-center rounded-full bg-ink/5 p-0.5">
                  <button type="button" class="qty-btn" :aria-label="t('highlights.less')" data-cursor="link" @click="step(-1, $event)"><UIcon name="i-lucide-minus" class="size-3" /></button>
                  <span class="w-6 overflow-hidden text-center text-sm font-bold tabular-nums"><span class="qty-num inline-block">{{ qty }}</span></span>
                  <button type="button" class="qty-btn" :aria-label="t('highlights.more')" data-cursor="link" @click="step(1, $event)"><UIcon name="i-lucide-plus" class="size-3" /></button>
                </div>
              </div>
              <button
                type="button"
                class="card-item add-btn mt-3 w-full"
                :class="{ 'is-done': justAdded }"
                :disabled="!dish.available"
                data-cursor="link"
                @click="addToCart"
              >
                <span class="add-fill" :style="{ background: dish.sc.accent }" />
                <span class="relative z-10 flex items-center justify-center gap-2">
                  <Transition name="swap" mode="out-in">
                    <span v-if="justAdded" key="ok" class="flex items-center gap-2"><UIcon name="i-lucide-check" class="size-4" />{{ t('highlights.added') }}</span>
                    <span v-else-if="!dish.available" key="na">{{ t('menu.unavailable') }}</span>
                    <span v-else key="add" class="flex items-center gap-2"><UIcon name="i-lucide-shopping-bag" class="size-4" />{{ t('highlights.add') }} · <span class="tabular-nums">{{ price }}</span></span>
                  </Transition>
                </span>
              </button>
            </article>
          </div>
        </div>
      </div>

      <!-- Taomlar karuseli -->
      <div class="relative z-10 flex items-center gap-2 px-3 pb-6 sm:px-8 md:shrink-0 md:px-[4vw] md:pb-[clamp(0.75rem,2.5svh,2rem)]">
        <button type="button" class="nav-arrow" :aria-label="t('highlights.prev')" data-cursor="link" data-reveal @click="go(active - 1, -1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
        <div ref="thumbsEl" class="no-scrollbar relative flex flex-1 gap-1 overflow-x-auto scroll-smooth md:justify-center">
          <span class="thumb-pill glass glass-light pointer-events-none absolute top-0 left-0 rounded-[1.35rem]" />
          <button
            v-for="(d, i) in dishes"
            :key="d.id"
            type="button"
            class="thumb relative z-10 flex w-[6.4rem] shrink-0 flex-col items-center gap-2 rounded-[1.35rem] px-2 pt-3 pb-2.5 text-center"
            :class="{ 'is-active': i === active }"
            :data-i="i"
            :aria-label="d.name"
            :aria-current="i === active"
            data-cursor="link"
            data-reveal
            @click="go(i)"
          >
            <span class="relative grid size-14 place-items-center">
              <svg class="absolute inset-[-5px] size-[calc(100%+10px)] -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle class="thumb-progress" cx="32" cy="32" r="30" pathLength="1" fill="none" :stroke="d.sc.accent" stroke-width="2" stroke-linecap="round" />
              </svg>
              <img :src="dishImage(d.slug, true, d.imageUrl)" alt="" width="200" height="200" class="thumb-img size-full" :class="isCutout(d.slug) ? 'object-contain' : 'photo-plate'" loading="lazy" draggable="false" />
            </span>
            <span class="line-clamp-2 text-[0.68rem] leading-tight font-medium">{{ d.name }}</span>
          </button>
        </div>
        <button type="button" class="nav-arrow" :aria-label="t('highlights.next')" data-cursor="link" data-reveal @click="go(active + 1, 1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
        <button type="button" class="nav-arrow hidden md:grid" :aria-label="autoplay ? t('highlights.pause') : t('highlights.play')" :aria-pressed="!autoplay" data-cursor="link" data-reveal @click="toggleAuto">
          <UIcon :name="autoplay ? 'i-lucide-pause' : 'i-lucide-play'" class="size-3.5" />
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Admin yuklagan oddiy surat — likopcha kabi doira qilib kesiladi. */
.photo-plate {
  border-radius: 9999px;
  object-fit: cover;
  aspect-ratio: 1;
  box-shadow: 0 30px 60px -30px rgb(40 20 10 / 0.45);
}

.wall {
  background:
    radial-gradient(70% 60% at 78% 0%, rgb(255 244 220 / 0.75), transparent 60%),
    radial-gradient(60% 70% at 10% 100%, rgb(0 0 0 / 0.06), transparent 70%),
    linear-gradient(180deg, #e9e5df 0%, #e2ddd6 100%);
}
.wall::after {
  /* juda mayin donadorlik — devor "plastik" ko'rinmasin */
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.35;
  mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .45 0 0 0 0 .4 0 0 0 .18 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
.halo {
  width: min(115vw, 64rem);
  height: min(115vw, 64rem);
  left: -12%;
  top: -38%;
  opacity: 0.55;
}
.halo circle { stroke-dasharray: 1; }
@media (min-width: 768px) {
  .halo { left: 2%; top: -45%; }
}

.lamp {
  top: 0;
  right: clamp(0.75rem, 1.6vw, 2.5rem);
  width: 4.2rem;
  height: 22rem;
  transform-origin: 50% 0;
  z-index: 20;
}
.lamp-cord {
  position: absolute;
  left: 50%;
  top: 0;
  width: 1.5px;
  height: 15rem;
  background: linear-gradient(#111, #2b2523);
  transform: translateX(-50%);
}
.lamp-shade {
  position: absolute;
  left: 0;
  top: 15rem;
  width: 100%;
  filter: drop-shadow(0 18px 22px rgb(0 0 0 / 0.25));
}
.lamp-glow {
  position: absolute;
  left: 50%;
  top: 20.4rem;
  width: 26rem;
  height: 26rem;
  transform: translate(-50%, -18%);
  background: radial-gradient(closest-side, rgb(255 223 160 / 0.55), rgb(255 223 160 / 0.12) 55%, transparent);
  mix-blend-mode: soft-light;
  pointer-events: none;
}

.plate-shadow {
  background: radial-gradient(closest-side, rgb(40 25 20 / 0.42), rgb(40 25 20 / 0.12) 70%, transparent);
  transform: translateY(18px);
  filter: blur(18px);
}
.plate:not([data-p="0"]) { visibility: hidden; }
.plate img { filter: drop-shadow(0 10px 14px rgb(40 25 20 / 0.18)); }

/* Matn "yoziladi": --p (0..1) kesish chegarasi, karetka shu chegarada yuradi */
.wipe { position: relative; --p: 1; text-wrap: balance; }
.ttl-1 { clip-path: inset(-10% -10% -10% calc((1 - var(--p)) * 110% - 10%)); }
.ttl-2 { clip-path: inset(-10% calc((1 - var(--p)) * 110% - 10%) -10% -2%); }
.caret {
  position: absolute;
  top: 12%;
  bottom: 12%;
  width: 2px;
  background: currentColor;
  opacity: calc(min(var(--p), 1 - var(--p)) * 8);
}
.ttl-1 .caret { left: calc((1 - var(--p)) * 100%); }
.ttl-2 .caret { left: calc(var(--p) * 100% - 2px); }
.js .wipe { --p: 0; }
.reveal-fallback .wipe { --p: 1; }

.link-act {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  transition: transform 0.6s var(--ease-out-expo);
}
.link-ico {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 999px;
  background: var(--color-ink);
  color: var(--color-cream);
  transition: transform 0.6s var(--ease-out-expo), background-color 0.5s;
}
.link-act:hover { transform: translateX(3px); }
.link-act:hover .link-ico { transform: rotate(-12deg) scale(1.08); background: var(--color-wine); }
.link-act:active .link-ico { transform: scale(0.88); }

.ghost {
  position: absolute;
  inset: 0;
  border-radius: 1.75rem;
  background: rgb(255 255 255 / 0.6);
  opacity: 0;
  pointer-events: none;
}
.info-card { --glass-bg: rgb(255 255 255 / 0.52); box-shadow: 0 30px 60px -30px rgb(42 26 23 / 0.35), inset 0 0 0 1px rgb(255 255 255 / 0.8); }
.meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 0.6rem 0.25rem;
  border-radius: 0.9rem;
  background: rgb(42 26 23 / 0.04);
  font-size: 0.68rem;
  font-weight: 600;
  transition: transform 0.6s var(--ease-out-expo), background-color 0.4s;
}
.meta:hover { transform: translateY(-3px); background: rgb(255 255 255 / 0.7); }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.38rem 0.7rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.65);
  box-shadow: inset 0 0 0 1px rgb(42 26 23 / 0.06);
  font-size: 0.72rem;
  font-weight: 500;
  transition: transform 0.5s var(--ease-out-expo);
}
.chip:hover { transform: translateY(-2px) scale(1.03); }
.chip-dot { width: 0.4rem; height: 0.4rem; border-radius: 999px; flex-shrink: 0; }

.vote {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.8rem;
  border-radius: 999px;
  background: rgb(42 26 23 / 0.05);
  transition: background-color 0.4s, color 0.4s, transform 0.5s var(--ease-out-expo);
}
.vote:hover { background: rgb(42 26 23 / 0.09); }
.vote:active { transform: scale(0.9); }
.vote.is-on { background: var(--color-ink); color: var(--color-cream); }
.vote :deep(.burst), .vote .burst {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 5px;
  height: 5px;
  margin: -2.5px 0 0 -2.5px;
  border-radius: 999px;
  pointer-events: none;
}
.qty-btn {
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 999px;
  transition: background-color 0.3s;
}
.qty-btn:hover { background: rgb(255 255 255 / 0.9); }

.add-btn {
  position: relative;
  overflow: hidden;
  padding: 0.85rem 1rem;
  border-radius: 999px;
  background: var(--color-ink);
  color: var(--color-cream);
  font-size: 0.8rem;
  font-weight: 600;
  transition: transform 0.5s var(--ease-out-expo), opacity 0.4s;
}
.add-btn:hover { transform: translateY(-1px); }
.add-btn:active { transform: scale(0.97); }
.add-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.add-fill {
  position: absolute;
  inset: 0;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.9s var(--ease-out-expo);
}
.add-btn:not(:disabled):hover .add-fill { transform: scaleX(0.04); }
.add-btn.is-done .add-fill { transform: scaleX(1); }

.swap-enter-active, .swap-leave-active { transition: opacity 0.3s, transform 0.45s var(--ease-out-expo), filter 0.3s; }
.swap-enter-from { opacity: 0; transform: translateY(70%); filter: blur(4px); }
.swap-leave-to { opacity: 0; transform: translateY(-70%); filter: blur(4px); }

.nav-arrow {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.55);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.8);
  transition: transform 0.5s var(--ease-out-expo), background-color 0.4s;
}
.nav-arrow:hover { background: #fff; transform: scale(1.08); }
.nav-arrow:active { transform: scale(0.9); }
.thumb { transition: transform 0.6s var(--ease-out-expo); }
.thumb:hover { transform: translateY(-3px); }
.thumb-img { transition: transform 0.9s var(--ease-out-expo); }
.thumb:hover .thumb-img { transform: rotate(-24deg) scale(1.05); }
.thumb.is-active .thumb-img { transform: scale(1.08); }
.thumb-progress { stroke-dasharray: 1; stroke-dashoffset: 1; }
.thumb-pill { position: absolute; --glass-bg: rgb(255 255 255 / 0.6); width: 0; height: 0; }
.no-scrollbar { scrollbar-width: none; }
.no-scrollbar::-webkit-scrollbar { display: none; }
.stage:focus-visible { outline: 2px solid var(--color-wine); outline-offset: 4px; }
</style>

<style>
/* Savatga uchayotgan likopcha (body ichida) */
.fly-plate {
  position: fixed;
  width: 80px;
  height: 80px;
  z-index: 200;
  pointer-events: none;
  filter: drop-shadow(0 10px 18px rgb(0 0 0 / 0.25));
}
</style>
