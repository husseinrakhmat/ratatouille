<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

/**
 * Oshpaz tanlovi: menyudan taomlar (API'dan). Kartalar pastdan 3D burilib chiqadi,
 * hover'da sichqonchaga qarab egiladi va shisha ustida yorug'lik "yalt" etadi.
 */
const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const items = computed(() =>
  (menu.value ?? []).flatMap((c) => c.items.map((i) => ({ ...i, category: pickText(c.name, lang.value) }))).slice(0, 6),
);

const root = ref<HTMLElement>();
let ctx: gsap.Context | undefined;

function tilt(e: PointerEvent) {
  const card = e.currentTarget as HTMLElement;
  const r = card.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  const { gsap } = useMotion();
  gsap.to(card, { rotateY: nx * 14, rotateX: -ny * 12, duration: 0.8, ease: 'power3.out' });
  card.style.setProperty('--gx', `${(nx + 0.5) * 100}%`);
  card.style.setProperty('--gy', `${(ny + 0.5) * 100}%`);
  card.style.setProperty('--glass-hover', '1');
}
function untilt(e: PointerEvent) {
  const card = e.currentTarget as HTMLElement;
  useMotion().gsap.to(card, { rotateY: 0, rotateX: 0, duration: 1.2, ease: 'elastic.out(1, 0.5)' });
  card.style.setProperty('--glass-hover', '0');
}

onMounted(() => {
  const { gsap, ScrollTrigger } = useMotion();
  ctx = gsap.context(() => {
    gsap.fromTo('.hl-title .split-char', { yPercent: 115, rotateX: -80, opacity: 0 }, {
      yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.025, duration: 1.2,
      scrollTrigger: { trigger: '.hl-title', start: 'top 85%' },
    });
    gsap.fromTo('.hl-fade', { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.1, scrollTrigger: { trigger: '.hl-head', start: 'top 85%' } });
    ScrollTrigger.batch('.hl-card', {
      start: 'top 90%',
      onEnter: (batch) => gsap.fromTo(batch, { y: 90, rotateX: 38, opacity: 0, transformOrigin: '50% 100%' }, { y: 0, rotateX: 0, opacity: 1, stagger: 0.1, duration: 1.4, ease: 'expo.out', overwrite: true }),
    });
  }, root.value);
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section id="menu" ref="root" data-tone="dark" class="relative bg-cream px-6 py-28 text-ink sm:px-[9vw] md:py-40">
    <div class="hl-head mb-14 flex flex-wrap items-end justify-between gap-8 md:mb-20">
      <div>
        <p class="hl-fade eyebrow mb-5 opacity-70">{{ t('highlights.eyebrow') }}</p>
        <SplitText tag="h2" chars :text="t('highlights.title')" class="hl-title display text-[clamp(2.4rem,6vw,6rem)]" />
      </div>
      <RButton class="hl-fade" :label="t('highlights.all')" to="#menu" variant="outline-ink" />
    </div>

    <p v-if="!items.length" class="font-serif text-xl italic opacity-70">{{ t('menu.empty') }}</p>
    <div class="grid gap-5 [perspective:1600px] sm:grid-cols-2 lg:grid-cols-3">
      <article
        v-for="(item, i) in items"
        :key="item.id"
        class="hl-card glass glass-light group relative flex min-h-[19rem] flex-col justify-between rounded-[1.75rem] p-7 opacity-0 [transform-style:preserve-3d]"
        :class="{ 'opacity-60': !item.isAvailable }"
        data-cursor="link"
        @pointermove="tilt"
        @pointerleave="untilt"
      >
        <div class="flex items-start justify-between [transform:translateZ(30px)]">
          <span class="font-serif text-5xl leading-none italic text-wine/80 transition-transform duration-700 group-hover:-translate-y-1">{{ String(i + 1).padStart(2, '0') }}</span>
          <span class="eyebrow rounded-full bg-wine/8 px-3 py-1.5 text-[0.6rem] text-wine">{{ item.category }}</span>
        </div>
        <div class="[transform:translateZ(45px)]">
          <h3 class="font-serif text-[2rem] leading-tight font-medium">{{ pickText(item.name, lang) }}</h3>
          <p v-if="item.description" class="mt-2 line-clamp-2 text-sm leading-relaxed opacity-70">{{ pickText(item.description, lang) }}</p>
          <div class="mt-6 flex items-center justify-between border-t border-ink/10 pt-5">
            <span class="font-sans text-sm font-semibold tracking-wide tabular-nums">{{ formatPrice(item.price, lang) }}</span>
            <span v-if="!item.isAvailable" class="text-xs opacity-70">{{ t('menu.unavailable') }}</span>
            <span v-else class="grid size-9 place-items-center rounded-full bg-wine text-cream transition-transform duration-700 group-hover:rotate-[-45deg]">
              <UIcon name="i-lucide-arrow-right" class="size-4" />
            </span>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
