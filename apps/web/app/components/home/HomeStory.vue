<script setup lang="ts">
/**
 * Bosh sahifa hikoyasi — referens videodagidek bitta uzluksiz harakat.
 *
 * Tuzilish (videoning o'zidagi kabi):
 *   - "Sahna" (canvas) ekranga yopishib turadi (sticky) va scroll'ga qarab AI video kadrlarini chizadi:
 *     vilkadagi lag'mon → ugra yechilib spiralga aylanadi → spiral likopchaga o'raladi.
 *   - Matnli bo'limlar esa odatdagidek scroll bo'ladi: vino hero yuqoriga ketadi, ostidan krem bo'lim chiqadi.
 *   - Ingredient yorliqlari va 3-bob sarlavhasi sahna ichida, kadr raqamiga bog'langan.
 * Kadrlar ko'k fonda yaratilgan va fon olib tashlangan (shaffof WebP), shuning uchun ugra
 * vino fonda ham, krem fonda ham ko'rinadi.
 */
const { t } = useI18n();
const introDone = useIntroDone();
const chapter = useStoryChapter();
const headerTitle = useHeaderTitle();
const headerTone = useHeaderTone();

/** Kadrlar: 1-bo'lak (vilka → spiral) va 3-bo'lak (spiral → likopcha). */
const SEQ = { count: 0, src: (i: number) => `/images/home/seq/${String(i).padStart(3, '0')}.webp`, w: 1280, h: 720 };
/** Kadr chegaralari: [0, A) — 1-bo'lak, [A, count) — likopchaga tushish. */
const SPLIT = 0;

/** Ingredient yorliqlari: kadrdagi nisbiy nuqta (x, y) va qaysi tomonga yoziladi. */
const LABELS = [
  { key: 'beef', x: 0.378, y: 0.272, side: 'l' },
  { key: 'tomato', x: 0.407, y: 0.46, side: 'l' },
  { key: 'noodles', x: 0.455, y: 0.7, side: 'l' },
  { key: 'chili', x: 0.672, y: 0.33, side: 'r' },
  { key: 'pepper', x: 0.575, y: 0.52, side: 'r' },
  { key: 'garlic', x: 0.607, y: 0.81, side: 'r' },
] as const;

/**
 * Scroll vaqt chizig'i (0..1, butun hikoya bo'ylab). Referens videoning kadrlariga moslangan:
 * hero 0–0.04 tinch; 1-bo'lak 0.04–0.40; balet 0.40–0.64; likopcha 0.64–0.90; oxiri — tinch.
 */
const T = { seg1: [0.04, 0.4], ballet: [0.4, 0.64], seg3: [0.64, 0.9] } as const;

const root = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const stage = ref<HTMLElement>();
const progress = ref(0);
const isMobile = ref(false);

let ctx: gsap.Context | undefined;
const frames: (HTMLImageElement | null)[] = [];
let drawn = -1;
let box = { x: 0, y: 0, w: 0, h: 0 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const range = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** Scroll progressidan kadr raqami. */
function frameAt(p: number) {
  if (!SEQ.count) return 0;
  const a = SPLIT || SEQ.count;
  if (p < T.seg3[0]) return Math.round(range(p, T.seg1[0], T.seg1[1]) * (a - 1));
  return a + Math.round(range(p, T.seg3[0], T.seg3[1]) * (SEQ.count - a - 1));
}

/** Kadr ekranda qayerga chiziladi: kompyuterda "cover", telefonda kattalashtirib, fokus nuqtasi bilan. */
function layout(p: number) {
  const c = canvas.value!;
  const cw = c.clientWidth;
  const ch = c.clientHeight;
  if (!isMobile.value) {
    const s = Math.max(cw / SEQ.w, ch / SEQ.h);
    box = { w: SEQ.w * s, h: SEQ.h * s, x: (cw - SEQ.w * s) / 2, y: (ch - SEQ.h * s) / 2 };
    return;
  }
  // Telefon: kadr kengligi ekrandan ~2.2 marta katta; fokus vilkadan (0.68) markazga (0.5) suriladi
  const w = cw * 2.25;
  const h = (w * SEQ.h) / SEQ.w;
  const fx = 0.68 - 0.18 * range(p, T.seg1[0], T.seg1[1] * 0.8);
  const cy = ch * (0.66 - 0.12 * range(p, T.seg1[0], T.seg1[1]) + 0.06 * range(p, T.seg3[0], T.seg3[1]));
  box = { w, h, x: cw / 2 - fx * w, y: cy - h / 2 };
}

function draw(force = false) {
  const c = canvas.value;
  if (!c || !SEQ.count) return;
  const p = progress.value;
  let i = frameAt(p);
  // Yuklanmagan bo'lsa, eng yaqin yuklangan kadrni chizamiz (scroll "qotib" qolmasin)
  let j = i;
  while (j > 0 && !frames[j]?.complete) j--;
  if (!frames[j]?.complete) return;
  i = j;
  if (i === drawn && !force) return;
  drawn = i;
  const g = c.getContext('2d')!;
  layout(p);
  g.clearRect(0, 0, c.width, c.height);
  const dpr = c.width / c.clientWidth;
  g.drawImage(frames[i]!, box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr);
}

function resize() {
  const c = canvas.value;
  if (!c) return;
  isMobile.value = window.innerWidth < 768;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(c.clientWidth * dpr);
  c.height = Math.round(c.clientHeight * dpr);
  draw(true);
}

/** Kadrlarni yuklash: avval har 6-chisi (tez "qoralama"), keyin qolganlari. */
function loadFrames() {
  const order: number[] = [];
  for (let i = 0; i < SEQ.count; i += 6) order.push(i);
  for (let i = 0; i < SEQ.count; i++) if (i % 6) order.push(i);
  let k = 0;
  const next = () => {
    if (k >= order.length) return;
    const i = order[k++]!;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { if (Math.abs(i - frameAt(progress.value)) < 8) draw(true); next(); };
    img.onerror = next;
    img.src = SEQ.src(i);
    frames[i] = img;
  };
  for (let n = 0; n < 6; n++) next();
}

/** Yorliq nuqtasining ekrandagi joyi (kadr koordinatasidan). */
const labelStyle = (l: (typeof LABELS)[number]) => {
  void progress.value; // qayta hisoblash uchun
  return { left: `${box.x + l.x * box.w}px`, top: `${box.y + l.y * box.h}px` };
};

// Scroll'ga bog'langan ko'rinishlar (0..1)
const ballet = computed(() => range(progress.value, T.ballet[0] - 0.02, T.ballet[0] + 0.06) * (1 - range(progress.value, T.ballet[1] - 0.03, T.ballet[1] + 0.02)));
const ch3In = computed(() => range(progress.value, T.seg3[0] + 0.05, T.seg3[0] + 0.15));
const ctaIn = computed(() => range(progress.value, T.seg3[1] - 0.04, T.seg3[1] + 0.02));

function playEntrance() {
  const { gsap, reduced } = useMotion();
  const q = gsap.utils.selector(root.value!);
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .set(q('[data-reveal]'), { opacity: 1 })
    .fromTo(q('.glow'), { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 2.4 * d }, 0)
    .fromTo(q('.stage-intro'), { x: '30vw', y: '-60vh', rotate: 14, scale: 1.12, filter: 'blur(16px)' }, { x: 0, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)', duration: 2 * d, clearProps: 'filter' }, 0.05)
    .fromTo(q('.ch1-eyebrow'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.22em', opacity: 1, duration: 1.6 * d }, 0.35)
    .fromTo(q('.ch1-title .line-inner'), { yPercent: 108, rotate: 5, transformOrigin: '0% 100%' }, { yPercent: 0, rotate: 0, stagger: 0.11, duration: 1.5 * d }, 0.4)
    .fromTo(q('.ch1-text .line-inner'), { yPercent: 105 }, { yPercent: 0, stagger: 0.08, duration: 1.2 * d }, 0.85)
    .fromTo(q('.ch1-cta'), { opacity: 0, y: 26, scale: 0.82 }, { opacity: 1, y: 0, scale: 1, duration: 1.4 * d, ease: 'elastic.out(1, 0.6)' }, 1.05)
    .fromTo(q('.rail'), { opacity: 0, x: (i: number) => (i === 0 ? -20 : 20) }, { opacity: 1, x: 0, duration: 1.2 * d }, 1.1)
    .fromTo(q('.rail-line'), { scaleY: 0 }, { scaleY: 1, duration: 1.4 * d, ease: 'expo.inOut' }, 1.1)
    .fromTo(q('.scroll-hint'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1 * d }, 1.4);
  if (reduced) return;
  // Hero'da vilka sekin "nafas oladi" (scroll boshlangach to'xtaydi)
  gsap.to(q('.stage-float'), { y: -12, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
}

function build() {
  const { gsap, ScrollTrigger, reduced } = useMotion();
  const q = gsap.utils.selector(root.value!);
  const titles = ['', t('story.ch2Header'), t('story.ch3Eyebrow')];

  ScrollTrigger.create({
    trigger: root.value,
    start: 'top top',
    end: 'bottom bottom',
    scrub: reduced ? true : 0.6,
    onUpdate(self) {
      progress.value = self.progress;
      const p = self.progress;
      const ch = p < 0.2 ? 0 : p < T.seg3[0] + 0.04 ? 1 : 2;
      if (chapter.value !== ch) chapter.value = ch;
      headerTitle.value = titles[ch] ?? '';
      draw();
    },
    onLeave() { chapter.value = 3; headerTitle.value = ''; },
    onEnterBack() { chapter.value = 2; headerTitle.value = titles[2] ?? ''; },
  });
  // Header ohangi: vino hero header ostidan o'tib bo'lgach — krem
  ScrollTrigger.create({
    trigger: q('.hero')[0],
    start: 'bottom 48px',
    onEnter: () => { headerTone.value = 'dark'; },
    onLeaveBack: () => { headerTone.value = 'light'; },
  });

  // 2-bob sarlavhasi va yorliqlar: harflar 3D aylanib chiqadi
  gsap.fromTo(q('.ch2-title .split-char'), { yPercent: 115, rotateX: -80, opacity: 0 }, {
    yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.03, duration: 1.2, ease: 'expo.out',
    scrollTrigger: { trigger: q('.ch2-head')[0], start: 'top 80%' },
  });

  // Sichqoncha parallaksi: butun sahna ozgina 3D egiladi
  if (!reduced && window.matchMedia('(pointer: fine)').matches) {
    const rx = gsap.quickTo(q('.stage-tilt'), 'rotateX', { duration: 1.4, ease: 'power3.out' });
    const ry = gsap.quickTo(q('.stage-tilt'), 'rotateY', { duration: 1.4, ease: 'power3.out' });
    const gx = gsap.quickTo(q('.glow'), 'xPercent', { duration: 2, ease: 'power3.out' });
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      ry(nx * 5); rx(-ny * 4); gx(nx * 12);
    };
    window.addEventListener('pointermove', onMove);
    ctx?.add(() => () => window.removeEventListener('pointermove', onMove));
  }
}

onMounted(() => {
  const { gsap } = useMotion();
  resize();
  loadFrames();
  window.addEventListener('resize', resize);
  ctx = gsap.context(() => {
    build();
    if (introDone.value) playEntrance();
    else {
      const stop = watch(introDone, (v) => {
        if (!v) return;
        stop();
        ctx?.add(() => playEntrance());
      });
    }
  }, root.value);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  ctx?.revert();
});
</script>

<template>
  <div id="top" ref="root" class="story relative">
    <!-- Sahna: ekranga yopishib turadi, kadrlar shu yerda chiziladi -->
    <div ref="stage" class="stage pointer-events-none sticky top-0 z-20 -mb-[100svh] h-[100svh] w-full overflow-hidden">
      <div class="stage-intro absolute inset-0">
        <div class="stage-float absolute inset-0">
          <div class="stage-tilt absolute inset-0">
            <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
          </div>
        </div>
      </div>

      <!-- 02: ingredient yorliqlari (chiziq chiziladi, matn ko'tariladi) -->
      <div class="absolute inset-0 hidden md:block" :style="{ opacity: ballet }">
        <div v-for="l in LABELS" :key="l.key" class="tag" :class="`tag-${l.side}`" :style="labelStyle(l)">
          <svg class="tag-svg" viewBox="0 0 180 40" preserveAspectRatio="none">
            <path class="tag-path" pathLength="1" d="M0 38 L34 4 L180 4" :style="{ strokeDashoffset: 1 - ballet }" />
          </svg>
          <span class="tag-label"><span class="tag-text" :style="{ transform: `translateY(${(1 - ballet) * 110}%)` }">{{ t(`story.${l.key}`) }}</span></span>
        </div>
      </div>

      <!-- 03: sarlavha va CTA (likopcha tushayotganda chiqadi) -->
      <div class="absolute inset-x-0 top-[12vh] px-6 text-center text-ink md:top-[11vh]" :style="{ opacity: ch3In, transform: `translateY(${(1 - ch3In) * 30}px)` }">
        <p class="font-serif text-lg italic">03</p>
        <p class="eyebrow mt-1">{{ t('story.ch3Eyebrow') }}</p>
        <h2 class="display mt-3 text-[clamp(2.3rem,5.6vw,5.8rem)]">
          <span v-for="(line, i) in t('story.ch3Title').split('\n')" :key="i" class="line-mask"><span class="line-inner" :style="{ transform: `translateY(${(1 - range(progress, T.seg3[0] + 0.07 + i * 0.03, T.seg3[0] + 0.16 + i * 0.03)) * 110}%)` }">{{ line }}</span></span>
        </h2>
      </div>
      <div
        class="absolute inset-x-0 bottom-[6vh] flex justify-center"
        :class="ctaIn > 0.5 ? 'pointer-events-auto' : ''"
        :style="{ opacity: ctaIn, transform: `translateY(${(1 - ctaIn) * 30}px) scale(${0.8 + ctaIn * 0.2})` }"
      >
        <RButton :label="t('story.ch3Cta')" to="#visit" variant="outline-ink" size="lg" />
      </div>
    </div>

    <!-- Relslar (bob raqami) -->
    <div class="rail-wrap pointer-events-none sticky top-0 z-30 -mb-[100svh] hidden h-[100svh] md:block">
      <div class="rail absolute top-1/2 left-7 flex -translate-y-1/2 flex-col items-center gap-4 transition-colors duration-700" :class="chapter === 0 ? 'text-cream' : 'text-ink'" data-reveal>
        <div class="h-4 overflow-hidden font-sans text-[0.68rem] font-medium tracking-[0.2em]">
          <Transition name="roll" mode="out-in"><span :key="chapter" class="block">0{{ Math.min(chapter, 2) + 1 }}</span></Transition>
        </div>
        <span class="rail-line block h-[18vh] w-px origin-top bg-current opacity-40" />
        <span class="eyebrow [writing-mode:vertical-rl] rotate-180 opacity-70">{{ t('story.section') }} 0{{ Math.min(chapter, 2) + 1 }}</span>
      </div>
      <div class="rail absolute top-1/2 right-7 flex -translate-y-1/2 flex-col gap-3" data-reveal>
        <span
          v-for="i in 3"
          :key="i"
          class="block size-1.5 rounded-full transition-all duration-700"
          :class="[chapter === 0 ? 'bg-cream' : 'bg-ink', Math.min(chapter, 2) === i - 1 ? 'h-5 opacity-100' : 'opacity-35']"
        />
      </div>
    </div>

    <!-- 01: vino hero (odatdagidek yuqoriga scroll bo'ladi) -->
    <section class="hero grain relative z-10 h-[100svh] overflow-hidden bg-wine text-cream">
      <div class="glow absolute top-[40%] left-[66%] size-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-full" />
      <div class="relative px-6 pt-[19vh] sm:px-[9vw] md:pt-[23vh]">
        <p class="ch1-eyebrow eyebrow mb-5 md:mb-7" data-reveal>{{ t('story.ch1Eyebrow') }}</p>
        <SplitText tag="h1" :text="t('story.ch1Title')" class="ch1-title display text-[clamp(3rem,6vw,6.6rem)]" />
        <SplitText tag="p" :text="t('story.ch1Text')" class="ch1-text mt-6 font-serif text-xl leading-snug opacity-90 md:mt-8 md:text-2xl" />
        <div class="ch1-cta relative z-30 mt-7 md:mt-9" data-reveal>
          <RButton :label="t('story.ch1Cta')" to="#menu" variant="cream" />
        </div>
      </div>
      <div class="scroll-hint pointer-events-none absolute bottom-7 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-3 md:flex" data-reveal>
        <span class="eyebrow opacity-70">{{ t('story.scroll') }}</span>
        <span class="hint-line relative block h-10 w-px overflow-hidden bg-cream/25"><span class="absolute inset-x-0 top-0 h-1/2 bg-cream" /></span>
      </div>
    </section>

    <!-- 02: krem bo'lim — sarlavha odatdagidek scroll bo'ladi, ugra sahnada -->
    <section class="relative z-10 h-[260svh] bg-cream text-ink">
      <div class="ch2-head px-6 pt-[14vh] sm:px-[9vw]">
        <p class="eyebrow mb-4 opacity-70">02 · {{ t('story.ch2Header') }}</p>
        <SplitText tag="h2" chars :text="t('story.ch2Title')" class="ch2-title display text-[clamp(2.3rem,5.2vw,5.4rem)]" />
      </div>
    </section>

    <!-- 03: likopcha bosqichi uchun scroll joyi -->
    <section class="relative z-10 h-[200svh] bg-cream" :aria-label="t('story.ch3Eyebrow')" />
  </div>
</template>

<style scoped>
.stage { perspective: 1600px; }
.stage-tilt { transform-style: preserve-3d; will-change: transform; }
.glow {
  background: radial-gradient(circle, rgb(170 60 52 / 0.55), rgb(106 26 28 / 0) 62%);
  filter: blur(8px);
}
.ch2-title :deep(.split-char) { opacity: 0; }

/* Yorliqlar: nuqtadan chiziq chiqadi, matn uning ustida */
.tag { position: absolute; width: 11rem; height: 2.5rem; margin-top: -2.5rem; color: var(--color-ink); transition: opacity 0.3s; }
.tag-l { margin-left: -11rem; }
.tag-l .tag-svg { transform: scaleX(-1); }
.tag-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.tag-path { fill: none; stroke: currentColor; stroke-width: 1; vector-effect: non-scaling-stroke; stroke-dasharray: 1; opacity: 0.7; }
.tag-label { position: absolute; bottom: calc(100% - 0.35rem); overflow: hidden; white-space: nowrap; font-family: var(--font-serif); font-style: italic; font-size: 1.15rem; }
.tag-r .tag-label { left: 3rem; }
.tag-l .tag-label { right: 3rem; }
.tag-text { display: inline-block; }
.tag::before {
  content: '';
  position: absolute;
  bottom: -3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-ink);
}
.tag-r::before { left: -3px; }
.tag-l::before { right: -3px; }

.hint-line > span { animation: hint 2.2s var(--ease-in-out-quart) infinite; }
@keyframes hint {
  0% { transform: translateY(-100%); }
  60%, 100% { transform: translateY(200%); }
}

.roll-enter-active, .roll-leave-active { transition: transform 0.5s var(--ease-out-expo); }
.roll-enter-from { transform: translateY(100%); }
.roll-leave-to { transform: translateY(-100%); }

@media (prefers-reduced-motion: reduce) {
  .hint-line > span { animation: none; }
}
</style>
