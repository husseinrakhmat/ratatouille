<script setup lang="ts">
/**
 * Suzuvchi shisha header. Fon rangiga qarab ohangini o'zgartiradi (vino → krem),
 * hikoya boblarida o'rtadagi navigatsiya o'rniga bob nomi "almashinib" chiqadi.
 */
const { t } = useI18n();
const localePath = useLocalePath();
const tone = useHeaderTone();
const title = useHeaderTitle();
const menuOpen = useMenuOpen();
const introDone = useIntroDone();
const barTone = computed(() => (menuOpen.value ? 'light' : tone.value));
const { count: cartCount } = useCart();
const cartPulse = useCartPulse();
const cartOpen = useCartOpen();

// Savatga taom qo'shilganda: belgi "yutib" oladi, raqam yangisiga aylanadi
watch(cartPulse, () => {
  const { gsap, reduced } = useMotion();
  if (reduced) return;
  const btn = document.querySelector('[data-cart-target]');
  gsap.fromTo(btn, { scale: 1 }, { keyframes: [{ scale: 1.28, rotate: -10, duration: 0.18, ease: 'power2.out' }, { scale: 1, rotate: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }] });
  gsap.fromTo(btn?.querySelector('.cart-badge') ?? null, { yPercent: -60, scale: 1.6 }, { yPercent: 0, scale: 1, duration: 0.7, ease: 'expo.out' });
});

const links = computed(() => [
  { label: t('nav.home'), to: '#top' },
  { label: t('nav.menu'), to: '/menu' },
  { label: t('nav.blog'), to: '/blog' },
  { label: t('nav.reserve'), to: '#tables' },
  { label: t('nav.contact'), to: '#contact' },
]);
const { hrefFor, follow, isHome } = useNav();
const route = useRoute();

const bar = ref<HTMLElement>();
const pill = ref<HTMLElement>();
const navEl = ref<HTMLElement>();
const active = ref(0);
let motion: ReturnType<typeof useMotion> | undefined;

function placePill(i: number, instant = false) {
  const link = navEl.value?.querySelectorAll<HTMLElement>('a')[i];
  if (!link || !pill.value || !motion) return;
  motion.gsap.to(pill.value, {
    x: link.offsetLeft,
    width: link.offsetWidth,
    duration: instant ? 0 : 0.6,
    ease: 'expo.out',
  });
}

function onBarMove(e: PointerEvent) {
  const r = bar.value!.getBoundingClientRect();
  bar.value!.style.setProperty('--gx', `${e.clientX - r.left}px`);
  bar.value!.style.setProperty('--gy', `${e.clientY - r.top}px`);
  bar.value!.style.setProperty('--glass-hover', '1');
}
function onBarLeave() {
  bar.value?.style.setProperty('--glass-hover', '0');
}

function go(e: MouseEvent, to: string, i: number) {
  e.preventDefault();
  active.value = i;
  follow(to);
}

// Blog sahifasida "Blog" tabletkasi faol bo'ladi
watch(
  () => route.path,
  () => {
    active.value = isHome.value ? 0 : Math.max(0, links.value.findIndex((l) => !l.to.startsWith('#') && route.path.includes(l.to)));
    nextTick(() => placePill(active.value, true));
  },
  { immediate: true },
);

onMounted(() => {
  motion = useMotion();
  nextTick(() => placePill(active.value, true));
  window.addEventListener('resize', () => placePill(active.value, true));
});

// Navigatsiya qaytib chiqqanda faol "tabletka" joyiga qo'yiladi
watch(title, (v) => {
  if (!v) setTimeout(() => placePill(active.value, true), 60);
});

// Kirish animatsiyasi tugagach header yuqoridan "suzib" tushadi
watch(
  introDone,
  (done) => {
    if (!done || !bar.value) return;
    const { gsap, reduced } = useMotion();
    gsap.fromTo(
      bar.value,
      { yPercent: -160, scaleX: 0.86, opacity: 0 },
      { yPercent: 0, scaleX: 1, opacity: 1, duration: reduced ? 0.01 : 1.4, ease: 'expo.out', delay: 0.15 },
    );
    gsap.fromTo(
      bar.value.querySelectorAll('[data-hitem]'),
      { y: -14, opacity: 0, filter: 'blur(6px)' },
      { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 1, delay: 0.45 },
    );
  },
  { flush: 'post' },
);
</script>

<template>
  <header class="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
    <div
      ref="bar"
      data-reveal
      class="glass pointer-events-auto mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-3 rounded-full pr-2 pl-5 sm:h-16 sm:pl-7"
      :class="[barTone === 'dark' ? 'glass-light text-ink' : 'text-cream']"
      @pointermove="onBarMove"
      @pointerleave="onBarLeave"
    >
      <a :href="localePath('/')" class="group flex flex-col leading-none" data-hitem data-cursor="link" @click="go($event, '#top', 0)">
        <span class="font-serif text-[1.35rem] font-semibold tracking-[0.02em] uppercase sm:text-2xl">Ratatouille</span>
        <span class="mt-0.5 font-serif text-[0.72rem] italic opacity-70">{{ t('story.brandSub') }}</span>
      </a>

      <!-- O'rta qism: navigatsiya yoki bob nomi -->
      <div class="relative hidden h-8 flex-1 items-center justify-center overflow-hidden md:flex" data-hitem>
        <Transition name="swap" mode="out-in">
          <nav v-if="!title" ref="navEl" key="nav" class="relative flex items-center gap-1">
            <span ref="pill" class="nav-pill absolute top-0 left-0 h-8 rounded-full" aria-hidden="true" />
            <a
              v-for="(link, i) in links"
              :key="link.to"
              :href="hrefFor(link.to)"
              class="relative z-[1] rounded-full px-4 py-2 text-[0.68rem] font-medium tracking-[0.18em] uppercase opacity-80 transition-opacity hover:opacity-100"
              :class="{ 'opacity-100': active === i }"
              data-cursor="link"
              @pointerenter="placePill(i)"
              @pointerleave="placePill(active)"
              @click="go($event, link.to, i)"
            >
              {{ link.label }}
            </a>
          </nav>
          <p v-else :key="title" class="eyebrow">{{ title }}</p>
        </Transition>
      </div>

      <div class="flex items-center gap-2">
        <span class="hidden sm:contents">
        <RButton
          size="sm"
          :variant="barTone === 'dark' ? 'outline-ink' : 'outline-cream'"
          :label="t('nav.reserve')"
          :arrow="false"
          to="#tables"
          data-hitem
        />
        </span>
        <button
          type="button"
          class="icon-btn"
          :class="barTone === 'dark' ? 'bg-wine text-cream' : 'bg-cream text-wine'"
          :aria-label="`${t('nav.cart')}: ${cartCount}`"
          data-cursor="link"
          data-cart-target
          data-hitem
          @click="cartOpen = true"
        >
          <UIcon name="i-lucide-shopping-bag" class="cart-ico size-4" />
          <span class="cart-badge tabular-nums">{{ cartCount }}</span>
        </button>
        <button
          type="button"
          class="burger"
          :class="{ 'is-open': menuOpen }"
          :aria-label="menuOpen ? t('nav.close') : t('nav.open')"
          :aria-expanded="menuOpen"
          data-cursor="link"
          data-hitem
          @click="menuOpen = !menuOpen"
        >
          <span /><span />
        </button>
      </div>
    </div>
  </header>
  <SiteMenu />
</template>

<style scoped>
.nav-pill {
  background: currentColor;
  opacity: 0.1;
  width: 0;
}
.icon-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 999px;
  transition: transform 0.5s var(--ease-out-expo), background-color 0.7s, color 0.7s;
}
.icon-btn:hover { transform: rotate(-8deg) scale(1.06); }
.icon-btn:active { transform: scale(0.9); }
.cart-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 1rem;
  height: 1rem;
  border-radius: 999px;
  background: var(--color-gold);
  color: var(--color-ink);
  font-size: 0.6rem;
  font-weight: 700;
  line-height: 1rem;
}
.burger {
  position: relative;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 999px;
}
.burger span {
  position: absolute;
  left: 50%;
  width: 1.15rem;
  height: 1.5px;
  background: currentColor;
  border-radius: 2px;
  transition: transform 0.7s var(--ease-out-expo), width 0.7s var(--ease-out-expo);
}
.burger span:first-child { transform: translate(-50%, -4px); }
.burger span:last-child { transform: translate(-50%, 4px); width: 0.75rem; margin-left: 0.2rem; }
.burger:hover span:last-child { width: 1.15rem; margin-left: 0; }
.burger.is-open span:first-child { transform: translate(-50%, 0) rotate(45deg); }
.burger.is-open span:last-child { transform: translate(-50%, 0) rotate(-45deg); width: 1.15rem; margin-left: 0; }

.swap-enter-active,
.swap-leave-active { transition: transform 0.55s var(--ease-out-expo), opacity 0.4s, filter 0.5s; }
.swap-enter-from { transform: translateY(110%); opacity: 0; filter: blur(4px); }
.swap-leave-to { transform: translateY(-110%); opacity: 0; filter: blur(4px); }
</style>
