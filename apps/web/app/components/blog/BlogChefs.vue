<script setup lang="ts">
import type { Locale } from '@ratatouille/shared/i18n';
import { tr } from '~/data/blog';

/**
 * "Let's see what others say" → oshpazlar so'zi (soxta mijoz sharhlari o'rniga haqiqiy jamoa).
 * Chapda katta likopcha ekran chetidan chiqib turadi; almashganda eskisi aylanib pastga dumalaydi,
 * yangisi yuqoridan aylanib keladi. Iqtibos so'zma-so'z xiralikdan tiniqlashadi.
 * Pastdagi kichik likopchalar — tanlagich; faolining atrofida 8 soniyalik taymer halqasi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const root = ref<HTMLElement>();
useFloaters(root);

const { chefs: CHEFS } = useBlog();
const active = ref(0);
const shown = ref(0);
const chef = computed(() => CHEFS.value[shown.value] ?? CHEFS.value[0]);
const words = computed(() => (chef.value ? tr(chef.value.quote, lang.value).split(' ') : []));
const paused = ref(false);
const AUTOPLAY = 8;

let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
let timer: gsap.core.Tween | undefined;
let busy = false;
const progress = reactive({ v: 0 });

function startTimer() {
  timer?.kill();
  if (!motion || motion.reduced) return;
  progress.v = 0;
  timer = motion.gsap.to(progress, { v: 1, duration: AUTOPLAY, ease: 'none', onComplete: () => go((active.value + 1) % CHEFS.value.length) });
  if (paused.value) timer.pause();
}

async function go(i: number) {
  if (i === active.value || busy || !motion) return;
  busy = true;
  const { gsap } = motion;
  const dir = i > active.value ? 1 : -1;
  active.value = i;
  const el = root.value!;
  await new Promise<void>((done) => {
    gsap.timeline({ onComplete: done, defaults: { ease: 'power2.in' } })
      .to(el.querySelector('.bc-plate'), { rotate: dir * 140, yPercent: 60, xPercent: -20, autoAlpha: 0, duration: 0.55 }, 0)
      .to(el.querySelectorAll('.bc-w'), { y: -10, autoAlpha: 0, filter: 'blur(6px)', duration: 0.3, stagger: 0.008 }, 0)
      .to(el.querySelectorAll('.bc-who > *'), { y: -8, autoAlpha: 0, duration: 0.3, stagger: 0.05 }, 0);
  });
  shown.value = i;
  await nextTick();
  reveal(dir);
  busy = false;
  startTimer();
}

function reveal(dir = 1, delay = 0) {
  if (!motion) return;
  const { gsap } = motion;
  const el = root.value!;
  gsap.timeline({ delay, defaults: { ease: 'expo.out' } })
    .fromTo(el.querySelector('.bc-plate'), { rotate: -dir * 160, yPercent: -55, xPercent: -15, autoAlpha: 0, scale: 0.85 }, { rotate: 0, yPercent: 0, xPercent: 0, autoAlpha: 1, scale: 1, duration: 1.6 }, 0)
    .fromTo(el.querySelectorAll('.bc-w'), { y: 16, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.9, stagger: 0.025, clearProps: 'filter' }, 0.15)
    .fromTo(el.querySelectorAll('.bc-who > *'), { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.07 }, 0.4);
}

function pause(v: boolean) {
  paused.value = v;
  if (v) timer?.pause();
  else timer?.resume();
}

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.bc-plate, .bc-w, .bc-who > *', { autoAlpha: 0 });
      gsap.timeline({
        scrollTrigger: { trigger: root.value, start: 'top 70%', once: true, onEnter: () => startTimer() },
        defaults: { ease: 'expo.out' },
      })
        .from('.bc-head .line-inner', { yPercent: 115, duration: 1.2, stagger: 0.1 })
        .from('.bc-sub', { y: 14, autoAlpha: 0, duration: 0.9 }, 0.15)
        .from('.bc-mark', { scale: 0.4, rotate: -30, autoAlpha: 0, duration: 1.2 }, 0.2)
        .add(() => reveal(1), 0.25)
        .fromTo('.bc-pick-in', { y: 20, scale: 0.6, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 1, stagger: 0.08 }, 0.6);
      if (reduced) return;
      gsap.to('.bc-plate-spin', { rotate: -360, duration: 160, ease: 'none', repeat: -1 });
    }, root.value);
  });
});
onBeforeUnmount(() => {
  ctx?.revert();
  timer?.kill();
});
</script>

<template>
  <section
    v-if="chef"
    ref="root"
    class="bc relative overflow-hidden py-28 sm:py-36"
    :aria-label="t('blog.chefsTitle')"
    @pointerenter="pause(true)"
    @pointerleave="pause(false)"
    @focusin="pause(true)"
    @focusout="pause(false)"
  >
    <BlogFloat src="/images/blog/tomato.webp" :depth="1" size="clamp(3.5rem,5vw,5rem)" class="top-[8%] left-[44%]" />
    <BlogFloat src="/images/blog/pepper.webp" :depth="1.3" size="clamp(4.5rem,7vw,7rem)" class="right-[3%] bottom-[10%]" flip />

    <div class="relative z-[1] grid items-center gap-12 md:grid-cols-[1fr_1.05fr]">
      <div class="bc-plate-zone">
        <span class="bc-plate-shadow" />
        <div class="bc-plate">
          <img :src="chef.image" alt="" class="bc-plate-spin" />
        </div>
      </div>

      <div class="px-6 sm:pr-[9vw] md:pl-0">
        <SplitText :text="t('blog.chefsTitle')" tag="h2" class="bc-head font-serif text-[clamp(2.4rem,4.4vw,4.2rem)] leading-none font-semibold text-ink" />
        <p class="bc-sub mt-4 text-sm text-ink/55">{{ t('blog.chefsSub') }}</p>

        <figure class="relative mt-12" aria-live="polite">
          <span class="bc-mark" aria-hidden="true">“</span>
          <blockquote class="bc-quote">
            <span v-for="(w, i) in words" :key="`${shown}-${i}`" class="bc-w">{{ w }}</span>
          </blockquote>
          <figcaption class="bc-who mt-8">
            <span class="block font-serif text-2xl font-semibold text-ink">{{ chef.name }}</span>
            <span class="mt-1 block text-xs tracking-[0.12em] text-wine uppercase">{{ tr(chef.role, lang) }}</span>
          </figcaption>
        </figure>

        <div class="mt-10 flex items-center gap-4" role="tablist" :aria-label="t('blog.chefsTitle')">
          <button
            v-for="(c, i) in CHEFS"
            :key="c.name"
            role="tab"
            :aria-selected="active === i"
            :aria-label="c.name"
            class="bc-pick"
            :class="{ 'is-on': active === i }"
            data-cursor="link"
            @click="go(i)"
          >
            <span class="bc-pick-in"><img :src="c.thumb" alt="" /></span>
            <svg v-if="active === i" viewBox="0 0 64 64" class="bc-ring" aria-hidden="true">
              <circle cx="32" cy="32" r="30" pathLength="1" :style="{ strokeDashoffset: 1 - progress.v }" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bc-plate-zone {
  position: relative;
  width: min(48vw, 46rem);
  aspect-ratio: 1;
  margin-left: -14vw;
}
.bc-plate,
.bc-plate-spin {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.bc-plate-shadow {
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(60 35 25 / 0.32), transparent);
  translate: 4% 7%;
  filter: blur(26px);
}
.bc-mark {
  position: absolute;
  top: -3.2rem;
  left: -0.6rem;
  font-family: var(--font-serif);
  font-size: 7rem;
  line-height: 1;
  color: var(--color-wine);
  opacity: 0.16;
}
.bc-quote {
  max-width: 34rem;
  font-family: var(--font-serif);
  font-size: clamp(1.35rem, 2vw, 1.85rem);
  font-style: italic;
  line-height: 1.4;
  color: var(--color-ink);
}
.bc-w {
  display: inline-block;
  margin-right: 0.26em;
}
.bc-pick {
  position: relative;
  width: 3.6rem;
  height: 3.6rem;
  border-radius: 50%;
  padding: 0.25rem;
  opacity: 0.55;
  filter: grayscale(0.6);
  transition: opacity 0.6s var(--ease-out-expo), filter 0.6s var(--ease-out-expo), transform 0.7s var(--ease-out-expo);
}
.bc-pick:hover {
  opacity: 0.9;
  filter: none;
  transform: translateY(-4px) rotate(-12deg);
}
.bc-pick.is-on {
  opacity: 1;
  filter: none;
  transform: scale(1.12);
}
.bc-pick-in {
  display: block;
  width: 100%;
  height: 100%;
}
.bc-pick img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 6px 8px rgb(60 35 25 / 0.25));
}
.bc-ring {
  position: absolute;
  inset: -0.25rem;
  rotate: -90deg;
  fill: none;
  stroke: var(--color-wine);
  stroke-width: 1.5;
  stroke-dasharray: 1;
  stroke-linecap: round;
}
@media (max-width: 767px) {
  .bc-plate-zone {
    width: 92vw;
    margin: 0 0 0 -22vw;
  }
}
</style>
