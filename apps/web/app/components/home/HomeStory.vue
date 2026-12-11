<script setup lang="ts">
/**
 * Bosh sahifa hikoyasi — scroll bilan boshqariladigan 3 bob (sahna mahkamlanadi):
 *   01 Lag'mon   — vino fon, vilkadagi lag'mon;
 *   02 Baleti    — krem parda ko'tariladi, ugra vilkadan sirpanib tushadi, eshilib spiralga aylanadi,
 *                  ingredientlar portlab chiqadi;
 *   03 Durdona   — spiral aylanib, likopchaga o'ralib tushadi, "Stolingiz sizni kutmoqda".
 * Ugraning harakati — AI video kadrlari (ko'k fonda yaratilgan, fon olib tashlangan, shaffof WebP).
 * Kadrlar canvas'da scroll'ga qarab chiziladi: oldinga scroll — oldinga, orqaga — orqaga.
 * Qatlamlar: tashqi element — kirish animatsiyasi, ichki — "suzish", eng ichki — sichqoncha parallaksi.
 */
const { t } = useI18n();
const introDone = useIntroDone();
const chapter = useStoryChapter();
const headerTitle = useHeaderTitle();
const headerTone = useHeaderTone();

/** Kadrlar: [0, SEQ.split) — vilka → spiral, [SEQ.split, SEQ.count) — spiral → likopcha. */
const SEQ = { count: 121, split: 61, w: 1280, h: 720, src: (i: number) => `/images/home/seq/${String(i).padStart(3, '0')}.webp` };

/** Ingredient yorliqlari: 1-bo'lakning oxirgi kadridagi nuqta (0..1) va yozuv tomoni. */
const LABELS = [
  { key: 'noodles', x: 0.459, y: 0.367, side: 'l' },
  { key: 'tomato', x: 0.406, y: 0.456, side: 'l' },
  { key: 'beef', x: 0.403, y: 0.883, side: 'l' },
  { key: 'chili', x: 0.698, y: 0.3, side: 'r' },
  { key: 'pepper', x: 0.583, y: 0.56, side: 'r' },
  { key: 'garlic', x: 0.625, y: 0.81, side: 'r' },
] as const;

const root = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const dotsActive = computed(() => Math.min(chapter.value, 2));
const chapterNo = computed(() => String(Math.min(chapter.value, 2) + 1).padStart(2, '0'));

let ctx: gsap.Context | undefined;
let mm: gsap.MatchMedia | undefined;

// ── Kadrlar (canvas) ──────────────────────────────────────────────
const play = { f: 0 }; // timeline shu qiymatni suradi
const frames: HTMLImageElement[] = [];
let drawn = -1;
let mobile = false;
const box = reactive({ x: 0, y: 0, w: 0, h: 0 });

/** Kadr ekranda qayerga chiziladi. Kompyuter: "cover". Telefon: kattaroq, fokus vilkadan markazga suriladi. */
function layout() {
  const c = canvas.value!;
  const cw = c.clientWidth;
  const ch = c.clientHeight;
  if (!mobile) {
    const s = Math.max(cw / SEQ.w, ch / SEQ.h);
    Object.assign(box, { w: SEQ.w * s, h: SEQ.h * s, x: (cw - SEQ.w * s) / 2, y: (ch - SEQ.h * s) / 2 });
    return;
  }
  const k = SEQ.split ? Math.min(1, play.f / (SEQ.split - 1)) : 0;
  // Likopcha bosqichida kadr kichrayadi, likopcha ekranga to'liq sig'adi
  const p = SEQ.split ? Math.max(0, Math.min(1, (play.f - SEQ.split + 1) / (SEQ.count - SEQ.split))) : 0;
  const e = p * p * (3 - 2 * p);
  const w = cw * (2.3 - 0.95 * e);
  const h = (w * SEQ.h) / SEQ.w;
  const fx = 0.64 - 0.14 * Math.min(1, k * 1.4);
  const cy = ch * (0.68 - 0.16 * k + 0.04 * e);
  Object.assign(box, { w, h, x: cw / 2 - fx * w, y: cy - h / 2 });
}

function draw(force = false) {
  const c = canvas.value;
  if (!c || !SEQ.count) return;
  // Hali yuklanmagan bo'lsa — eng yaqin yuklanganini chizamiz (scroll hech qachon "qotmaydi")
  let i = Math.round(play.f);
  while (i > 0 && !frames[i]?.complete) i--;
  const img = frames[i];
  if (!img?.complete || (i === drawn && !force)) return;
  drawn = i;
  layout();
  const g = c.getContext('2d')!;
  const dpr = c.width / c.clientWidth;
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(img, box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr);
}

function resize() {
  const c = canvas.value;
  if (!c) return;
  mobile = window.innerWidth < 768;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(c.clientWidth * dpr);
  c.height = Math.round(c.clientHeight * dpr);
  draw(true);
}

/** Avval har 6-kadr (tezkor "qoralama"), keyin qolganlari — 6 ta parallel oqimda. */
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
    img.onload = () => { if (Math.abs(i - play.f) < 10) draw(true); next(); };
    img.onerror = next;
    img.src = SEQ.src(i);
    frames[i] = img;
  };
  for (let n = 0; n < 6; n++) next();
}

const labelPos = (l: (typeof LABELS)[number]) => ({ left: `${box.x + l.x * box.w}px`, top: `${box.y + l.y * box.h}px` });

function playEntrance() {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  const q = gsap.utils.selector(el);
  const d = reduced ? 0.01 : 1;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.set(q('[data-reveal]'), { opacity: 1 })
    .fromTo(q('.glow'), { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 2.4 * d }, 0)
    .fromTo(q('.seq-intro'), { x: '30vw', y: '-65vh', rotate: 14, scale: 1.12, filter: 'blur(16px)' }, { x: 0, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)', duration: 2 * d, clearProps: 'filter' }, 0.05)
    .fromTo(q('.ch1-eyebrow'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.22em', opacity: 1, duration: 1.6 * d }, 0.35)
    .fromTo(q('.ch1-title .line-inner'), { yPercent: 108, rotate: 5, transformOrigin: '0% 100%' }, { yPercent: 0, rotate: 0, stagger: 0.11, duration: 1.5 * d }, 0.4)
    .fromTo(q('.ch1-text .line-inner'), { yPercent: 105 }, { yPercent: 0, stagger: 0.08, duration: 1.2 * d }, 0.85)
    .fromTo(q('.ch1-cta'), { opacity: 0, y: 26, scale: 0.82 }, { opacity: 1, y: 0, scale: 1, duration: 1.4 * d, ease: 'elastic.out(1, 0.6)' }, 1.05)
    .fromTo(q('.rail'), { opacity: 0, x: (i: number) => (i === 0 ? -20 : 20) }, { opacity: 1, x: 0, duration: 1.2 * d }, 1.1)
    .fromTo(q('.rail-line'), { scaleY: 0 }, { scaleY: 1, duration: 1.4 * d, ease: 'expo.inOut' }, 1.1)
    .fromTo(q('.scroll-hint'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1 * d }, 1.4);

  if (reduced) return;
  // Hero'da vilka sekin "nafas oladi" (videodagi sous tomchisi kadrlarning o'zida)
  gsap.to(q('.seq-float'), { y: -12, rotate: -0.8, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
}

function build() {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  const q = gsap.utils.selector(el);
  const A = SEQ.split || SEQ.count;
  const last = Math.max(SEQ.count - 1, 0);

  mm = gsap.matchMedia();
  mm.add({ mobile: '(max-width: 767px)', desktop: '(min-width: 768px)' }, (c) => {
    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
    const frameTo = (f: number, at: number, duration: number) =>
      tl.to(play, { f, duration, ease: 'none', onUpdate: () => draw() }, at);

    // ── 01 → 02: krem parda ko'tariladi, ugra vilkadan sirpanib tushadi va eshiladi
    tl.to(q('.ch1'), { y: () => -window.innerHeight * 0.16, opacity: 0, duration: 1.4, ease: 'power2.in' }, 0)
      .to(q('.scroll-hint'), { opacity: 0, y: 20, duration: 0.5 }, 0)
      .to(q('.glow'), { opacity: 0, scale: 1.4, duration: 1.6 }, 0.2)
      .fromTo(q('.cream'), { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.2, ease: 'power3.inOut' }, 0.35)
      .fromTo(q('.ch2 .split-char'), { yPercent: 115, rotateX: -75, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.035, duration: 1.1, ease: 'expo.out', immediateRender: true }, 2.05);
    frameTo(A - 1, 0.15, 3.1);

    // ── 02: ingredientlar baleti — yorliq chiziqlari chiziladi, matn ko'tariladi
    if (!c.conditions?.mobile) {
      gsap.utils.toArray<HTMLElement>(q('.tag')).forEach((tag, i) => {
        tl.fromTo(tag.querySelector('.tag-path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut', immediateRender: true }, 3.3 + i * 0.12)
          .fromTo(tag.querySelector('.tag-dot'), { scale: 0 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', immediateRender: true }, 3.25 + i * 0.12)
          .fromTo(tag.querySelector('.tag-text'), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out', immediateRender: true }, 3.6 + i * 0.12);
      });
    }
    // Balet paytida sahna sekin "aylanadi" (kadr o'zgarmaydi — yorliqlar o'z joyida qoladi)
    tl.fromTo(q('.seq-ballet'), { rotateY: 0, scale: 1 }, { rotateY: -7, scale: 1.03, duration: 2.4, ease: 'sine.inOut' }, 3.1);
    // Kompyuterda spiral sarlavhaga tegmasligi uchun o'ngroqqa suriladi, likopcha yana markazga qaytadi
    if (!c.conditions?.mobile) {
      tl.fromTo(q('.seq-shift'), { x: 0 }, { x: () => window.innerWidth * 0.1, duration: 1.8, ease: 'power2.inOut' }, 1.3)
        .to(q('.seq-shift'), { x: 0, duration: 1.8, ease: 'power2.inOut' }, 5.7);
    }

    // ── 02 → 03: yorliqlar ketadi, spiral aylanib likopchaga o'raladi
    tl.to(q('.tag'), { opacity: 0, duration: 0.5 }, 5.5)
      .to(q('.seq-ballet'), { rotateY: 0, scale: 1, duration: 1.2, ease: 'sine.inOut' }, 5.5)
      .to(q('.ch2 .split-char'), { yPercent: -115, opacity: 0, stagger: 0.012, duration: 0.7, ease: 'power3.in' }, 5.6);
    frameTo(last, 5.7, 2.9);
    tl.fromTo(q('.ch3-meta'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, duration: 1, ease: 'expo.out', immediateRender: true }, 7.0)
      .fromTo(q('.ch3-title .split-char'), { yPercent: 115, rotateX: -80, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.022, duration: 1.2, ease: 'expo.out', immediateRender: true }, 7.2)
      .fromTo(q('.ch3-cta'), { opacity: 0, y: 30, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'back.out(1.6)', immediateRender: true }, 8.4)
      .to({}, { duration: 0.8 });

    const titles = ['', t('story.ch2Header'), t('story.ch3Eyebrow')];
    const st = useMotion().ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: () => `+=${window.innerHeight * (c.conditions?.mobile ? 3.6 : 4)}`,
      pin: true,
      scrub: reduced ? true : 1,
      animation: tl,
      invalidateOnRefresh: true,
      onUpdate(self) {
        const p = self.progress;
        const ch = p < 0.18 ? 0 : p < 0.62 ? 1 : 2;
        if (chapter.value !== ch) chapter.value = ch;
        headerTone.value = p < 0.14 ? 'light' : 'dark';
        headerTitle.value = titles[ch] ?? '';
      },
      onLeave() {
        chapter.value = 3;
        headerTitle.value = '';
      },
      onEnterBack() {
        chapter.value = 2;
        headerTitle.value = titles[2] ?? '';
        headerTone.value = 'dark';
      },
    });

    // Sichqoncha parallaksi: sahna 3D'da ozgina egiladi, nur fon bilan birga suriladi
    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      const rx = gsap.quickTo(q('.seq-tilt'), 'rotationX', { duration: 1.4, ease: 'power3.out' });
      const ry = gsap.quickTo(q('.seq-tilt'), 'rotationY', { duration: 1.4, ease: 'power3.out' });
      const tx = gsap.quickTo(q('.seq-tilt'), 'x', { duration: 1.6, ease: 'power3.out' });
      const glowX = gsap.quickTo(q('.glow'), 'xPercent', { duration: 2, ease: 'power3.out' });
      const onMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        ry(nx * 6); rx(-ny * 4); tx(nx * 10);
        glowX(nx * 12);
      };
      window.addEventListener('pointermove', onMove);
      return () => { window.removeEventListener('pointermove', onMove); st.kill(); };
    }
    return () => st.kill();
  });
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
  mm?.revert();
  ctx?.revert();
});
</script>

<template>
  <section id="top" ref="root" class="story relative h-[100svh] w-full overflow-hidden" :aria-label="t('story.ch1Eyebrow')">
    <!-- Fonlar -->
    <div class="grain absolute inset-0 overflow-hidden bg-wine">
      <div class="glow absolute top-[40%] left-[68%] size-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-full" />
    </div>
    <div class="cream absolute inset-0 bg-cream" style="clip-path: inset(100% 0% 0% 0%)" />

    <!-- Chap va o'ng relslar -->
    <div class="rail rail-left pointer-events-none absolute top-1/2 left-4 z-30 hidden -translate-y-1/2 flex-col items-center gap-4 sm:left-7 md:flex" :class="chapter === 0 ? 'text-cream' : 'text-ink'" data-reveal>
      <div class="h-4 overflow-hidden font-sans text-[0.68rem] font-medium tracking-[0.2em]">
        <Transition name="roll" mode="out-in"><span :key="chapterNo" class="block">{{ chapterNo }}</span></Transition>
      </div>
      <span class="rail-line block h-[18vh] w-px origin-top bg-current opacity-40" />
      <span class="eyebrow [writing-mode:vertical-rl] rotate-180 opacity-70">{{ t('story.section') }} {{ chapterNo }}</span>
    </div>
    <div class="rail pointer-events-none absolute top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col gap-3 sm:right-7 md:flex" data-reveal>
      <span
        v-for="i in 3"
        :key="i"
        class="block size-1.5 rounded-full transition-all duration-700"
        :class="[chapter === 0 ? 'bg-cream' : 'bg-ink', dotsActive === i - 1 ? 'h-5 opacity-100' : 'opacity-35']"
      />
    </div>

    <!-- 01 matn -->
    <div class="ch1 absolute top-[19vh] left-6 z-10 max-w-[92vw] text-cream sm:left-[9vw] md:top-[23vh]">
      <p class="ch1-eyebrow eyebrow mb-5 md:mb-7" data-reveal>{{ t('story.ch1Eyebrow') }}</p>
      <SplitText tag="h1" :text="t('story.ch1Title')" class="ch1-title display text-[clamp(3rem,6vw,6.6rem)]" />
      <SplitText tag="p" :text="t('story.ch1Text')" class="ch1-text mt-6 font-serif text-xl leading-snug opacity-90 md:mt-8 md:text-2xl" />
      <div class="ch1-cta relative z-30 mt-7 md:mt-9" data-reveal>
        <RButton :label="t('story.ch1Cta')" to="#menu" variant="cream" />
      </div>
    </div>

    <!-- 02 sarlavha -->
    <div class="ch2 pointer-events-none absolute top-[12vh] left-6 z-10 text-ink sm:left-[9vw] md:top-[15vh]">
      <SplitText tag="h2" chars :text="t('story.ch2Title')" class="display text-[clamp(2.3rem,5.2vw,5.4rem)]" />
    </div>

    <!-- 03 sarlavha va CTA -->
    <div class="ch3 pointer-events-none absolute inset-x-0 top-[12vh] z-30 px-6 text-center text-ink md:top-[11vh]">
      <p class="ch3-meta font-serif text-lg italic opacity-0">03</p>
      <p class="ch3-meta eyebrow mt-1 opacity-0">{{ t('story.ch3Eyebrow') }}</p>
      <SplitText tag="h2" chars :text="t('story.ch3Title')" class="ch3-title display mt-3 text-[clamp(2.3rem,5.6vw,5.8rem)]" />
    </div>
    <div class="ch3-cta absolute inset-x-0 bottom-[6vh] z-30 flex justify-center opacity-0">
      <RButton :label="t('story.ch3Cta')" to="#tables" variant="outline-ink" size="lg" />
    </div>

    <!-- Sahna: ugra harakati (video kadrlari) -->
    <div class="scene pointer-events-none absolute inset-0 z-20">
      <div class="seq-intro absolute inset-0">
        <div class="seq-float absolute inset-0">
          <div class="seq-tilt absolute inset-0">
            <div class="seq-shift absolute inset-0"><div class="seq-ballet absolute inset-0">
              <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
              <!-- Yorliqlar kadr bilan birga egiladi -->
              <div v-for="l in LABELS" :key="l.key" class="tag hidden md:block" :class="`tag-${l.side}`" :style="labelPos(l)">
                <svg class="tag-svg" viewBox="0 0 180 40" preserveAspectRatio="none"><path class="tag-path" pathLength="1" d="M0 38 L34 4 L180 4" /></svg>
                <span class="tag-dot" />
                <span class="tag-label"><span class="tag-text">{{ t(`story.${l.key}`) }}</span></span>
              </div>
            </div></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Pastga suring -->
    <div class="scroll-hint pointer-events-none absolute bottom-7 left-1/2 z-30 hidden -translate-x-1/2 flex-col items-center gap-3 text-cream md:flex" data-reveal>
      <span class="eyebrow opacity-70">{{ t('story.scroll') }}</span>
      <span class="hint-line relative block h-10 w-px overflow-hidden bg-cream/25"><span class="absolute inset-x-0 top-0 h-1/2 bg-cream" /></span>
    </div>
  </section>
</template>

<style scoped>
.scene { perspective: 1600px; }
.seq-tilt, .seq-shift, .seq-ballet { transform-style: preserve-3d; will-change: transform; }
/* JS ishga tushguncha keyingi boblar ko'rinmaydi (birinchi kadrda "sakrash" bo'lmasin) */
.tag-text, .ch2 :deep(.split-char), .ch3-title :deep(.split-char) { opacity: 0; }
.glow {
  background: radial-gradient(circle, rgb(170 60 52 / 0.55), rgb(106 26 28 / 0) 62%);
  filter: blur(8px);
}

/* Yorliqlar: nuqtadan chiziq chiqadi, matn uning ustida */
.tag { position: absolute; width: 11rem; height: 2.4rem; margin-top: -2.4rem; color: var(--color-ink); }
.tag-l { margin-left: -11rem; }
.tag-l .tag-svg { transform: scaleX(-1); }
.tag-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.tag-path { fill: none; stroke: currentColor; stroke-width: 1; vector-effect: non-scaling-stroke; stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0.7; }
.tag-dot { position: absolute; bottom: -3px; width: 6px; height: 6px; border-radius: 50%; background: currentColor; transform: scale(0); }
.tag-r .tag-dot { left: -3px; }
.tag-l .tag-dot { right: -3px; }
.tag-label { position: absolute; bottom: calc(100% - 0.35rem); overflow: hidden; white-space: nowrap; font-family: var(--font-serif); font-style: italic; font-size: 1.15rem; }
.tag-r .tag-label { left: 2.8rem; }
.tag-l .tag-label { right: 2.8rem; }
.tag-text { display: inline-block; padding: 0.05rem 0.55rem; border-radius: 999px; background: color-mix(in oklab, var(--color-cream, #f2ece2) 62%, transparent); backdrop-filter: blur(10px) saturate(1.4); -webkit-backdrop-filter: blur(10px) saturate(1.4); }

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
