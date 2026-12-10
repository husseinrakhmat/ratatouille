<script setup lang="ts">
/**
 * Blog hero (video 4, 1-kadr): chapda katta serif sarlavha, o'ngda ekrandan chiqib turgan katta likopcha.
 * Kirish: sarlavha qatorlari niqobdan ko'tariladi, lead so'zma-so'z tiniqlashadi,
 * tugma o'z nuqtasidan cho'zilib chiqadi, likopcha o'ngdan aylanib "dumalab" keladi.
 * Scroll: likopcha sekin aylanib chiqib ketadi, matn yuqoriga suriladi.
 * Sichqoncha: likopcha 3D egiladi (yorug'lik dog'i ham ergashadi).
 */
const { t } = useI18n();
const root = ref<HTMLElement>();
const plate = ref<HTMLElement>();
useFloaters(root, { immediate: true });

const leadWords = computed(() => t('blog.heroLead').split(' '));
let ctx: gsap.Context | undefined;
let off: (() => void) | undefined;

function explore() {
  useMotion().lenis.scrollTo('#stories', { duration: 1.6, offset: -40 });
}

onMounted(() => {
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  gsap.set(el.querySelectorAll('[data-hero]'), { autoAlpha: 0 });

  onIntroDone(() => {
    ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.set('[data-hero]', { autoAlpha: 1 })
        .from('.bh-plate-wrap', { xPercent: 70, rotate: 160, scale: 0.75, filter: 'blur(18px)', autoAlpha: 0, duration: reduced ? 0.3 : 2.1, clearProps: 'filter' }, 0)
        .from('.bh-shadow', { scale: 0.4, autoAlpha: 0, duration: 1.8 }, 0.2)
        .fromTo('.bh-eyebrow', { y: 14, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.9, clearProps: 'filter' }, 0.25)
        .from('.bh-title .line-inner', { yPercent: 115, rotate: 2.5, duration: 1.3, stagger: 0.12 }, 0.32)
        .from('.bh-lead-w', { y: 18, autoAlpha: 0, filter: 'blur(8px)', duration: 0.9, stagger: 0.06, clearProps: 'filter' }, 0.7)
        .fromTo('.bh-text', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.9)
        .from('.bh-cta', { scaleX: 0.18, scaleY: 0.7, autoAlpha: 0, transformOrigin: 'left center', duration: 1.1 }, 1.0)
        .from('.bh-cta .rb-inner', { autoAlpha: 0, x: -10, duration: 0.7 }, 1.35)
        .fromTo('.bh-scroll', { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1 }, 1.3)
        .fromTo('.bh-stamp', { scale: 0.5, rotate: -90, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 1.4 }, 1.1);

      if (reduced) return;
      gsap.to('.bh-plate-spin', { rotate: 360, duration: 140, ease: 'none', repeat: -1 });
      gsap.to('.bh-stamp-ring', { rotate: -360, duration: 30, ease: 'none', repeat: -1 });
      gsap.to('.bh-plate-wrap', {
        rotate: 40, yPercent: 18, xPercent: 10, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: 0.8 },
      });
      gsap.to('.bh-copy', {
        yPercent: -22, autoAlpha: 0.15, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: 0.8 },
      });
    }, el);

    if (reduced || !matchMedia('(pointer: fine)').matches || !plate.value) return;
    const rx = gsap.quickTo(plate.value, 'rotationX', { duration: 1.2, ease: 'expo.out' });
    const ry = gsap.quickTo(plate.value, 'rotationY', { duration: 1.2, ease: 'expo.out' });
    const move = (e: PointerEvent) => {
      const nx = e.clientX / innerWidth - 0.5;
      const ny = e.clientY / innerHeight - 0.5;
      rx(-ny * 14);
      ry(nx * 18);
      el.style.setProperty('--lx', `${50 + nx * 40}%`);
      el.style.setProperty('--ly', `${40 + ny * 40}%`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    off = () => window.removeEventListener('pointermove', move);
  });
});
onBeforeUnmount(() => {
  ctx?.revert();
  off?.();
});
</script>

<template>
  <section ref="root" class="bh relative min-h-[100svh] overflow-hidden pt-28 pb-20 sm:pt-32">
    <!-- ingredientlar -->
    <BlogFloat src="/images/blog/chili.webp" :depth="1.4" size="clamp(5rem,9vw,8.5rem)" class="top-[50%] left-[-2.5%] max-md:hidden" />
    <BlogFloat src="/images/blog/tomato.webp" :depth="0.8" size="clamp(3.5rem,6vw,6rem)" class="top-[15%] left-[44%] max-md:hidden" />
    <BlogFloat src="/images/blog/garlic.webp" :depth="0.6" size="clamp(3rem,4.5vw,4.5rem)" class="top-[68%] left-[47%]" />
    <BlogFloat src="/images/blog/pepper.webp" :depth="1.2" size="clamp(5rem,8vw,8rem)" class="right-[2%] bottom-[4%]" />
    <BlogFloat src="/images/blog/beef.webp" :depth="0.9" size="clamp(3.5rem,5vw,5.5rem)" class="bottom-[8%] left-[38%]" />

    <!-- katta likopcha -->
    <div class="bh-plate-zone" data-hero>
      <div class="bh-shadow" />
      <div class="bh-plate-wrap">
        <div ref="plate" class="bh-plate-tilt">
          <img src="/images/dishes/manti.webp" alt="" class="bh-plate-spin" fetchpriority="high" />
          <span class="bh-shine" />
        </div>
      </div>
    </div>

    <div class="bh-copy relative z-[2] max-w-[50rem] px-6 sm:px-[9vw]">
      <p class="bh-eyebrow eyebrow text-wine" data-hero>{{ t('blog.eyebrow') }}</p>
      <SplitText :text="t('blog.heroTitle')" tag="h1" class="bh-title mt-5 font-serif font-semibold text-ink" data-hero />
      <p class="mt-6 font-serif text-[clamp(1.5rem,2.4vw,2.2rem)] italic text-ink" :aria-label="t('blog.heroLead')" data-hero>
        <span v-for="(w, i) in leadWords" :key="i" class="bh-lead-w inline-block" aria-hidden="true">{{ w }}&nbsp;</span>
      </p>
      <p class="bh-text mt-4 max-w-[30rem] text-[0.95rem] leading-relaxed text-ink/65" data-hero>{{ t('blog.heroText') }}</p>
      <div class="mt-9" data-hero>
        <RButton class="bh-cta" :label="t('blog.explore')" variant="wine" @click="explore" />
      </div>
    </div>

    <!-- aylanuvchi muhr: "scroll" -->
    <button class="bh-stamp" type="button" data-hero data-cursor="link" :aria-label="t('blog.explore')" @click="explore">
      <svg viewBox="0 0 120 120" class="bh-stamp-ring" aria-hidden="true">
        <defs><path id="bh-circle" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs>
        <text><textPath href="#bh-circle" startOffset="0">RATATOUILLE · BLOG · RATATOUILLE · BLOG ·</textPath></text>
      </svg>
      <UIcon name="i-lucide-arrow-down" class="bh-stamp-arrow" />
    </button>

    <div class="bh-scroll" data-hero aria-hidden="true"><span /></div>
  </section>
</template>

<style scoped>
.bh-title {
  font-size: clamp(2.9rem, 5.2vw, 5.2rem);
  line-height: 1;
  letter-spacing: -0.02em;
}
.bh-plate-zone {
  position: absolute;
  top: 50%;
  right: -21vw;
  width: min(62vw, 58rem);
  aspect-ratio: 1;
  translate: 0 -50%;
  perspective: 1400px;
  z-index: 1;
}
.bh-shadow {
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(60 35 25 / 0.32), transparent);
  translate: -3% 7%;
  filter: blur(26px);
}
.bh-plate-wrap,
.bh-plate-tilt {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
}
.bh-plate-spin {
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
  pointer-events: none;
}
/* sichqonchaga ergashuvchi yumshoq yorug'lik dog'i */
.bh-shine {
  position: absolute;
  inset: 6%;
  border-radius: 50%;
  background: radial-gradient(circle at var(--lx, 40%) var(--ly, 35%), rgb(255 255 255 / 0.28), transparent 45%);
  mix-blend-mode: soft-light;
  pointer-events: none;
}
.bh-stamp {
  position: absolute;
  left: clamp(1.5rem, 9vw, 9rem);
  bottom: 2.5rem;
  z-index: 3;
  width: 6.5rem;
  height: 6.5rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--color-ink);
}
.bh-stamp-ring text {
  transition: fill 0.5s var(--ease-out-expo);
}
.bh-stamp:hover .bh-stamp-ring text {
  fill: var(--color-wine);
}
.bh-stamp-ring {
  position: absolute;
  inset: 0;
  font: 600 9.5px/1 var(--font-sans);
  letter-spacing: 0.32em;
  fill: currentColor;
}
.bh-stamp-arrow {
  width: 1.2rem;
  height: 1.2rem;
  animation: bh-nudge 2.2s var(--ease-in-out-quart) infinite;
}
@keyframes bh-nudge {
  0%, 100% { transform: translateY(-3px); }
  50% { transform: translateY(4px); }
}
.bh-scroll {
  position: absolute;
  left: 50%;
  bottom: 1.5rem;
  width: 1px;
  height: 3.5rem;
  background: rgb(42 26 23 / 0.15);
  overflow: hidden;
}
.bh-scroll span {
  position: absolute;
  inset: 0;
  background: var(--color-wine);
  animation: bh-drop 2.4s var(--ease-in-out-quart) infinite;
}
@keyframes bh-drop {
  0% { transform: translateY(-100%); }
  60%, 100% { transform: translateY(100%); }
}
@media (max-width: 767px) {
  .bh-plate-zone {
    top: auto;
    bottom: -18vw;
    right: -30vw;
    width: 95vw;
    translate: none;
  }
  .bh-stamp,
  .bh-scroll {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .bh-stamp-arrow,
  .bh-scroll span {
    animation: none;
  }
}
</style>
