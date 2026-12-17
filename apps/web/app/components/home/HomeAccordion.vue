<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

/**
 * Menyu bo'limlari — "image accordion". Beshta baland panel yonma-yon turadi;
 * ustidan o'tgan panel kengayib ochiladi, qolganlari siqiladi. Har panel ostida
 * taom nomining bosh harfi turadi: ochilgan panelniki kattalashib ko'tariladi.
 * Ochiq panelda surat kursorga qarab chuqurlikda siljiydi, ma'lumot shisha karta ichida.
 */

const { t, locale } = useI18n();
const lang = computed(() => locale.value as Locale);
const { data: menu } = await useMenu();
const cart = useCart();
const flyToCart = useFlyToCart();
/** Beshta ustun — admin panelda tanlanadi. */
const content = useContent();

const items = computed(() => menu.value.flatMap((c) => c.items));
const panels = computed(() =>
  content.value.accordion.slugs.map((slug) => {
    const item = items.value.find((i) => i.slug === slug);
    const name = item ? pickText(item.name, lang.value) : slug;
    const image = isCutout(slug) ? `/images/home/fx/cat-${slug}.webp` : (item?.imageUrl ?? '/images/home/plate.webp');
    return { slug, item, name, image, letter: ([...name][0] ?? '?').toUpperCase() };
  }),
);

const active = ref(1);
const added = ref<string | null>(null);
const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
let hoverTimer: ReturnType<typeof setTimeout> | undefined;

/** Sichqoncha bir lahza to'xtaganda ochiladi — tez o'tib ketganda panellar "titramaydi". */
function intend(i: number) {
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => (active.value = i), 70);
}

function cancelIntent() {
  clearTimeout(hoverTimer);
}

function reveal(i: number) {
  if (!motion || motion.reduced || !root.value) return;
  const { gsap } = motion;
  const col = root.value.querySelectorAll<HTMLElement>('.ac-col')[i];
  if (!col) return;
  gsap.fromTo(
    col.querySelectorAll('.ac-in'),
    { y: 22, autoAlpha: 0, filter: 'blur(8px)' },
    { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.9, stagger: 0.06, delay: 0.18, ease: 'expo.out', overwrite: true, clearProps: 'filter' },
  );
  gsap.fromTo(col.querySelector('.ac-num'), { yPercent: 100 }, { yPercent: 0, duration: 0.9, delay: 0.12, ease: 'expo.out', overwrite: true });
}
watch(active, (i) => reveal(i));

// ── kursor ortidan suratning chuqurlik siljishi ──────────────────────
const movers = new Map<HTMLElement, { x: (v: number) => void; y: (v: number) => void; rx: (v: number) => void; ry: (v: number) => void }>();
function look(e: PointerEvent, i: number) {
  if (!motion || motion.reduced || e.pointerType === 'touch' || i !== active.value) return;
  const card = e.currentTarget as HTMLElement;
  const img = card.querySelector<HTMLElement>('.ac-img')!;
  let m = movers.get(card);
  if (!m) {
    const o = { duration: 1.1, ease: 'expo.out' };
    m = {
      x: motion.gsap.quickTo(img, 'x', o),
      y: motion.gsap.quickTo(img, 'y', o),
      rx: motion.gsap.quickTo(card, 'rotationX', o),
      ry: motion.gsap.quickTo(card, 'rotationY', o),
    };
    movers.set(card, m);
  }
  const r = card.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  m.x(-nx * 26);
  m.y(-ny * 20);
  m.rx(-ny * 4);
  m.ry(nx * 5);
  card.style.setProperty('--mx', `${(nx + 0.5) * 100}%`);
  card.style.setProperty('--my', `${(ny + 0.5) * 100}%`);
}
function leave(e: PointerEvent) {
  const m = movers.get(e.currentTarget as HTMLElement);
  if (!m) return;
  m.x(0);
  m.y(0);
  m.rx(0);
  m.ry(0);
}

function add(e: MouseEvent, slug: string) {
  const item = items.value.find((i) => i.slug === slug);
  if (!item || !item.isAvailable || added.value === slug) return;
  cart.add({ id: item.id, slug: item.slug, price: item.price });
  added.value = slug;
  setTimeout(() => added.value === slug && (added.value = null), 1600);
  const btn = e.currentTarget as HTMLElement;
  motion?.gsap.fromTo(btn, { scale: 0.92 }, { scale: 1, duration: 0.7, ease: 'expo.out' });
  flyToCart(btn.closest('.ac-card')?.querySelector('.ac-img'), slug);
}

function key(e: KeyboardEvent) {
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  active.value = (active.value + d + panels.value.length) % panels.value.length;
  root.value?.querySelectorAll<HTMLElement>('.ac-card')[active.value]?.focus();
}

onMounted(() => {
  motion = useMotion();
  const { gsap, reduced } = motion;
  if (reduced) return;
  const el = root.value!;
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.ac-in, .ac-fade', { autoAlpha: 0 });
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 70%', once: true }, defaults: { ease: 'expo.out' } });
      tl.fromTo('.ac-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.ac-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.05)
        .fromTo('.ac-fade', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter' }, 0.25)
        // panellar pastdan "parda" bo'lib ochiladi, har biri oldingisidan biroz keyin
        .fromTo('.ac-card', { clipPath: 'inset(100% 0% 0% 0% round 1.4rem)', y: 80 }, { clipPath: 'inset(0% 0% 0% 0% round 1.4rem)', y: 0, duration: 1.5, stagger: 0.09, ease: 'expo.inOut', clearProps: 'clipPath' }, 0.15)
        .fromTo('.ac-img', { scale: 1.45 }, { scale: 1, duration: 2, stagger: 0.09 }, 0.15)
        .fromTo('.ac-letter > span', { yPercent: 105 }, { yPercent: 0, duration: 1.3, stagger: 0.07 }, 0.75)
        .add(() => reveal(active.value), 1.1);
      // scroll paytida harflar qatori biroz sekinroq siljiydi — chuqurlik hissi
      gsap.to('.ac-letter-cell', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    }, el);
  });
});
onBeforeUnmount(() => {
  clearTimeout(hoverTimer);
  ctx?.revert();
});
</script>

<template>
  <section id="menu-chapters" ref="root" data-tone="dark" class="ac grain relative overflow-hidden bg-cream-soft pt-28 pb-10 text-ink md:pt-36">
    <div class="flex flex-wrap items-end justify-between gap-8 px-6 sm:px-[7vw]">
      <div>
        <p class="ac-eyebrow eyebrow text-wine">{{ t('accordion.eyebrow') }}</p>
        <SplitText :text="t('accordion.title')" tag="h2" class="ac-title display mt-5 text-[clamp(2.6rem,5vw,5rem)]" />
      </div>
      <div class="max-w-[22rem]">
        <p class="ac-fade text-[0.95rem] leading-relaxed text-ink/65">{{ t('accordion.lead') }}</p>
      </div>
    </div>

    <div class="ac-row mt-14 px-4 sm:px-[5vw]" role="tablist" :aria-label="t('accordion.eyebrow')" @keydown="key">
      <div
        v-for="(p, i) in panels"
        :key="p.slug"
        class="ac-col"
        :class="{ 'is-on': active === i }"
        @pointerenter="(e) => e.pointerType !== 'touch' && intend(i)"
        @pointerleave="cancelIntent"
      >
        <div
          class="ac-card"
          role="tab"
          :tabindex="active === i ? 0 : -1"
          :aria-selected="active === i"
          :aria-label="p.name"
          data-cursor="link"
          @click="active = i"
          @focus="active = i"
          @pointermove="(e) => look(e, i)"
          @pointerleave="leave"
        >
          <img class="ac-img" :src="p.image" :alt="p.name" loading="lazy" draggable="false" />
          <span class="ac-shade" aria-hidden="true" />
          <span class="ac-sheen" aria-hidden="true" />

          <!-- yopiq panel: vertikal nom -->
          <span class="ac-vert eyebrow" aria-hidden="true">{{ p.name }}</span>

          <!-- ochiq panel: shisha karta -->
          <div class="ac-info glass" :aria-hidden="active !== i">
            <span class="ac-num-mask"><span class="ac-num font-serif">0{{ i + 1 }}</span></span>
            <h3 class="ac-in display mt-1 text-[clamp(1.8rem,2.6vw,2.6rem)] text-cream">{{ p.name }}</h3>
            <p class="ac-in mt-2 max-w-[18rem] text-sm leading-snug text-cream/70">{{ t(`accordion.${p.slug}`) }}</p>
            <div class="ac-in mt-5 flex items-center gap-4">
              <span v-if="p.item" class="font-serif text-2xl text-cream">{{ formatPrice(p.item.price, lang) }}</span>
              <button
                v-if="p.item?.isAvailable"
                type="button"
                class="ac-add"
                :class="{ 'is-done': added === p.slug }"
                :tabindex="active === i ? 0 : -1"
                data-cursor="link"
                @click.stop="(e) => add(e, p.slug)"
              >
                <span class="ac-add-ico"><UIcon :name="added === p.slug ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4" /></span>
                <span>{{ added === p.slug ? t('accordion.added') : t('accordion.add') }}</span>
              </button>
            </div>
          </div>
        </div>
        <div class="ac-letter-cell" aria-hidden="true">
          <span class="ac-letter display"><span>{{ p.letter }}</span></span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ac-row {
  display: flex;
  gap: 0.9rem;
  height: min(46rem, 74vh);
}
.ac-col {
  --g: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: var(--g) 1 0%;
  transition: flex-grow 1.05s var(--ease-out-expo);
}
.ac-col.is-on {
  --g: 4.4;
}
.ac-card {
  --mx: 50%;
  --my: 50%;
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border-radius: 1.4rem;
  background: #1a1210;
  cursor: pointer;
  outline: none;
  transform-style: preserve-3d;
  transform-origin: 50% 100%;
  box-shadow: 0 30px 60px -36px rgb(42 26 23 / 0.6);
}
.ac-card:focus-visible {
  box-shadow: 0 0 0 2px var(--color-cream-soft), 0 0 0 4px var(--color-wine);
}
.ac-img {
  position: absolute;
  inset: -4%;
  width: 108%;
  height: 108%;
  object-fit: cover;
  filter: saturate(0.55) brightness(0.62);
  transition: filter 1.1s var(--ease-out-expo);
  user-select: none;
}
.is-on .ac-img {
  filter: saturate(1.05) brightness(0.95);
}
.ac-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 45%, rgb(15 9 8 / 0.75));
  pointer-events: none;
}
/* ochiq panelda kursor ortidan yumshoq yorug'lik dog'i */
.ac-sheen {
  position: absolute;
  inset: 0;
  background: radial-gradient(28rem circle at var(--mx) var(--my), rgb(255 236 200 / 0.16), transparent 60%);
  opacity: 0;
  transition: opacity 0.6s ease;
  pointer-events: none;
  mix-blend-mode: soft-light;
}
.is-on .ac-card:hover .ac-sheen {
  opacity: 1;
}
.ac-vert {
  position: absolute;
  left: 50%;
  bottom: 1.6rem;
  translate: -50% 0;
  writing-mode: vertical-rl;
  rotate: 180deg;
  color: var(--color-cream);
  white-space: nowrap;
  transition: opacity 0.5s ease, translate 0.8s var(--ease-out-expo);
}
.is-on .ac-vert {
  opacity: 0;
  translate: -50% 1rem;
}
.ac-info {
  position: absolute;
  left: 1rem;
  right: 1rem;
  bottom: 1rem;
  max-width: 26rem;
  padding: 1.25rem 1.4rem 1.3rem;
  border-radius: 1.1rem;
  visibility: hidden;
  transform: translateZ(40px);
}
.is-on .ac-info {
  visibility: visible;
}
.ac-col:not(.is-on) .ac-in {
  opacity: 0 !important;
}
.ac-num-mask {
  display: block;
  overflow: hidden;
  line-height: 1;
}
.ac-num {
  display: inline-block;
  color: var(--color-gold);
  font-size: 1rem;
  letter-spacing: 0.1em;
}
.ac-add {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  height: 2.6rem;
  padding: 0 1.1rem 0 0.35rem;
  border-radius: 999px;
  background: var(--color-cream);
  color: var(--color-ink);
  font-size: 0.85rem;
  font-weight: 500;
  transition: background 0.4s ease, color 0.4s ease, padding 0.5s var(--ease-out-expo);
}
.ac-add-ico {
  display: grid;
  place-items: center;
  width: 1.95rem;
  height: 1.95rem;
  border-radius: 999px;
  background: var(--color-wine);
  color: var(--color-cream);
  transition: rotate 0.6s var(--ease-out-expo), background 0.4s ease;
}
.ac-add:hover .ac-add-ico {
  rotate: 90deg;
}
.ac-add.is-done {
  background: var(--color-gold);
}
.ac-add.is-done .ac-add-ico {
  rotate: 0deg;
  background: var(--color-ink);
}

/* panel ostidagi ulkan harf */
.ac-letter-cell {
  height: clamp(5rem, 11vw, 11rem);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  overflow: hidden;
  padding-top: 0.6rem;
}
.ac-letter {
  display: block;
  overflow: hidden;
  font-size: clamp(5rem, 12vw, 12.5rem);
  line-height: 0.82;
  color: var(--color-ink);
  transform-origin: 50% 0%;
  scale: 0.42;
  opacity: 0.22;
  transition: scale 1.05s var(--ease-out-expo), opacity 0.8s ease, color 0.8s ease;
}
.ac-letter > span {
  display: inline-block;
}
.is-on .ac-letter {
  scale: 1;
  opacity: 1;
  color: var(--color-wine);
}

/* telefon: panellar ustma-ust, ochilgani balandlashadi */
@media (max-width: 767px) {
  .ac-row {
    flex-direction: column;
    height: auto;
    gap: 0.6rem;
  }
  .ac-col {
    flex: none;
    height: 5.2rem;
    transition: height 0.9s var(--ease-out-expo);
  }
  .ac-col.is-on {
    height: 30rem;
  }
  .ac-letter-cell {
    display: none;
  }
  .ac-vert {
    writing-mode: horizontal-tb;
    rotate: none;
    left: 1.3rem;
    bottom: 50%;
    translate: 0 50%;
  }
  .is-on .ac-vert {
    translate: 0 calc(50% + 1rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ac-col,
  .ac-letter,
  .ac-img {
    transition: none;
  }
}
</style>
