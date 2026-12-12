<script setup lang="ts">
/**
 * "Avval chiziq. Keyin dasturxon." — oldin/keyin surati. Ostida oshpaz daftaridagi
 * qalam eskizi, ustida xuddi shu dasturxonning surati. Chiziqni sursangiz, surat ochiladi;
 * eskiz tomonida qizil siyohda qo'lda yozilgan izohlar chiziladi.
 * Bo'limdan chiqib ketayotganda surat suvdagidek to'lqinlanib, keyingi bo'limga "eriydi".
 */
const { t } = useI18n();
const root = ref<HTMLElement>();
const stage = ref<HTMLElement>();
const pos = ref(0); // 0..100: suratning ochilgan qismi (chapdan)
const dragging = ref(false);
const disp = ref<SVGFEDisplacementMapElement>();
const turb = ref<SVGFETurbulenceElement>();

/** Izohlar: nishon (x, y) 1600×900 rasm koordinatasida, yozuv joyi va o'q egriligi. */
const NOTES = [
  { key: 'nManti', x: 430, y: 150, tx: 560, ty: 58, r: 105, a: 'start' },
  { key: 'nChoy', x: 1015, y: 62, tx: 1150, ty: 52, r: 62, a: 'start' },
  { key: 'nNon', x: 1380, y: 205, tx: 1585, ty: 425, r: 120, a: 'end' },
  { key: 'nOsh', x: 800, y: 430, tx: 1000, ty: 640, r: 150, a: 'start' },
  { key: 'nLagmon', x: 190, y: 430, tx: 40, ty: 610, r: 100, a: 'start' },
  { key: 'nAnor', x: 1525, y: 760, tx: 1420, ty: 880, r: 62, a: 'end' },
] as const;

/** Qo'lda chizilgandek o'q: nishondan yozuvga qarab yengil egilgan chiziq. */
function arrow(n: (typeof NOTES)[number]) {
  const sx = n.tx;
  const sy = n.ty + (n.ty < n.y ? 14 : -26);
  const ang = Math.atan2(n.y - sy, n.x - sx);
  const ex = n.x - Math.cos(ang) * (n.r * 0.8);
  const ey = n.y - Math.sin(ang) * (n.r * 0.8);
  const mx = (sx + ex) / 2 + Math.sin(ang) * 40;
  const my = (sy + ey) / 2 - Math.cos(ang) * 40;
  const h1 = ang + Math.PI - 0.45;
  const h2 = ang + Math.PI + 0.45;
  return `M${sx},${sy} Q${mx},${my} ${ex},${ey} M${ex},${ey} l${Math.cos(h1) * 22},${Math.sin(h1) * 22} M${ex},${ey} l${Math.cos(h2) * 22},${Math.sin(h2) * 22}`;
}
/** Nishon atrofida tugallanmagan, qo'lda tortilgandek halqa. */
function loop(n: (typeof NOTES)[number]) {
  const k = 0.55;
  const r = n.r;
  return `M${n.x - r * 0.95},${n.y - r * 0.2} C${n.x - r},${n.y - r * k * 1.6} ${n.x + r * 0.9},${n.y - r * 1.05} ${n.x + r * 1.02},${n.y - r * 0.1} S${n.x + r * 0.2},${n.y + r * 1.02} ${n.x - r * 0.7},${n.y + r * 0.62} S${n.x - r * 0.9},${n.y - r * 0.5} ${n.x - r * 0.55},${n.y - r * 0.78}`;
}

let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;
const setPos = (v: number) => (pos.value = Math.max(0, Math.min(100, v)));

function fromPointer(e: PointerEvent) {
  const r = stage.value!.getBoundingClientRect();
  return ((e.clientX - r.left) / r.width) * 100;
}
function down(e: PointerEvent) {
  dragging.value = true;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  motion?.gsap.killTweensOf(pos);
  motion?.gsap.to(pos, { value: fromPointer(e), duration: 0.6, ease: 'expo.out', onUpdate: () => setPos(pos.value) });
}
function move(e: PointerEvent) {
  if (!dragging.value) return;
  motion?.gsap.killTweensOf(pos);
  setPos(fromPointer(e));
}
function up() {
  dragging.value = false;
}
function key(e: KeyboardEvent) {
  const step = e.shiftKey ? 20 : 5;
  if (e.key === 'ArrowLeft') setPos(pos.value - step);
  else if (e.key === 'ArrowRight') setPos(pos.value + step);
  else if (e.key === 'Home') setPos(0);
  else if (e.key === 'End') setPos(100);
  else return;
  e.preventDefault();
}

onMounted(() => {
  motion = useMotion();
  const { gsap, ScrollTrigger, reduced } = motion;
  const el = root.value!;
  if (reduced) {
    pos.value = 55;
    return;
  }
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.set('.sk-fade, .sk-chip, .sk-handle', { autoAlpha: 0 });
      gsap.set('.sk-note path', { strokeDashoffset: 1 });
      gsap.set('.sk-note text', { autoAlpha: 0, y: 8 });
      gsap
        .timeline({ scrollTrigger: { trigger: el, start: 'top 65%', once: true }, defaults: { ease: 'expo.out' } })
        .fromTo('.sk-eyebrow', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
        .fromTo('.sk-title .line-inner', { yPercent: 115 }, { yPercent: 0, duration: 1.2, stagger: 0.12 }, 0.05)
        .fromTo('.sk-fade', { y: 16, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: 0.08, clearProps: 'filter' }, 0.3)
        // varaq stolga "yotadi": 3D'da qiyalikdan tekislanadi
        .fromTo(stage.value!, { rotationX: 26, y: 90, scale: 0.92, autoAlpha: 0 }, { rotationX: 0, y: 0, scale: 1, autoAlpha: 1, duration: 1.8, ease: 'expo.out' }, 0.1)
        // avval eskiz izohlari qalamda chiziladi…
        .to('.sk-note path', { strokeDashoffset: 0, duration: 1.1, stagger: 0.07, ease: 'power2.inOut' }, 0.8)
        .to('.sk-note text', { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.1 }, 1.2)
        // …keyin chiziq kirib keladi va suratni ochadi
        .fromTo('.sk-handle', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.9 }, 2)
        .to(pos, { value: 62, duration: 1.6, ease: 'expo.inOut', onUpdate: () => setPos(pos.value) }, 2)
        .to(pos, { value: 52, duration: 1.1, ease: 'expo.out', onUpdate: () => setPos(pos.value) })
        .fromTo('.sk-chip', { y: -10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.1 }, 2.6);

      // chiqishda suyuq erish: to'lqin kuchi scroll bilan oshadi
      ScrollTrigger.create({
        trigger: stage.value!,
        start: 'center 35%',
        end: 'bottom -10%',
        scrub: 0.6,
        onUpdate: (self) => {
          const p = self.progress;
          const s = stage.value!;
          if (p < 0.002) {
            s.style.filter = '';
            gsap.set(s, { scaleY: 1, y: 0, opacity: 1 });
            return;
          }
          s.style.filter = 'url(#rt-liquid)';
          disp.value?.setAttribute('scale', String(p * p * 160));
          turb.value?.setAttribute('baseFrequency', `${0.006 + p * 0.004} ${0.018 + p * 0.03}`);
          gsap.set(s, { scaleY: 1 + p * 0.18, y: p * 60, opacity: 1 - p * 0.75, transformOrigin: '50% 0%' });
        },
      });
    }, el);
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section ref="root" data-tone="light" class="sk grain relative overflow-hidden py-28 text-cream md:py-36">
    <svg class="absolute size-0" aria-hidden="true">
      <filter id="rt-liquid" x="-10%" y="-10%" width="120%" height="130%">
        <feTurbulence ref="turb" type="fractalNoise" baseFrequency="0.006 0.018" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap ref="disp" in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>

    <div class="flex flex-wrap items-end justify-between gap-8 px-6 sm:px-[7vw]">
      <div>
        <p class="sk-eyebrow eyebrow text-gold">{{ t('sketch.eyebrow') }}</p>
        <SplitText :text="t('sketch.title')" tag="h2" class="sk-title display mt-5 text-[clamp(2.6rem,5.4vw,5.6rem)]" />
      </div>
      <p class="sk-fade max-w-[24rem] text-[0.95rem] leading-relaxed text-cream/65">{{ t('sketch.lead') }}</p>
    </div>

    <div class="sk-wrap mt-14 px-4 sm:px-[5vw]">
      <div
        ref="stage"
        class="sk-stage"
        :class="{ 'is-drag': dragging }"
        :style="{ '--x': `${pos}%` }"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
      >
        <!-- eskiz va izohlar -->
        <img class="sk-img" src="/images/home/fx/dastarkhan-sketch.webp" alt="" draggable="false" />
        <svg class="sk-notes" viewBox="0 0 1600 900" aria-hidden="true">
          <g v-for="n in NOTES" :key="n.key" class="sk-note">
            <path :d="loop(n)" pathLength="1" />
            <path :d="arrow(n)" pathLength="1" />
            <text :x="n.tx" :y="n.ty" :text-anchor="n.a">{{ t(`sketch.${n.key}`) }}</text>
          </g>
        </svg>

        <!-- surat: chiziqning chap tomonida -->
        <img class="sk-photo sk-img" src="/images/home/fx/dastarkhan.webp" :alt="t('sketch.photoLabel')" draggable="false" />

        <span class="sk-chip sk-chip-l glass eyebrow">{{ t('sketch.photoLabel') }}</span>
        <span class="sk-chip sk-chip-r glass-light eyebrow">{{ t('sketch.sketchLabel') }}</span>

        <div class="sk-line" aria-hidden="true" />
        <button
          type="button"
          class="sk-handle glass"
          role="slider"
          :aria-label="t('sketch.handle')"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(pos)"
          data-cursor="link"
          @keydown="key"
        >
          <UIcon name="i-lucide-chevron-left" class="size-4" />
          <span class="sk-handle-txt">{{ t('sketch.drag') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-4" />
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sk {
  background: #1b1311;
}
.sk-wrap {
  perspective: 1600px;
}
.sk-stage {
  --x: 0%;
  position: relative;
  max-width: 88rem;
  margin-inline: auto;
  aspect-ratio: 16 / 9;
  border-radius: 1.6rem;
  overflow: hidden;
  touch-action: pan-y;
  cursor: ew-resize;
  user-select: none;
  transform-origin: 50% 0%;
  box-shadow: 0 60px 120px -60px rgb(0 0 0 / 0.9);
  will-change: transform;
}
.sk-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
.sk-photo {
  clip-path: inset(0 calc(100% - var(--x)) 0 0);
}
.sk-notes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.sk-note path {
  fill: none;
  stroke: #b3241c;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  opacity: 0.88;
}
.sk-note text {
  fill: #b3241c;
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 600;
  font-size: 40px;
  paint-order: stroke;
  stroke: rgb(244 238 226 / 0.92);
  stroke-width: 12px;
  stroke-linejoin: round;
}
.sk-line {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--x);
  width: 2px;
  margin-left: -1px;
  background: linear-gradient(180deg, transparent, rgb(255 248 236 / 0.95) 12%, rgb(255 248 236 / 0.95) 88%, transparent);
  box-shadow: 0 0 24px rgb(255 240 210 / 0.6);
  pointer-events: none;
}
.sk-handle {
  position: absolute;
  top: 50%;
  left: var(--x);
  margin: -1.6rem 0 0 -3.6rem;
  width: 7.2rem;
  height: 3.2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  border-radius: 999px;
  color: var(--color-cream);
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  transition: width 0.6s var(--ease-out-expo), margin 0.6s var(--ease-out-expo);
}
.sk-handle :deep(.iconify),
.sk-handle > span:not(.sk-handle-txt) {
  transition: translate 0.6s var(--ease-out-expo);
}
.sk-stage:hover .sk-handle > :first-child {
  translate: -3px 0;
}
.sk-stage:hover .sk-handle > :last-child {
  translate: 3px 0;
}
/* sudrayotganda tutqich ixchamlashadi, yozuv yashirinadi */
.is-drag .sk-handle {
  width: 3.2rem;
  margin-left: -1.6rem;
}
.sk-handle-txt {
  overflow: hidden;
  max-width: 5rem;
  transition: max-width 0.5s var(--ease-out-expo), opacity 0.3s ease;
}
.is-drag .sk-handle-txt {
  max-width: 0;
  opacity: 0;
}
.sk-handle:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 3px;
}
.sk-chip {
  position: absolute;
  top: 1.2rem;
  padding: 0.5rem 0.9rem;
  border-radius: 999px;
  font-size: 0.65rem;
  pointer-events: none;
  transition: opacity 0.5s ease;
}
.sk-chip-l {
  left: 1.2rem;
  color: var(--color-cream);
}
.sk-chip-r {
  right: 1.2rem;
  color: var(--color-ink);
}
@media (max-width: 767px) {
  .sk-stage {
    border-radius: 1rem;
  }
  .sk-note text {
    font-size: 56px;
  }
  .sk-handle {
    width: 3rem;
    height: 3rem;
    margin: -1.5rem 0 0 -1.5rem;
  }
  .sk-handle-txt {
    display: none;
  }
}
</style>
