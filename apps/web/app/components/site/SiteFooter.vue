<script setup lang="ts">
/** Footer: katta brend so'zi harflari pastdan "o'sib" chiqadi va sichqonchaga qarab to'lqinlanadi. */
const { t } = useI18n();
const root = ref<HTMLElement>();
const word = 'Ratatouille';
let ctx: gsap.Context | undefined;

onMounted(() => {
  const { gsap, reduced } = useMotion();
  ctx = gsap.context(() => {
    gsap.fromTo('.ft-ch', { yPercent: 100 }, { yPercent: 0, stagger: 0.04, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: root.value, start: 'top 80%' } });
    if (reduced || !window.matchMedia('(pointer: fine)').matches) return;
    const chars = gsap.utils.toArray<HTMLElement>('.ft-ch');
    const word = root.value!.querySelector<HTMLElement>('.ft-word')!;
    word.addEventListener('pointermove', (e) => {
      chars.forEach((c) => {
        const r = c.getBoundingClientRect();
        const dist = Math.abs(e.clientX - (r.left + r.width / 2));
        const lift = Math.max(0, 1 - dist / 260);
        gsap.to(c, { yPercent: -16 * lift, color: lift > 0.6 ? 'var(--color-wine)' : 'var(--color-ink)', duration: 0.6, ease: 'power3.out' });
      });
    });
    word.addEventListener('pointerleave', () => gsap.to(chars, { yPercent: 0, color: 'var(--color-ink)', duration: 1, ease: 'elastic.out(1, 0.4)', stagger: 0.02 }));
  }, root.value);
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <footer ref="root" data-tone="dark" class="relative overflow-hidden bg-cream px-6 pt-24 pb-8 text-ink sm:px-[9vw]">
    <div class="ft-word flex justify-center overflow-hidden" aria-hidden="true">
      <span v-for="(c, i) in word" :key="i" class="ft-ch display inline-block text-[clamp(2.6rem,12.2vw,14rem)] leading-[0.85]">{{ c }}</span>
    </div>
    <div class="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-ink/15 pt-6 text-xs tracking-wider opacity-70">
      <span>© {{ new Date().getFullYear() }} Ratatouille · {{ t('footer.rights') }}</span>
      <span class="font-serif text-base italic">{{ t('story.brandSub') }}</span>
    </div>
  </footer>
</template>
