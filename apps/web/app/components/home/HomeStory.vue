<script setup lang="ts">
/**
 * Bosh sahifa hikoyasi — scroll bilan boshqariladigan 3 bob (sahna mahkamlanadi):
 *   01 Lag'mon   — vino fon, vilkadagi lag'mon;
 *   02 Baleti    — krem parda ko'tariladi, ugra vilkadan sirpanib tushadi, eshilib spiralga aylanadi,
 *                  ingredientlar portlab chiqadi;
 *   03 Durdona   — spiral aylanib, likopchaga o'ralib tushadi, "Stolingiz sizni kutmoqda".
 * Ugra, vilka, ingredientlar va likopcha — Three.js'dagi haqiqiy 3D sahna (~/lib/lagmon3d):
 * har kadr ekranning o'z o'lchamida chiziladi, shuning uchun har qanday monitorda tiniq.
 * GSAP ScrollTrigger sahna holatini (play.p) scroll'ga bog'laydi: oldinga — oldinga, orqaga — orqaga.
 * Qatlamlar: tashqi element — kirish animatsiyasi, ichki — "suzish"; sichqoncha 3D kamerani siljitadi.
 */
const { t } = useI18n();
const introDone = useIntroDone();
const chapter = useStoryChapter();
const headerTitle = useHeaderTitle();
const headerTone = useHeaderTone();

/** Ingredient yorliqlari: 3D sahnadagi bo'lakka bog'langan (nuqta har kadrda hisoblanadi) va yozuv tomoni. */
const LABELS = [
  { key: 'noodles', side: 'l' },
  { key: 'tomato', side: 'l' },
  { key: 'beef', side: 'l' },
  { key: 'chili', side: 'r' },
  { key: 'pepper', side: 'r' },
  { key: 'garlic', side: 'r' },
] as const;

const root = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const tagEls = ref<HTMLElement[]>([]);
const fallback = ref(false);
const dotsActive = computed(() => Math.min(chapter.value, 2));
const chapterNo = computed(() => String(Math.min(chapter.value, 2) + 1).padStart(2, '0'));

let ctx: gsap.Context | undefined;
let mm: gsap.MatchMedia | undefined;

// ── 3D sahna (Three.js) ───────────────────────────────────────────
/** Timeline shu ikki qiymatni suradi: p — 0 (vilka) → 1 (spiral) → 2 (likopcha), spin — balet. */
const play = { p: 0, spin: 0 };
let scene: import('~/lib/lagmon3d').LagmonScene | null = null;
let io: IntersectionObserver | undefined;
let ro: ResizeObserver | undefined;

async function mountScene() {
  const c = canvas.value;
  if (!c) return;
  const { reduced } = useMotion();
  const { createLagmonScene } = await import('~/lib/lagmon3d');
  if (!canvas.value) return; // sahifadan chiqib ketilgan
  scene = createLagmonScene(c, play, {
    reduced,
    onFrame(points) {
      tagEls.value.forEach((el, i) => {
        const pt = points[LABELS[i]!.key];
        if (pt) el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0)`;
      });
    },
  });
  if (!scene) { fallback.value = true; return; }
  ro = new ResizeObserver(() => scene?.resize());
  ro.observe(c);
  // Ko'rinmay qolganda GPU dam oladi
  io = new IntersectionObserver(([e]) => scene?.setActive(!!e?.isIntersecting), { rootMargin: '10% 0px' });
  io.observe(root.value!);
}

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

  mm = gsap.matchMedia();
  mm.add({ mobile: '(max-width: 767px)', desktop: '(min-width: 768px)' }, (c) => {
    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });

    // ── 01 → 02: krem parda ko'tariladi, ugra vilkadan sirpanib tushadi va eshiladi
    tl.to(q('.ch1'), { y: () => -window.innerHeight * 0.16, opacity: 0, duration: 1.4, ease: 'power2.in' }, 0)
      .to(q('.scroll-hint'), { opacity: 0, y: 20, duration: 0.5 }, 0)
      .to(q('.glow'), { opacity: 0, scale: 1.4, duration: 1.6 }, 0.2)
      .fromTo(q('.cream'), { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.2, ease: 'power3.inOut' }, 0.35)
      .fromTo(q('.ch2 .split-char'), { yPercent: 115, rotateX: -75, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.035, duration: 1.1, ease: 'expo.out', immediateRender: true }, 2.05);
    tl.to(play, { p: 1, duration: 3.1, ease: 'none' }, 0.15);

    // ── 02: ingredientlar baleti — yorliq chiziqlari chiziladi, matn ko'tariladi
    if (!c.conditions?.mobile) {
      gsap.utils.toArray<HTMLElement>(q('.tag')).forEach((tag, i) => {
        tl.fromTo(tag.querySelector('.tag-path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut', immediateRender: true }, 3.3 + i * 0.12)
          .fromTo(tag.querySelector('.tag-dot'), { scale: 0 }, { scale: 1, duration: 0.5, ease: 'back.out(3)', immediateRender: true }, 3.25 + i * 0.12)
          .fromTo(tag.querySelector('.tag-text'), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out', immediateRender: true }, 3.6 + i * 0.12);
      });
    }
    // Balet: spiral o'z o'qi atrofida sekin aylanadi, ingredientlar orbitada suzadi (yorliqlar ular bilan yuradi)
    tl.fromTo(play, { spin: 0 }, { spin: 1, duration: 3.4, ease: 'sine.inOut', immediateRender: false }, 2.6);

    // ── 02 → 03: yorliqlar ketadi, spiral aylanib likopchaga o'raladi
    tl.to(q('.tag'), { opacity: 0, duration: 0.5 }, 5.5)
      .to(q('.ch2 .split-char'), { yPercent: -115, opacity: 0, stagger: 0.012, duration: 0.7, ease: 'power3.in' }, 5.6);
    tl.to(play, { p: 2, duration: 2.9, ease: 'none' }, 5.7);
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

    // Sichqoncha parallaksi: 3D kamera ozgina siljiydi (haqiqiy chuqurlik), nur fon bilan birga suriladi
    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      const glowX = gsap.quickTo(q('.glow'), 'xPercent', { duration: 2, ease: 'power3.out' });
      const onMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        scene?.setPointer(nx, ny);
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
  mountScene();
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
  io?.disconnect();
  ro?.disconnect();
  scene?.dispose();
  scene = null;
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

    <!-- Sahna: ugra harakati (Three.js — har kadr ekran o'lchamida chiziladi) -->
    <div class="scene pointer-events-none absolute inset-0 z-20">
      <div class="seq-intro absolute inset-0">
        <div class="seq-float absolute inset-0">
          <canvas v-show="!fallback" ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
          <img v-if="fallback" src="/images/home/plate.webp" alt="" class="absolute top-1/2 left-1/2 w-[min(70vw,46rem)] -translate-x-1/2 -translate-y-1/2" />
          <!-- Yorliqlar 3D bo'lakka ergashadi -->
          <div v-for="l in LABELS" :key="l.key" ref="tagEls" class="tag hidden md:block" :class="`tag-${l.side}`">
            <div class="tag-box">
              <svg class="tag-svg" viewBox="0 0 180 40" preserveAspectRatio="none"><path class="tag-path" pathLength="1" d="M0 38 L34 4 L180 4" /></svg>
              <span class="tag-dot" />
              <span class="tag-label"><span class="tag-text">{{ t(`story.${l.key}`) }}</span></span>
            </div>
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
/* JS ishga tushguncha keyingi boblar ko'rinmaydi (birinchi kadrda "sakrash" bo'lmasin) */
.tag-text, .ch2 :deep(.split-char), .ch3-title :deep(.split-char) { opacity: 0; }
.glow {
  background: radial-gradient(circle, rgb(170 60 52 / 0.55), rgb(106 26 28 / 0) 62%);
  filter: blur(8px);
}

/* Yorliqlar: nuqtadan chiziq chiqadi, matn uning ustida */
.tag { position: absolute; top: 0; left: 0; width: 0; height: 0; color: var(--color-ink); will-change: transform; }
.tag-box { position: absolute; width: 11rem; height: 2.4rem; top: -2.4rem; left: 0; }
.tag-l .tag-box { left: -11rem; }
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
