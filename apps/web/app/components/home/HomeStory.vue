<script setup lang="ts">
/**
 * Bosh sahifa hikoyasi — scroll bilan boshqariladigan 3 bob (sahna mahkamlanadi):
 *   01 Lag'mon   — vino fon, vilkadagi lag'mon;
 *   02 Baleti    — krem parda ko'tariladi, ugra spiralga yoyiladi, ingredientlar 3D'da uchib chiqadi;
 *   03 Durdona   — hammasi likopchaga yig'iladi, "Stolingiz sizni kutmoqda".
 * Qatlamlar: tashqi element — scroll, ichki — kirish animatsiyasi, undan ichki — "suzish",
 * eng ichki — sichqoncha parallaksi. Shu sababli animatsiyalar bir-birini buzmaydi.
 */
const { t } = useI18n();
const introDone = useIntroDone();
const chapter = useStoryChapter();
const headerTitle = useHeaderTitle();
const headerTone = useHeaderTone();

type Ing = { key: 'beef' | 'pepper' | 'tomato' | 'chili' | 'garlic'; side: 'l' | 'r'; depth: number };
const ingredients: Ing[] = [
  { key: 'beef', side: 'l', depth: 1.2 },
  { key: 'pepper', side: 'r', depth: 0.8 },
  { key: 'tomato', side: 'l', depth: 1.5 },
  { key: 'chili', side: 'r', depth: 1.1 },
  { key: 'garlic', side: 'r', depth: 0.6 },
];

/** Joylashuv: x/y — markazdan vw/vh, s — balandlik vh. Kompyuter va telefon uchun alohida. */
const LAYOUT = {
  desktop: {
    fork: { x: 21, y: -9, h: 92 },
    spiral: { x: 0, y: 5, h: 84 },
    plate: { y: 20, w: 64, maxH: 66 },
    ing: {
      beef: { x: -15, y: -3, s: 14 },
      pepper: { x: 18, y: -22, s: 15 },
      tomato: { x: -27, y: 21, s: 13 },
      chili: { x: 20, y: 9, s: 17 },
      garlic: { x: 12, y: 31, s: 12 },
    },
  },
  mobile: {
    fork: { x: 16, y: 24, h: 48 },
    spiral: { x: 0, y: 9, h: 70 },
    plate: { y: 12, w: 128, maxH: 60 },
    ing: {
      beef: { x: -31, y: -9, s: 9 },
      pepper: { x: 31, y: -16, s: 9 },
      tomato: { x: -33, y: 20, s: 8 },
      chili: { x: 32, y: 13, s: 10 },
      garlic: { x: 22, y: 33, s: 8 },
    },
  },
} as const;

const root = ref<HTMLElement>();
const dotsActive = computed(() => Math.min(chapter.value, 2));
const chapterNo = computed(() => String(Math.min(chapter.value, 2) + 1).padStart(2, '0'));

let ctx: gsap.Context | undefined;
let mm: gsap.MatchMedia | undefined;

function playEntrance() {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  const q = gsap.utils.selector(el);
  const d = reduced ? 0.01 : 1;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.set(q('[data-reveal]'), { opacity: 1 })
    .fromTo(q('.glow'), { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 2.4 * d }, 0)
    .fromTo(q('.fork-intro'), { x: '45vw', y: '-70vh', rotate: 32, scale: 1.18, filter: 'blur(16px)' }, { x: 0, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)', duration: 2 * d }, 0.05)
    .fromTo(q('.ch1-eyebrow'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.22em', opacity: 1, duration: 1.6 * d }, 0.35)
    .fromTo(q('.ch1-title .line-inner'), { yPercent: 108, rotate: 5, transformOrigin: '0% 100%' }, { yPercent: 0, rotate: 0, stagger: 0.11, duration: 1.5 * d }, 0.4)
    .fromTo(q('.ch1-text .line-inner'), { yPercent: 105 }, { yPercent: 0, stagger: 0.08, duration: 1.2 * d }, 0.85)
    .fromTo(q('.ch1-cta'), { opacity: 0, y: 26, scale: 0.82 }, { opacity: 1, y: 0, scale: 1, duration: 1.4 * d, ease: 'elastic.out(1, 0.6)' }, 1.05)
    .fromTo(q('.rail'), { opacity: 0, x: (i: number) => (i === 0 ? -20 : 20) }, { opacity: 1, x: 0, duration: 1.2 * d }, 1.1)
    .fromTo(q('.rail-line'), { scaleY: 0 }, { scaleY: 1, duration: 1.4 * d, ease: 'expo.inOut' }, 1.1)
    .fromTo(q('.scroll-hint'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1 * d }, 1.4);

  if (reduced) return;
  // "Jonli" tafsilotlar: vilka sekin suzadi, sous tomchisi vaqti-vaqti bilan tushadi
  gsap.to(q('.fork-float'), { y: -14, rotate: -1.6, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.timeline({ repeat: -1, repeatDelay: 2.6, delay: 2.4 })
    .fromTo(q('.drip'), { scaleY: 0.2, scaleX: 1, y: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.9, ease: 'power1.in' })
    .to(q('.drip'), { scaleY: 1.5, scaleX: 0.8, y: '22vh', opacity: 0, duration: 0.75, ease: 'power2.in' });
}

function build() {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  const q = gsap.utils.selector(el);
  const vw = (n: number) => (window.innerWidth * n) / 100;
  const vh = (n: number) => (window.innerHeight * n) / 100;

  mm = gsap.matchMedia();
  mm.add({ mobile: '(max-width: 767px)', desktop: '(min-width: 768px)' }, (c) => {
    const L = c.conditions?.mobile ? LAYOUT.mobile : LAYOUT.desktop;

    // Statik o'lchamlar (CSS o'zgaruvchilari orqali)
    el.style.setProperty('--fork-h', `${L.fork.h}vh`);
    el.style.setProperty('--spiral-h', `${L.spiral.h}vh`);
    el.style.setProperty('--plate-w', `min(${L.plate.w}vw, ${L.plate.maxH * 1.5}vh)`);
    ingredients.forEach((ing) => el.style.setProperty(`--s-${ing.key}`, `${L.ing[ing.key].s}vh`));

    const center = { xPercent: -50, yPercent: -50, left: '50%', top: '50%' };
    gsap.set(q('.fork-wrap'), { ...center, x: () => vw(L.fork.x), y: () => vh(L.fork.y) });
    gsap.set(q('.spiral-wrap'), center);
    gsap.set(q('.plate-wrap'), center);
    gsap.set(q('.ing'), center);

    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });

    // ── 01 → 02: krem parda ko'tariladi, vilka chiqib ketadi, ugra spiralga yoyiladi
    tl.to(q('.ch1'), { y: () => -vh(16), opacity: 0, duration: 1.4, ease: 'power2.in' }, 0)
      .to(q('.scroll-hint'), { opacity: 0, y: 20, duration: 0.5 }, 0)
      .to(q('.glow'), { opacity: 0, scale: 1.4, duration: 1.6 }, 0.2)
      .fromTo(q('.cream'), { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.2, ease: 'power3.inOut' }, 0.35)
      .to(q('.fork-wrap'), { x: () => vw(L.fork.x + 8), y: () => -vh(140), rotate: -16, autoAlpha: 0, duration: 2.3, ease: 'power3.in' }, 0.3)
      .fromTo(
        q('.spiral-wrap'),
        { x: () => vw(L.fork.x - 4), y: () => vh(L.fork.y + 4), scale: 0.32, rotate: 28, opacity: 0, clipPath: 'inset(-12% -80% 100% -80%)' },
        { x: () => vw(L.spiral.x), y: () => vh(L.spiral.y), scale: 1, rotate: 0, opacity: 1, clipPath: 'inset(-12% -80% -12% -80%)', duration: 2.5, ease: 'power3.inOut', immediateRender: true },
        0.75,
      )
      .fromTo(q('.ch2 .split-char'), { yPercent: 115, rotateX: -75, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.035, duration: 1.1, ease: 'expo.out', immediateRender: true }, 2.05);

    // ── 02: ingredientlar baleti — markazdan 3D'da uchib chiqadi, yorliqlar chiziladi
    ingredients.forEach((ing, i) => {
      const p = L.ing[ing.key];
      const rx = gsap.utils.random(-60, 60, 1);
      const ry = gsap.utils.random(-70, 70, 1);
      tl.fromTo(
        q(`.ing-${ing.key}`),
        { x: () => vw(p.x * 0.15), y: () => vh(L.spiral.y + p.y * 0.2), z: -600, scale: 0.15, rotateX: rx, rotateY: ry, rotateZ: gsap.utils.random(-90, 90), opacity: 0, filter: 'blur(10px)' },
        { x: () => vw(p.x), y: () => vh(p.y), z: 0, scale: 1, rotateX: 0, rotateY: 0, rotateZ: 0, opacity: 1, filter: 'blur(0px)', duration: 2, ease: 'expo.out', immediateRender: true },
        2.45 + i * 0.16,
      );
      tl.fromTo(q(`.ing-${ing.key} .tag-path`), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', immediateRender: true }, 3.5 + i * 0.14)
        .fromTo(q(`.ing-${ing.key} .tag-text`), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out', immediateRender: true }, 3.85 + i * 0.14);
    });
    tl.fromTo(q('.spiral-tag .tag-path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, immediateRender: true }, 3.3)
      .fromTo(q('.spiral-tag .tag-text'), { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out', immediateRender: true }, 3.6)
      .to(q('.spiral-img'), { rotate: -4, scale: 1.04, duration: 3, ease: 'sine.inOut' }, 3);

    // ── 02 → 03: hammasi likopchaga yig'iladi
    tl.to(q('.tag'), { opacity: 0, duration: 0.5 }, 6)
      .to(q('.ch2 .split-char'), { yPercent: -115, opacity: 0, stagger: 0.012, duration: 0.7, ease: 'power3.in' }, 6)
      .to(q('.spiral-wrap'), { y: () => vh(L.plate.y - 2), scaleY: 0.22, scaleX: 0.75, opacity: 0, duration: 1.9, ease: 'power3.in' }, 6.25);
    ingredients.forEach((ing, i) => {
      tl.to(q(`.ing-${ing.key}`), { x: () => vw(gsap.utils.random(-6, 6)), y: () => vh(L.plate.y - 4), scale: 0.22, rotateZ: gsap.utils.random(-140, 140), opacity: 0, duration: 1.7, ease: 'power2.in' }, 6.15 + i * 0.07);
    });
    tl.fromTo(
      q('.plate-wrap'),
      { x: 0, y: () => vh(75), scale: 0.82, rotateX: 42, opacity: 0 },
      { y: () => vh(L.plate.y), scale: 1, rotateX: 0, opacity: 1, duration: 2.5, ease: 'expo.out', immediateRender: true },
      7.0,
    )
      .fromTo(q('.ch3-meta'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.12, duration: 1, ease: 'expo.out', immediateRender: true }, 7.35)
      .fromTo(q('.ch3-title .split-char'), { yPercent: 115, rotateX: -80, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.022, duration: 1.2, ease: 'expo.out', immediateRender: true }, 7.55)
      .fromTo(q('.ch3-cta'), { opacity: 0, y: 30, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'back.out(1.6)', immediateRender: true }, 8.5)
      .to({}, { duration: 0.8 });

    const titles = ['', t('story.ch2Header'), t('story.ch3Eyebrow')];
    gsap.utils.toArray<HTMLElement>(q('.tag-path')).forEach((p) => p.setAttribute('pathLength', '1'));

    const st = useMotion().ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: () => `+=${window.innerHeight * (c.conditions?.mobile ? 3.4 : 3.8)}`,
      pin: true,
      scrub: reduced ? true : 1.1,
      animation: tl,
      invalidateOnRefresh: true,
      onUpdate(self) {
        const p = self.progress;
        const ch = p < 0.18 ? 0 : p < 0.64 ? 1 : 2;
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

    // Sichqoncha parallaksi: har qatlam o'z chuqurligida, 3D egilish bilan
    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      const qt = (sel: string, prop: string, dur = 1.2) => gsap.quickTo(q(sel), prop, { duration: dur, ease: 'power3.out' });
      const forkRY = qt('.fork-tilt', 'rotateY');
      const forkRX = qt('.fork-tilt', 'rotateX');
      const plateRY = qt('.plate-tilt', 'rotateY');
      const plateRX = qt('.plate-tilt', 'rotateX');
      const spiralX = qt('.spiral-tilt', 'x', 1.6);
      const glowX = qt('.glow', 'xPercent', 2);
      const ingMoves = ingredients.map((ing) => ({
        ing,
        x: qt(`.ing-${ing.key} .ing-tilt`, 'x', 1.4),
        y: qt(`.ing-${ing.key} .ing-tilt`, 'y', 1.4),
        r: qt(`.ing-${ing.key} .ing-tilt`, 'rotateY', 1.4),
      }));
      const onMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        forkRY(nx * 10); forkRX(-ny * 7);
        plateRY(nx * 7); plateRX(-ny * 6);
        spiralX(nx * 14);
        glowX(nx * 12);
        ingMoves.forEach(({ ing, x, y, r }) => { x(nx * 26 * ing.depth); y(ny * 20 * ing.depth); r(nx * 18 * ing.depth); });
      };
      window.addEventListener('pointermove', onMove);
      return () => { window.removeEventListener('pointermove', onMove); st.kill(); };
    }
    return () => st.kill();
  });

  // Ingredientlarning doimiy "nafas olishi" (scroll qatlamiga tegmaydi)
  if (!reduced) {
    gsap.utils.toArray<HTMLElement>(q('.ing-float')).forEach((f, i) => {
      gsap.to(f, { y: gsap.utils.random(-14, -6), rotate: gsap.utils.random(-6, 6), duration: gsap.utils.random(2.6, 4), ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.3 });
    });
  }
}

onMounted(() => {
  const { gsap } = useMotion();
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
  mm?.revert();
  ctx?.revert();
});
</script>

<template>
  <section id="top" ref="root" class="story relative h-[100svh] w-full overflow-hidden" :aria-label="t('story.ch1Eyebrow')">
    <!-- Fonlar -->
    <div class="grain absolute inset-0 overflow-hidden bg-wine">
      <div class="glow absolute top-1/2 left-[62%] size-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-full" />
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
      <div class="ch1-cta mt-7 md:mt-9" data-reveal>
        <RButton :label="t('story.ch1Cta')" to="#menu" variant="cream" />
      </div>
    </div>

    <!-- 02 sarlavha -->
    <div class="ch2 pointer-events-none absolute top-[12vh] left-6 z-10 text-ink sm:left-[9vw] md:top-[15vh]">
      <SplitText tag="h2" chars :text="t('story.ch2Title')" class="display text-[clamp(2.3rem,5.2vw,5.4rem)]" />
    </div>

    <!-- 03 sarlavha va CTA -->
    <div class="ch3 pointer-events-none absolute inset-x-0 top-[12vh] z-10 px-6 text-center text-ink md:top-[11vh]">
      <p class="ch3-meta font-serif text-lg italic opacity-0">03</p>
      <p class="ch3-meta eyebrow mt-1 opacity-0">{{ t('story.ch3Eyebrow') }}</p>
      <SplitText tag="h2" chars :text="t('story.ch3Title')" class="ch3-title display mt-3 text-[clamp(2.3rem,5.6vw,5.8rem)]" />
    </div>
    <div class="ch3-cta absolute inset-x-0 bottom-[6vh] z-30 flex justify-center opacity-0">
      <RButton :label="t('story.ch3Cta')" to="#visit" variant="outline-ink" size="lg" />
    </div>

    <!-- Sahna (3D) -->
    <div class="scene pointer-events-none absolute inset-0 z-20">
      <div class="fork-wrap absolute">
        <div class="fork-intro">
          <div class="fork-float">
            <div class="fork-tilt relative">
              <img src="/images/home/fork.webp" alt="" class="fork-img" width="847" height="1125" fetchpriority="high" draggable="false">
              <span class="drip" />
            </div>
          </div>
        </div>
      </div>

      <div class="spiral-wrap absolute">
        <div class="spiral-tilt relative">
          <img src="/images/home/spiral.webp" alt="" class="spiral-img" width="338" height="1300" draggable="false">
          <div class="tag spiral-tag tag-l hidden md:block" style="right: 70%; top: 62%">
            <svg class="tag-svg" viewBox="0 0 180 40" preserveAspectRatio="none"><path class="tag-path" d="M0 38 L34 4 L180 4" /></svg>
            <span class="tag-label"><span class="tag-text">{{ t('story.noodles') }}</span></span>
          </div>
        </div>
      </div>

      <div v-for="ing in ingredients" :key="ing.key" class="ing absolute" :class="`ing-${ing.key}`">
        <div class="ing-float">
          <div class="ing-tilt">
            <img :src="`/images/home/${ing.key}.webp`" alt="" class="ing-img" :style="{ height: `var(--s-${ing.key})` }" draggable="false">
          </div>
        </div>
        <div class="tag hidden md:block" :class="`tag-${ing.side}`">
          <svg class="tag-svg" viewBox="0 0 180 40" preserveAspectRatio="none"><path class="tag-path" d="M0 38 L34 4 L180 4" /></svg>
          <span class="tag-label"><span class="tag-text">{{ t(`story.${ing.key}`) }}</span></span>
        </div>
      </div>

      <div class="plate-wrap absolute">
        <div class="plate-tilt">
          <img src="/images/home/plate.webp" alt="" class="plate-img" width="1536" height="1024" draggable="false">
        </div>
      </div>
    </div>

    <!-- Pastga suring -->
    <div class="scroll-hint pointer-events-none absolute bottom-7 left-1/2 z-30 hidden md:flex -translate-x-1/2 flex-col items-center gap-3 text-cream" data-reveal>
      <span class="eyebrow opacity-70">{{ t('story.scroll') }}</span>
      <span class="hint-line relative block h-10 w-px overflow-hidden bg-cream/25"><span class="absolute inset-x-0 top-0 h-1/2 bg-cream" /></span>
    </div>
  </section>
</template>

<style scoped>
.scene { perspective: 1400px; transform-style: preserve-3d; }
/* JS ishga tushguncha keyingi boblar ko'rinmaydi (birinchi kadrda "sakrash" bo'lmasin) */
.spiral-wrap, .plate-wrap, .ing, .tag-text, .ch2 :deep(.split-char), .ch3-title :deep(.split-char) { opacity: 0; }
.fork-wrap { left: 50%; top: 50%; transform: translate(calc(-50% + 21vw), calc(-50% - 9vh)); }
@media (max-width: 767px) { .fork-wrap { transform: translate(calc(-50% + 16vw), calc(-50% + 24vh)); } }
.glow {
  background: radial-gradient(circle, rgb(170 60 52 / 0.55), rgb(106 26 28 / 0) 62%);
  filter: blur(8px);
}
.fork-img { height: var(--fork-h, 92vh); width: auto; max-width: none; filter: drop-shadow(0 40px 50px rgb(30 4 6 / 0.45)); }
.fork-tilt, .plate-tilt, .ing-tilt { transform-style: preserve-3d; will-change: transform; }
.drip {
  position: absolute;
  left: 23.6%;
  top: 95.5%;
  width: 0.9vh;
  height: 1.6vh;
  border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
  background: radial-gradient(circle at 35% 35%, #e0503c, #9b1c14 70%);
  transform-origin: 50% 0;
  opacity: 0;
}
.spiral-img { height: var(--spiral-h, 84vh); width: auto; max-width: none; filter: drop-shadow(0 30px 40px rgb(60 30 10 / 0.18)); }
.plate-img {
  width: var(--plate-w, 64vw);
  max-width: none;
  height: auto;
  -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 86%, transparent 100%);
  mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 86%, transparent 100%);
}
.ing-img {
  width: auto;
  max-width: none;
  pointer-events: auto;
  filter: drop-shadow(0 22px 26px rgb(60 30 10 / 0.22));
  transition: transform 0.9s var(--ease-out-expo), filter 0.9s var(--ease-out-expo);
}
.ing-img:hover { transform: scale(1.12) rotate(-8deg); filter: drop-shadow(0 34px 34px rgb(60 30 10 / 0.3)); }

/* Yorliqlar: chiziq chiziladi, matn uning ustida */
.tag { position: absolute; top: 40%; width: 13rem; height: 2.5rem; color: var(--color-ink); }
.tag-r { left: 82%; }
.tag-l { right: 82%; }
.tag-l .tag-svg { transform: scaleX(-1); }
.tag-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.tag-path { fill: none; stroke: currentColor; stroke-width: 1; vector-effect: non-scaling-stroke; stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0.7; }
.tag-label { position: absolute; bottom: calc(100% - 0.35rem); overflow: hidden; white-space: nowrap; font-family: var(--font-serif); font-style: italic; font-size: 1.2rem; }
.tag-r .tag-label { left: 3.4rem; }
.tag-l .tag-label { right: 3.4rem; }
.tag-text { display: inline-block; }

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
