<script setup lang="ts">
/**
 * Menyu kartasi. Ikki ko'rinishda ishlaydi (kartalar / bosma menyu ro'yxati) — DOM bir xil,
 * faqat joylashuv o'zgaradi, shuning uchun sahifa ular orasida Flip bilan "quyiladi".
 *  - sichqonchaga qarab karta 3D egiladi, likopcha esa undan oldinga chiqib aylanadi;
 *  - "+" tugmasi bosilganda u cho'zilib "− 1 +" hisoblagichiga aylanadi, taom savatga uchadi.
 */
import type { MenuItem } from '@ratatouille/shared';
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

const props = defineProps<{ item: MenuItem; lang: Locale; drink?: boolean }>();
const emit = defineEmits<{ open: [item: MenuItem, from: HTMLElement] }>();
const { t } = useI18n();
const cart = useCart();
const fly = useFlyToCart();

const name = computed(() => pickText(props.item.name, props.lang));
const desc = computed(() => (props.item.description ? pickText(props.item.description, props.lang) : ''));
const src = computed(() => menuImage(props.item));
const qty = computed(() => cart.qtyOf(props.item.id));
const weight = computed(() => (props.item.weight ? t(props.drink ? 'menu.ml' : 'menu.grams', { n: props.item.weight }) : ''));

const TAG_ICON: Record<string, string> = { spicy: 'i-lucide-flame', vegetarian: 'i-lucide-leaf', new: 'i-lucide-sparkles', popular: 'i-lucide-heart' };

const root = ref<HTMLElement>();
const inner = ref<HTMLElement>();
const plate = ref<HTMLElement>();
const addEl = ref<HTMLElement>();
let rx: ((v: number) => void) | undefined;
let ry: ((v: number) => void) | undefined;
let pr: ((v: number) => void) | undefined;

onMounted(() => {
  const { gsap, reduced } = useMotion();
  if (reduced || !inner.value || !plate.value) return;
  const ease = { duration: 0.9, ease: 'power3.out' };
  rx = gsap.quickTo(inner.value, 'rotationX', ease);
  ry = gsap.quickTo(inner.value, 'rotationY', ease);
  pr = gsap.quickTo(plate.value, 'rotation', { duration: 1.4, ease: 'power3.out' });
  gsap.set(inner.value, { transformPerspective: 1100 });
});

function onMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || !inner.value || root.value?.closest('.is-list')) return;
  const r = inner.value.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  rx?.(-y * 9);
  ry?.(x * 11);
  pr?.(x * 26);
  inner.value.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
  inner.value.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
}
function onLeave() {
  rx?.(0);
  ry?.(0);
  pr?.(0);
}

function open() {
  if (plate.value) emit('open', props.item, plate.value);
}

function pop() {
  const { gsap, reduced } = useMotion();
  if (reduced || !addEl.value) return;
  gsap.fromTo(addEl.value, { scale: 1 }, { keyframes: [{ scale: 0.9, duration: 0.1, ease: 'power2.out' }, { scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.45)' }] });
}

function add(e: MouseEvent) {
  if (!props.item.isAvailable) return;
  cart.add({ id: props.item.id, slug: props.item.slug, price: props.item.price });
  pop();
  fly(plate.value ?? (e.currentTarget as HTMLElement), props.item.slug, 0, menuImage(props.item, true));
}
function step(d: number) {
  if (d > 0) cart.add({ id: props.item.id, slug: props.item.slug, price: props.item.price });
  else cart.setQty(props.item.id, qty.value - 1);
  pop();
}
</script>

<template>
  <article
    ref="root"
    class="mcard"
    :class="{ 'is-off': !item.isAvailable }"
    :data-flip-id="item.id"
    :data-id="item.id"
  >
    <div ref="inner" class="mcard-inner" @pointermove="onMove" @pointerleave="onLeave">
      <span class="glare" aria-hidden="true" />
      <button type="button" class="plate-btn" :aria-label="`${name} — ${t('menu.details')}`" data-cursor="link" @click="open">
        <span ref="plate" class="plate-wrap" :data-flip-id="`p-${item.id}`">
          <MenuPlate :src="src" :name="name" />
        </span>
      </button>

      <div class="body">
        <div class="meta">
          <span v-for="tag in item.tags" :key="tag" class="tag" :class="`tag-${tag}`" :title="t(`menu.${tag}`)">
            <UIcon :name="TAG_ICON[tag] ?? 'i-lucide-dot'" class="size-3" />
            <span class="tag-label">{{ t(`menu.${tag}`) }}</span>
          </span>
          <span v-if="weight" class="weight tabular-nums">{{ weight }}</span>
        </div>

        <h3 class="name">
          <button type="button" data-cursor="link" @click="open">{{ name }}</button>
        </h3>
        <span class="leader" aria-hidden="true" />
        <p v-if="desc" class="desc">{{ desc }}</p>

        <div class="foot">
          <span class="price tabular-nums">{{ formatPrice(item.price, lang) }}</span>
          <span v-if="!item.isAvailable" class="off-badge">{{ t('menu.unavailable') }}</span>
          <div v-else ref="addEl" class="add" :class="{ 'has-qty': qty > 0 }">
            <Transition name="add-swap" mode="out-in">
              <button v-if="!qty" key="plus" type="button" class="add-plus" :aria-label="`${t('menu.add')}: ${name}`" data-cursor="link" @click="add">
                <UIcon name="i-lucide-plus" class="size-4" />
                <span class="add-label">{{ t('menu.add') }}</span>
              </button>
              <div v-else key="step" class="add-step">
                <button type="button" :aria-label="t('menu.less')" data-cursor="link" @click="step(-1)"><UIcon name="i-lucide-minus" class="size-3.5" /></button>
                <span class="add-n tabular-nums" aria-live="polite">
                  <Transition name="roll" mode="out-in"><span :key="qty" class="block">{{ qty }}</span></Transition>
                </span>
                <button type="button" :aria-label="t('menu.more')" data-cursor="link" @click="step(1)"><UIcon name="i-lucide-plus" class="size-3.5" /></button>
              </div>
            </Transition>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.mcard {
  --pad: 1.4rem;
  position: relative;
  display: flex;
  flex-direction: column;
  perspective: 1100px;
}
.mcard-inner {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: calc(var(--pad) + 6.4rem) var(--pad) var(--pad);
  margin-top: 6.2rem;
  border-radius: 2rem;
  background: linear-gradient(180deg, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.34));
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.9),
    inset 0 0 0 1px rgb(255 255 255 / 0.55),
    0 30px 60px -34px rgb(42 26 23 / 0.45);
  transform-style: preserve-3d;
  will-change: transform;
  transition: box-shadow 0.6s var(--ease-out-expo);
}
.mcard-inner:hover {
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.95),
    inset 0 0 0 1px rgb(255 255 255 / 0.75),
    0 44px 80px -36px rgb(42 26 23 / 0.55);
}
.glare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(420px circle at var(--gx, 50%) var(--gy, 0%), rgb(255 255 255 / 0.55), transparent 55%);
  opacity: 0;
  transition: opacity 0.5s ease;
}
.mcard-inner:hover .glare { opacity: 1; }

.plate-btn {
  position: absolute;
  top: -6.2rem;
  left: calc(50% - 6.25rem);
  width: 12.5rem;
  transform: translateZ(60px);
  border-radius: 9999px;
}
.plate-wrap { display: block; will-change: transform; transition: scale 0.8s var(--ease-out-expo); }
.mcard-inner:hover .plate-wrap { scale: 1.06; }

.body { display: flex; flex: 1; flex-direction: column; transform: translateZ(24px); }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; min-height: 1.5rem; }
.tag {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 1.5rem;
  padding: 0 0.55rem;
  border-radius: 9999px;
  font-size: 0.66rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: rgb(42 26 23 / 0.06);
  color: rgb(42 26 23 / 0.7);
}
.tag-spicy { background: rgb(176 52 32 / 0.1); color: #a23a22; }
.tag-vegetarian { background: rgb(74 122 66 / 0.12); color: #3f6b38; }
.tag-new { background: rgb(200 155 90 / 0.18); color: #8a6326; }
.tag-popular { background: rgb(106 26 28 / 0.09); color: var(--color-wine); }
.weight { margin-left: auto; font-size: 0.75rem; color: rgb(42 26 23 / 0.5); }

.name { margin-top: 0.8rem; font-family: var(--font-serif); font-size: 1.75rem; font-weight: 500; line-height: 1.05; color: var(--color-ink); }
.name button { text-align: left; background-image: linear-gradient(currentColor, currentColor); background-size: 0% 1px; background-repeat: no-repeat; background-position: 0 100%; transition: background-size 0.6s var(--ease-out-expo); }
.name button:hover { background-size: 100% 1px; }
.leader { display: none; }
.desc { margin-top: 0.45rem; font-size: 0.88rem; line-height: 1.5; color: rgb(42 26 23 / 0.62); }

.foot { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-top: auto; padding-top: 1.2rem; }
.price { font-family: var(--font-serif); font-size: 1.45rem; font-style: italic; color: var(--color-wine); }
.off-badge { font-size: 0.72rem; letter-spacing: 0.1em; text-transform: uppercase; color: rgb(42 26 23 / 0.5); }
.is-off .plate-wrap { filter: grayscale(0.85); opacity: 0.7; }

/* "+" tugmasi → hisoblagich */
.add {
  height: 2.75rem;
  border-radius: 9999px;
  background: var(--color-ink);
  color: var(--color-cream);
  box-shadow: 0 10px 22px -10px rgb(42 26 23 / 0.6);
  overflow: hidden;
}
.add.has-qty { background: var(--color-wine); }
.add-plus {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  height: 100%;
  padding: 0 1.05rem 0 0.85rem;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.add-plus :deep(svg) { transition: rotate 0.6s var(--ease-out-expo); }
.add-plus:hover :deep(svg) { rotate: 90deg; }
.add-step { display: flex; align-items: center; height: 100%; }
.add-step button { display: grid; place-items: center; width: 2.6rem; height: 100%; transition: background-color 0.3s; }
.add-step button:hover { background: rgb(255 255 255 / 0.12); }
.add-n { display: block; min-width: 1.4rem; overflow: hidden; text-align: center; font-weight: 600; }

.add-swap-enter-active, .add-swap-leave-active { transition: opacity 0.22s ease, transform 0.35s var(--ease-out-expo), filter 0.25s ease; }
.add-swap-enter-from { opacity: 0; transform: scale(0.7); filter: blur(4px); }
.add-swap-leave-to { opacity: 0; transform: scale(1.15); filter: blur(4px); }
.roll-enter-active, .roll-leave-active { transition: transform 0.35s var(--ease-out-expo), opacity 0.2s; }
.roll-enter-from { transform: translateY(100%); opacity: 0; }
.roll-leave-to { transform: translateY(-100%); opacity: 0; }

</style>

<style>
/* ── Bosma menyu ko'rinishi (ota elementda .is-list) ───────────── */
.is-list .mcard-inner {
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  align-items: center;
  gap: 1.4rem;
  margin-top: 0;
  padding: 0.9rem 1.2rem 0.9rem 0.9rem;
  border-radius: 1.5rem;
  background: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.is-list .mcard-inner:hover { background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.7); }
.is-list .mcard .plate-btn { position: relative; top: auto; left: auto; width: 5.5rem; translate: none; transform: none; }
.is-list .mcard .body {
  display: grid;
  grid-template-columns: auto 1fr auto;
  grid-template-areas: 'name leader foot' 'desc desc meta';
  align-items: baseline;
  column-gap: 1rem;
  transform: none;
}
.is-list .mcard .name { grid-area: name; margin: 0; font-size: 1.6rem; }
.is-list .mcard .leader { grid-area: leader; display: block; height: 1px; align-self: end; margin-bottom: 0.5rem; background-image: radial-gradient(circle, rgb(42 26 23 / 0.35) 1px, transparent 1.4px); background-size: 7px 2px; background-repeat: repeat-x; }
.is-list .mcard .desc { grid-area: desc; margin-top: 0.2rem; }
.is-list .mcard .meta { grid-area: meta; justify-content: flex-end; min-height: 0; margin-top: 0.2rem; }
.is-list .mcard .weight { margin-left: 0.4rem; }
.is-list .mcard .tag-label { display: none; }
.is-list .mcard .tag { width: 1.5rem; justify-content: center; padding: 0; }
.is-list .mcard .foot { grid-area: foot; margin: 0; padding: 0; gap: 1rem; }
.is-list .mcard .glare { display: none; }
</style>
