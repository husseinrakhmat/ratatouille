<script setup lang="ts">
/**
 * Spiral galereya. Oshxona lavhalari sarlavha atrofida vintsimon (spiral) yo'l bo'ylab aylanadi:
 * oldingi kartalar sarlavha ustidan, orqadagilari uning ortidan o'tadi. Bo'lim ekranga
 * mahkamlanadi va scroll spiralni buradi; tez aylantirsangiz kartalar shamoldagidek qiyshayadi.
 * Hech kim tegmasa ham spiral juda sekin aylanib turadi.
 */
const { t } = useI18n();

const CARDS = [
  { src: '/images/home/fx/cat-osh.webp', kind: 'photo' },
  { src: '/images/dishes/manti.webp', kind: 'plate' },
  { src: '/images/home/fx/cat-lagmon.webp', kind: 'photo' },
  { src: '/images/home/fx/tandir.webp', kind: 'photo' },
  { src: '/images/dishes/ratatouille.webp', kind: 'plate' },
  { src: '/images/home/fx/cat-manti.webp', kind: 'photo' },
  { src: '/images/home/fx/dastarkhan.webp', kind: 'photo' },
  { src: '/images/dishes/osh.webp', kind: 'plate' },
  { src: '/images/home/fx/cat-cezar.webp', kind: 'photo' },
  { src: '/images/dishes/lagmon.webp', kind: 'plate' },
  { src: '/images/home/fx/cat-ratatouille.webp', kind: 'photo' },
  { src: '/images/dishes/cezar.webp', kind: 'plate' },
] as const;

const root = ref<HTMLElement>();
const orbit = ref<HTMLElement>();
let ctx: gsap.Context | undefined;
let cleanup: (() => void) | undefined;

onMounted(() => {
  const { gsap, ScrollTrigger, reduced } = useMotion();
  const el = root.value!;
  const cards = [...orbit.value!.querySelectorAll<HTMLElement>('.sp-card')];
  const N = cards.length;
  const st = { progress: 0, drift: 0, skew: 0, open: 0 };
  let w = el.clientWidth;
  let h = el.clientHeight;
  const onResize = () => {
    w = el.clientWidth;
    h = el.clientHeight;
  };
  addEventListener('resize', onResize);

  /** Har kadrda kartalarni vint bo'ylab joylaymiz (3D proyeksiya qo'lda). */
  const place = () => {
    const mobile = w < 768;
    const R = Math.min(w * (mobile ? 0.42 : 0.36), 560) * (0.6 + 0.4 * st.open);
    const span = h * (mobile ? 1.15 : 1.25);
    const P = 1100;
    cards.forEach((c, i) => {
      const u = (((i / N + st.progress * 0.55 + st.drift) % 1) + 1) % 1;
      const a = u * Math.PI * 4 + Math.PI / 2;
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      const y = (u - 0.5) * span;
      const s = P / (P - z * 0.5);
      const edge = Math.min(1, u / 0.12, (1 - u) / 0.12);
      const front = z > 0;
      c.style.transform = `translate3d(${x * s}px, ${y * s}px, 0) scale(${s * (0.55 + 0.45 * st.open)}) rotateY(${-Math.cos(a) * 18}deg) skewY(${st.skew}deg)`;
      c.style.opacity = String(Math.max(0, edge) * (front ? 0.96 : 0.35 + 0.3 * (1 + z / R)) * st.open);
      c.style.zIndex = front ? '3' : '1';
      c.style.setProperty('--dim', front ? '1' : String(0.55 + 0.3 * (1 + z / R)));
    });
  };

  if (reduced) {
    st.open = 1;
    st.progress = 0.1;
    place();
    cleanup = () => removeEventListener('resize', onResize);
    return;
  }

  ctx = gsap.context(() => {
    gsap.set('.sp-in', { autoAlpha: 0 });
    const intro = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 55%', once: true }, defaults: { ease: 'expo.out' } });
    intro
      .to(st, { open: 1, duration: 2.2, ease: 'expo.out' }, 0)
      .fromTo('.sp-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 }, 0.3)
      .fromTo('.sp-title .split-char', { yPercent: 110, rotate: 8 }, { yPercent: 0, rotate: 0, duration: 1.2, stagger: 0.018 }, 0.35)
      .fromTo('.sp-in', { y: 18, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter' }, 0.8);

    let lastP = 0;
    const skewTo = gsap.quickTo(st, 'skew', { duration: 0.8, ease: 'power3.out' });
    ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: '+=160%',
      pin: true,
      scrub: true,
      onUpdate: (self) => {
        st.progress = self.progress;
        // tezlik bo'yicha qiyshayish: tez aylantirilsa spiral "shamolda egiladi"
        const v = (self.progress - lastP) * 600;
        lastP = self.progress;
        skewTo(Math.max(-6, Math.min(6, v)));
      },
    });
  }, el);

  let visible = false;
  const io = new IntersectionObserver(([en]) => (visible = !!en?.isIntersecting));
  io.observe(el);
  const tick = () => {
    if (!visible) return;
    st.drift += 0.00022;
    place();
  };
  gsap.ticker.add(tick);
  cleanup = () => {
    io.disconnect();
    removeEventListener('resize', onResize);
    gsap.ticker.remove(tick);
  };
});
onBeforeUnmount(() => {
  cleanup?.();
  ctx?.revert();
});
</script>

<template>
  <section ref="root" data-tone="dark" class="sp grain relative h-svh min-h-[40rem] overflow-hidden bg-cream text-ink">
    <div ref="orbit" class="sp-orbit" aria-hidden="true">
      <figure v-for="(c, i) in CARDS" :key="i" class="sp-card" :class="`is-${c.kind}`">
        <img :src="c.src" alt="" loading="lazy" draggable="false" />
      </figure>
    </div>

    <div class="sp-center pointer-events-none relative z-[4] flex h-full flex-col items-center justify-center px-6 text-center">
      <p class="sp-eyebrow eyebrow text-wine">{{ t('spiral.eyebrow') }}</p>
      <SplitText :text="t('spiral.title')" tag="h2" chars class="sp-title display mt-5 text-[clamp(2.8rem,7vw,7.5rem)]" />
      <p class="sp-in mt-6 max-w-[26rem] text-[0.95rem] leading-relaxed text-ink/65">{{ t('spiral.lead') }}</p>
      <div class="sp-in pointer-events-auto mt-8">
        <RButton :label="t('spiral.cta')" to="/blog" variant="outline-ink" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.sp-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
}
.sp-card {
  --dim: 1;
  position: absolute;
  left: clamp(-5.25rem, -6.5vw, -3.4rem);
  top: clamp(-6.45rem, -8vw, -4.2rem);
  width: clamp(6.8rem, 13vw, 10.5rem);
  aspect-ratio: 13 / 16;
  margin: 0;
  border-radius: 1rem;
  overflow: hidden;
  opacity: 0;
  will-change: transform, opacity;
  box-shadow: 0 30px 50px -30px rgb(42 26 23 / 0.55);
  filter: brightness(var(--dim));
}
.sp-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
}
.sp-card.is-plate {
  background: radial-gradient(circle at 50% 40%, #8a2a27, #4a0f12 75%);
}
.sp-card.is-plate img {
  object-fit: contain;
  padding: 10%;
  filter: drop-shadow(0 14px 18px rgb(0 0 0 / 0.45));
}
.sp-title :deep(.split-char) {
  display: inline-block;
}
/* sarlavha kartalar ustida: qog'oz rangli yumshoq halo bilan o'qiladi */
.sp-center :is(h2, p) {
  text-shadow: 0 0 1.4rem rgb(239 231 217 / 0.9), 0 0 0.3rem rgb(239 231 217 / 0.7);
}
</style>
