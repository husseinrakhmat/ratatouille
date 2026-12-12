<script setup lang="ts">
/**
 * Buyurtma yuborilgandan keyingi lahza — "dasturxon yig'ildi".
 * Chekdagi har bir likopcha o'z joyidan uchib chiqib, yuqoridan olingan dasturxon
 * suratidagidek doira bo'ylab navbat bilan qo'nadi. Hammasi joyiga tushgach o'rtada
 * buyurtma raqami chiqadi, kuzatish kodi tablodagidek harfma-harf aylanib to'xtaydi.
 */
export interface FinalePlate {
  key: string;
  src: string | null;
  name: string;
  qty: number;
  from: DOMRect | null;
}
const props = defineProps<{ plates: FinalePlate[]; number: number; code: string }>();
const emit = defineEmits<{ track: [] }>();
const { t } = useI18n();

const root = ref<HTMLElement>();
const showCode = ref(false);
const shown = computed(() => props.plates.slice(0, 8));
const extra = computed(() => props.plates.length - shown.value.length);
const size = computed(() => (shown.value.length > 6 ? 132 : shown.value.length > 4 ? 150 : 172));

/** Doiradagi joy: tepadan boshlab soat yo'nalishida; har biriga o'z burilishi. */
function place(i: number) {
  const n = shown.value.length;
  const a = n === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i / n) * Math.PI * 2;
  const r = 'min(34vh, 19rem)';
  return {
    left: `calc(50% + ${Math.cos(a).toFixed(4)} * ${r} - ${size.value / 2}px)`,
    top: `calc(50% + ${Math.sin(a).toFixed(4)} * ${r} - ${size.value / 2}px)`,
    width: `${size.value}px`,
    '--rot': `${((i * 47) % 50) - 25}deg`,
  };
}

onMounted(async () => {
  await nextTick();
  const { gsap, reduced } = useMotion();
  const el = root.value!;
  const q = (s: string) => [...el.querySelectorAll<HTMLElement>(s)];
  const d = reduced ? 0.01 : 1;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo(q('.fin-bg'), { opacity: 0 }, { opacity: 1, duration: 0.7 * d, ease: 'power2.out' }, 0)
    .fromTo(q('.fin-ring'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.2 * d, ease: 'power2.inOut' }, 0.2);

  q('.fin-plate').forEach((p, i) => {
    const plate = shown.value[i]!;
    const b = p.getBoundingClientRect();
    const a = plate.from;
    const from = a && a.width
      ? { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: a.width / b.width }
      : { x: 0, y: innerHeight * 0.6, scale: 0.5 };
    const at = 0.25 + i * 0.13;
    const rot = Number.parseFloat(getComputedStyle(p).getPropertyValue('--rot')) || 0;
    // x va y alohida yumshatiladi — likopcha to'g'ri chiziq emas, yoy bo'ylab uchadi
    tl.fromTo(p, { x: from.x }, { x: 0, duration: 1.15 * d, ease: 'power2.inOut' }, at)
      .fromTo(p, { y: from.y }, { y: 0, duration: 1.15 * d, ease: 'power3.inOut' }, at)
      .fromTo(p, { scale: from.scale, rotation: rot - 220 }, { scale: 1, rotation: rot, duration: 1.15 * d, ease: 'power3.inOut' }, at)
      .fromTo(p.querySelector('.fin-shadow'), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.7 * d }, at + 0.85 * d)
      .to(p, { keyframes: [{ scale: 1.035, duration: 0.12 * d, ease: 'power2.out' }, { scale: 1, duration: 0.6 * d, ease: 'elastic.out(1, 0.5)' }] }, at + 1.1 * d)
      .fromTo(p.querySelectorAll('.fin-qty'), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6 * d, ease: 'back.out(2.5)' }, at + 1.2 * d);
  });

  const landed = 0.25 + shown.value.length * 0.13 + 1.1 * d;
  tl.fromTo(q('.fin-eyebrow'), { letterSpacing: '0.7em', opacity: 0 }, { letterSpacing: '0.3em', opacity: 1, duration: 1.2 * d }, landed - 0.3)
    .fromTo(q('.fin-title .split-char'), { yPercent: 115, rotationX: -80, opacity: 0 }, { yPercent: 0, rotationX: 0, opacity: 1, stagger: 0.025, duration: 1.1 * d }, landed - 0.15)
    .fromTo(q('.fin-num'), { y: 18, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.9 * d, clearProps: 'filter' }, landed + 0.25)
    .add(() => (showCode.value = true), landed + 0.35)
    .fromTo(q('.fin-code-label'), { opacity: 0 }, { opacity: 1, duration: 0.6 * d }, landed + 0.35)
    .fromTo(q('.fin-cta'), { y: 20, opacity: 0, scale: 0.92 }, { y: 0, opacity: 1, scale: 1, duration: 1 * d, ease: 'back.out(1.6)' }, landed + 1.3);
  root.value?.querySelector<HTMLElement>('.fin-cta button, .fin-cta a')?.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <div ref="root" class="fin" role="dialog" aria-modal="true" :aria-label="t('checkout.doneTitle')">
      <div class="fin-bg" />
      <svg class="fin-rings" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <circle class="fin-ring" cx="50" cy="50" r="46" pathLength="1" />
      </svg>

      <div v-for="(p, i) in shown" :key="p.key" class="fin-plate" :style="place(i)">
        <span class="fin-shadow" aria-hidden="true" />
        <MenuPlate :src="p.src" :name="p.name" eager />
        <span v-if="p.qty > 1" class="fin-qty tabular-nums">×{{ p.qty }}</span>
      </div>

      <div class="fin-center">
        <p class="fin-eyebrow text-[0.7rem] font-semibold text-wine uppercase">{{ t('order.eyebrow', { n: number }) }}</p>
        <SplitText :text="t('checkout.doneTitle')" tag="h2" chars class="fin-title mt-3 block font-serif text-[clamp(2.2rem,3.6vw,3.4rem)] leading-[0.95] text-ink [perspective:700px]" />
        <p v-if="extra > 0" class="fin-num mt-2 text-sm text-ink/55">+{{ extra }}</p>
        <p class="fin-code-label mt-6 text-[0.66rem] tracking-[0.26em] text-ink/50 uppercase">{{ t('checkout.doneCode') }}</p>
        <div class="fin-num mt-2.5"><CheckoutCodeFlap :code="code" :play="showCode" size="md" /></div>
        <div class="fin-cta mt-7">
          <RButton :label="t('checkout.track')" variant="wine" size="md" @click="emit('track')" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.fin { position: fixed; inset: 0; z-index: 90; overflow: hidden; }
.fin-bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 50%, rgb(255 252 246 / 0.96) 0%, rgb(246 240 230 / 0.94) 45%, rgb(232 222 205 / 0.97) 100%);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}
.fin-rings {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(min(34vh, 19rem) * 2 + 2rem);
  height: calc(min(34vh, 19rem) * 2 + 2rem);
  translate: -50% -50%;
}
.fin-ring { fill: none; stroke: rgb(200 155 90 / 0.5); stroke-width: 0.18; stroke-dasharray: 1; }
.fin-plate { position: absolute; z-index: 2; transform: rotate(var(--rot)); will-change: transform; }
.fin-shadow {
  position: absolute;
  inset: 8% 4% -6%;
  border-radius: 9999px;
  background: radial-gradient(closest-side, rgb(42 26 23 / 0.28), transparent);
  filter: blur(10px);
  z-index: -1;
}
.fin-qty {
  position: absolute;
  right: 4%;
  bottom: 6%;
  display: grid;
  place-items: center;
  min-width: 2.2rem;
  height: 2.2rem;
  padding: 0 0.5rem;
  border-radius: 9999px;
  font-family: var(--font-serif);
  font-size: 1.05rem;
  font-style: italic;
  color: var(--color-cream);
  background: var(--color-wine);
  box-shadow: 0 8px 18px -8px rgb(42 26 23 / 0.7);
  transform: rotate(calc(var(--rot) * -1));
}
.fin-center {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 3;
  width: min(24rem, 80vw);
  translate: -50% -50%;
  text-align: center;
}
</style>
