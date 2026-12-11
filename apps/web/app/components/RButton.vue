<script setup lang="ts">
/**
 * Asosiy tugma. Oddiy hover o'rniga:
 *  - magnit: kursorga ozgina tortiladi, qo'yib yuborilganda prujinadek qaytadi;
 *  - suyuq to'lish: rang kursor kirgan nuqtadan doira bo'lib yoyiladi;
 *  - harflar navbatma-navbat almashadi, strelka o'ngdan chiqib chapdan qaytadi;
 *  - bosilganda siqiladi va tashqariga "sonar" halqasi tarqaladi.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    to?: string;
    variant?: 'cream' | 'wine' | 'outline-ink' | 'outline-cream';
    size?: 'sm' | 'md' | 'lg';
    arrow?: boolean;
    icon?: string;
  }>(),
  { variant: 'cream', size: 'md', arrow: true },
);
const emit = defineEmits<{ click: [MouseEvent] }>();

const root = ref<HTMLElement>();
const fill = ref<HTMLElement>();
const inner = ref<HTMLElement>();
const chars = computed(() => [...props.label]);
const localePath = useLocalePath();
const href = computed(() => (props.to ? (props.to.startsWith('#') ? props.to : localePath(props.to)) : undefined));

let motion: ReturnType<typeof useMotion> | undefined;
let xTo: ((v: number) => void) | undefined;
let yTo: ((v: number) => void) | undefined;
let ixTo: ((v: number) => void) | undefined;
let iyTo: ((v: number) => void) | undefined;

onMounted(() => {
  motion = useMotion();
  if (!root.value || !inner.value || motion.reduced) return;
  const { gsap } = motion;
  const spring = { duration: 0.9, ease: 'elastic.out(1, 0.45)' };
  xTo = gsap.quickTo(root.value, 'x', spring);
  yTo = gsap.quickTo(root.value, 'y', spring);
  ixTo = gsap.quickTo(inner.value, 'x', spring);
  iyTo = gsap.quickTo(inner.value, 'y', spring);
});

function local(e: PointerEvent) {
  const r = root.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
}

function onEnter(e: PointerEvent) {
  if (!motion || !fill.value || e.pointerType === 'touch') return;
  const { x, y, w, h } = local(e);
  const radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
  motion.gsap.fromTo(
    fill.value,
    { clipPath: `circle(0px at ${x}px ${y}px)` },
    { clipPath: `circle(${radius + 2}px at ${x}px ${y}px)`, duration: 0.65, ease: 'power3.out', overwrite: true },
  );
  motion.gsap.to(root.value!.querySelectorAll('.rb-a .rb-ch'), { yPercent: -110, stagger: 0.018, duration: 0.5, ease: 'power3.inOut', overwrite: true });
  motion.gsap.fromTo(root.value!.querySelectorAll('.rb-b .rb-ch'), { yPercent: 110 }, { yPercent: 0, stagger: 0.018, duration: 0.5, ease: 'power3.inOut', overwrite: true });
  const arrows = root.value!.querySelectorAll('.rb-arrow > span');
  if (arrows.length < 2) return;
  motion.gsap.timeline({ overwrite: true })
    .to(arrows[0]!, { x: '120%', duration: 0.35, ease: 'power2.in' })
    .fromTo(arrows[1]!, { x: '-120%' }, { x: '0%', duration: 0.45, ease: 'power3.out' }, '>-0.05');
}

function onMove(e: PointerEvent) {
  if (!xTo || e.pointerType === 'touch') return;
  const { x, y, w, h } = local(e);
  const dx = x - w / 2;
  const dy = y - h / 2;
  xTo(dx * 0.28);
  yTo!(dy * 0.38);
  ixTo!(dx * 0.12);
  iyTo!(dy * 0.16);
}

function onLeave(e: PointerEvent) {
  if (!motion || !fill.value || e.pointerType === 'touch') return;
  xTo?.(0); yTo?.(0); ixTo?.(0); iyTo?.(0);
  const { x, y } = local(e);
  motion.gsap.to(fill.value, { clipPath: `circle(0px at ${x}px ${y}px)`, duration: 0.5, ease: 'power3.inOut', overwrite: true });
  motion.gsap.to(root.value!.querySelectorAll('.rb-a .rb-ch'), { yPercent: 0, stagger: 0.012, duration: 0.45, ease: 'power3.out', overwrite: true });
  motion.gsap.to(root.value!.querySelectorAll('.rb-b .rb-ch'), { yPercent: 110, stagger: 0.012, duration: 0.45, ease: 'power3.out', overwrite: true });
}

function onDown() {
  if (!motion) return;
  motion.gsap.to(root.value!, { scale: 0.95, duration: 0.15, ease: 'power2.out' });
}

function onUp() {
  if (!motion) return;
  motion.gsap.to(root.value!, { scale: 1, duration: 0.8, ease: 'elastic.out(1.1, 0.4)' });
}

function onClick(e: MouseEvent) {
  emit('click', e);
  if (!motion || motion.reduced || !root.value) return;
  const ring = document.createElement('span');
  ring.className = 'rb-sonar';
  root.value.appendChild(ring);
  motion.gsap.fromTo(ring, { scale: 1, opacity: 0.55 }, { scale: 1.5, opacity: 0, duration: 0.9, ease: 'power2.out', onComplete: () => ring.remove() });
}
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    ref="root"
    :href="href"
    :type="href ? undefined : 'button'"
    class="rb"
    :class="[`rb--${variant}`, `rb--${size}`]"
    data-cursor="link"
    :aria-label="label"
    @pointerenter="onEnter"
    @pointermove="onMove"
    @pointerleave="onLeave"
    @pointerdown="onDown"
    @pointerup="onUp"
    @click="onClick"
  >
    <span ref="fill" class="rb-fill" aria-hidden="true" />
    <span ref="inner" class="rb-inner" aria-hidden="true">
      <UIcon v-if="icon" :name="icon" class="rb-icon" />
      <span class="rb-label">
        <span class="rb-a"><span v-for="(c, i) in chars" :key="i" class="rb-ch">{{ c === ' ' ? ' ' : c }}</span></span>
        <span class="rb-b"><span v-for="(c, i) in chars" :key="i" class="rb-ch">{{ c === ' ' ? ' ' : c }}</span></span>
      </span>
      <span v-if="arrow" class="rb-arrow">
        <span><UIcon name="i-lucide-arrow-right" /></span>
        <span><UIcon name="i-lucide-arrow-right" /></span>
      </span>
    </span>
  </component>
</template>

<style scoped>
.rb {
  --rb-bg: var(--color-cream);
  --rb-fg: var(--color-ink);
  --rb-fill: var(--color-wine);
  --rb-fill-fg: var(--color-cream);
  --rb-border: transparent;
  position: relative;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: var(--rb-bg);
  color: var(--rb-fg);
  box-shadow: inset 0 0 0 1px var(--rb-border);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  isolation: isolate;
  user-select: none;
  will-change: transform;
  -webkit-tap-highlight-color: transparent;
}
.rb--sm { height: 2.5rem; padding-inline: 1.1rem; }
.rb--md { height: 3rem; padding-inline: 1.5rem; }
.rb--lg { height: 3.6rem; padding-inline: 2rem; font-size: 0.78rem; }
.rb--wine { --rb-bg: var(--color-wine); --rb-fg: var(--color-cream); --rb-fill: var(--color-ink); }
.rb--outline-ink { --rb-bg: transparent; --rb-fg: var(--color-ink); --rb-border: rgb(42 26 23 / 0.55); --rb-fill: var(--color-wine); }
.rb--outline-cream { --rb-bg: transparent; --rb-fg: var(--color-cream); --rb-border: rgb(239 231 217 / 0.5); --rb-fill: var(--color-cream); --rb-fill-fg: var(--color-wine); }
.rb:focus-visible { outline: 2px solid var(--color-gold); outline-offset: 4px; }

.rb-fill {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--rb-fill);
  clip-path: circle(0px at 50% 50%);
  z-index: -1;
}
.rb-inner { position: relative; display: inline-flex; align-items: center; gap: 0.7rem; }
.rb-label { position: relative; display: inline-block; overflow: hidden; line-height: 1.2; }
.rb-a, .rb-b { display: flex; }
.rb-b { position: absolute; inset: 0; color: var(--rb-fill-fg); }
.rb-b .rb-ch { transform: translateY(110%); }
.rb-ch { display: inline-block; }
.rb-icon { width: 1rem; height: 1rem; }
.rb-arrow { position: relative; display: inline-grid; overflow: hidden; width: 1rem; height: 1rem; }
.rb-arrow > span { grid-area: 1 / 1; display: grid; place-items: center; }
.rb-arrow > span:last-child { transform: translateX(-120%); }
.rb:hover .rb-arrow, .rb:hover .rb-icon { color: var(--rb-fill-fg); transition: color 0.3s 0.1s; }
.rb-arrow, .rb-icon { transition: color 0.3s; }
</style>

<style>
.rb-sonar {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 0 0 1px currentColor;
  pointer-events: none;
}
</style>
