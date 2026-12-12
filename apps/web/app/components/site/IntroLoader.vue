<script setup lang="ts">
/**
 * Kirish pardasi: brend harflari niqob ostidan ko'tariladi, rasmlar haqiqatan yuklanadi
 * (hisoblagich soxta emas), so'ng parda ikki bo'lakka ajralib, sahna ochiladi.
 * Sessiyada bir marta ko'rsatiladi.
 */
const done = useIntroDone();
const root = ref<HTMLElement>();
const show = ref(true);
const count = ref(0);
const word = 'Ratatouille';
// Sahifa ochilganda hikoya darhol tayyor bo'lsin: vilka surati, birinchi video kadrlari va shriftlar haqiqatan yuklanadi
const img = (src: string) => () => new Promise<void>((resolve) => { const i = new Image(); i.onload = i.onerror = () => resolve(); i.src = src; });
const tasks: (() => Promise<unknown>)[] = [
  () => document.fonts?.ready ?? Promise.resolve(),
  img('/images/home/lagmon/cut.webp'),
  ...Array.from({ length: 16 }, (_, k) => img(`/images/home/lagmon/lo/${String(k).padStart(3, '0')}.webp`)),
];

function preload(onEach: () => void) {
  return Promise.all(tasks.map((run) => run().catch(() => {}).then(() => onEach())));
}

onMounted(async () => {
  const { gsap, lenis, reduced } = useMotion();
  const seen = sessionStorage.getItem('intro-seen') === '1';
  if (seen || reduced) {
    await preload(() => {});
    show.value = false;
    done.value = true;
    return;
  }
  lenis.stop();
  window.scrollTo(0, 0);
  const el = root.value!;
  const progress = { v: 0 };
  let loaded = 0;
  const enter = gsap.timeline();
  enter
    .fromTo(el.querySelectorAll('.il-ch'), { yPercent: 115, rotate: 8 }, { yPercent: 0, rotate: 0, stagger: 0.045, duration: 1.2, ease: 'expo.out' })
    .fromTo(el.querySelector('.il-sub'), { opacity: 0, y: 10 }, { opacity: 0.7, y: 0, duration: 1 }, 0.5);

  await preload(() => {
    loaded += 1;
    gsap.to(progress, { v: loaded / tasks.length, duration: 0.6, ease: 'power2.out', onUpdate: () => { count.value = Math.round(progress.v * 100); } });
  });
  await new Promise((r) => setTimeout(r, Math.max(0, 1500 - enter.time() * 1000)));
  gsap.to(progress, { v: 1, duration: 0.3, onUpdate: () => { count.value = Math.round(progress.v * 100); } });

  gsap.timeline({
    delay: 0.35,
    onComplete: () => {
      show.value = false;
      lenis.start();
      sessionStorage.setItem('intro-seen', '1');
    },
  })
    .to(el.querySelectorAll('.il-ch'), { yPercent: -115, stagger: 0.03, duration: 0.7, ease: 'power3.in' })
    .to(el.querySelectorAll('.il-meta'), { opacity: 0, duration: 0.3 }, 0)
    .to(el.querySelector('.il-top'), { yPercent: -100, duration: 1.1, ease: 'expo.inOut' }, 0.45)
    .to(el.querySelector('.il-bottom'), { yPercent: 100, duration: 1.1, ease: 'expo.inOut' }, 0.45)
    .add(() => { done.value = true; }, 0.75);
});
</script>

<template>
  <div v-if="show" ref="root" data-intro-hide class="fixed inset-0 z-[90] text-cream" aria-hidden="true">
    <div class="il-top grain absolute inset-x-0 top-0 h-1/2 overflow-hidden bg-wine-deep" />
    <div class="il-bottom grain absolute inset-x-0 bottom-0 h-1/2 overflow-hidden bg-wine-deep" />
    <div class="absolute inset-0 grid place-items-center">
      <div class="text-center">
        <div class="line-mask">
          <p class="display flex text-[clamp(3rem,11vw,9rem)]">
            <span v-for="(c, i) in word" :key="i" class="il-ch inline-block">{{ c }}</span>
          </p>
        </div>
        <p class="il-sub il-meta mt-3 font-serif text-lg italic opacity-0">{{ $t('story.brandSub') }}</p>
      </div>
    </div>
    <div class="il-meta absolute right-6 bottom-6 left-6 flex items-end justify-between font-sans text-xs tracking-[0.2em] uppercase sm:right-10 sm:left-10">
      <span class="opacity-60">Toshkent</span>
      <span class="tabular-nums">{{ String(count).padStart(3, '0') }}</span>
    </div>
    <div class="il-meta absolute bottom-0 left-0 h-px bg-gold transition-[width] duration-300" :style="{ width: `${count}%` }" />
  </div>
  <noscript><style>[data-intro-hide]{display:none}</style></noscript>
</template>
