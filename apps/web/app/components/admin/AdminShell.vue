<script setup lang="ts">
import { isOpenAt } from '@ratatouille/shared';
/**
 * Admin paneli qobig'i: to'q "oshxona" ramkasi ichida suzib turgan krem varaq —
 * iPad'dagi ilova kabi. Chapda shisha yon panel: faol bo'lim ostida oltin tabletka
 * sirpanadi. Tepada sahifa nomi, Toshkent soati va restoran holati.
 */
const props = defineProps<{ title: string; eyebrow?: string }>();
const { me, signOut } = useAdmin();
const route = useRoute();
const localePath = useLocalePath();

interface NavItem { to: string; icon: string; label: string; soon?: boolean; admin?: boolean }
const NAV: NavItem[] = [
  { to: '/admin', icon: 'i-lucide-layout-dashboard', label: 'Bosh panel' },
  { to: '/admin/orders', icon: 'i-lucide-receipt-text', label: 'Buyurtmalar' },
  { to: '/admin/reservations', icon: 'i-lucide-calendar-check', label: 'Band qilishlar' },
  { to: '/admin/menu', icon: 'i-lucide-utensils', label: 'Menyu', admin: true },
  { to: '/admin/floor', icon: 'i-lucide-armchair', label: 'Zal xaritasi', admin: true },
  { to: '/admin/blog', icon: 'i-lucide-newspaper', label: 'Blog', admin: true },
  { to: '/admin/content', icon: 'i-lucide-layout-template', label: 'Sayt kontenti', soon: true, admin: true },
  { to: '/admin/settings', icon: 'i-lucide-settings-2', label: 'Sozlamalar', admin: true },
];
const nav = computed(() => NAV.filter((n) => !n.admin || me.value?.role === 'admin'));
const isActive = (to: string) => {
  const p = route.path.replace(/^\/(uz-Cyrl|ru|en)(?=\/)/, '');
  return to === '/admin' ? p === '/admin' || p === '/admin/' : p.startsWith(to);
};

// Toshkent soati
const clock = ref('');
const open = ref(false);
const settings = useSettings();
const paused = computed(() => settings.value.ordering.paused);
function tick() {
  const t = new Date(Date.now() + 5 * 3_600_000);
  clock.value = `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
  open.value = isOpenAt(settings.value, Date.now());
}
watch(settings, tick);

const initials = computed(() => {
  const src = me.value?.fullName || me.value?.email || '?';
  return src.split(/[\s@.]/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join('');
});

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

function placePill(instant = false) {
  if (!motion) return;
  const el = q('.nav-item.is-on')[0];
  const pill = q('.nav-pill')[0];
  if (!el || !pill) return;
  motion.gsap.to(pill, { y: el.offsetTop, height: el.offsetHeight, opacity: 1, duration: instant || motion.reduced ? 0 : 0.8, ease: 'expo.out' });
}
watch(() => route.path, () => nextTick(() => placePill()));

const leaving = ref(false);
async function logout() {
  leaving.value = true;
  if (motion && !motion.reduced) await motion.gsap.to(q('.sheet'), { scale: 0.96, opacity: 0, filter: 'blur(8px)', duration: 0.6, ease: 'expo.in' });
  await signOut();
  await navigateTo(localePath('/admin/login'));
}

let clockTimer: ReturnType<typeof setInterval> | undefined;
onMounted(async () => {
  motion = useMotion();
  tick();
  clockTimer = setInterval(tick, 15_000);
  await nextTick();
  placePill(true);
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.side'), { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 1.1 * d }, 0)
    .fromTo(q('.side [data-s]'), { x: -18, opacity: 0, filter: 'blur(6px)' }, { x: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.045, duration: 0.9 * d, clearProps: 'filter' }, 0.15)
    .fromTo(q('.nav-pill'), { scaleX: 0.4, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 0.9 * d }, 0.5)
    .fromTo(q('.sheet'), { y: 50, opacity: 0, scale: 0.985, transformOrigin: '50% 0%' }, { y: 0, opacity: 1, scale: 1, duration: 1.3 * d, clearProps: 'transform' }, 0.05)
    .fromTo(q('.top [data-t]'), { y: -12, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.06, duration: 0.9 * d }, 0.35)
    .fromTo(q('.page-title .split-char'), { yPercent: 115, opacity: 0, rotationX: -70 }, { yPercent: 0, opacity: 1, rotationX: 0, stagger: 0.018, duration: 1.1 * d }, 0.3);
});
onBeforeUnmount(() => clearInterval(clockTimer));
</script>

<template>
  <div ref="root" class="admin" :class="{ 'is-leaving': leaving }">
    <aside class="side">
      <div class="px-6 pt-7" data-s>
        <p class="font-serif text-[1.65rem] leading-none tracking-[0.04em] text-cream">RATATOUILLE</p>
        <p class="mt-1.5 text-[0.62rem] font-semibold tracking-[0.32em] text-gold/80 uppercase">Boshqaruv</p>
      </div>

      <nav class="relative mt-10 px-3" aria-label="Admin">
        <span class="nav-pill" aria-hidden="true" />
        <template v-for="n in nav" :key="n.to">
          <NuxtLink v-if="!n.soon" :to="localePath(n.to)" class="nav-item" :class="{ 'is-on': isActive(n.to) }" data-s>
            <UIcon :name="n.icon" class="size-[1.05rem]" />{{ n.label }}
          </NuxtLink>
          <span v-else class="nav-item is-soon" :title="`${n.label} — keyingi bosqichda`" data-s>
            <UIcon :name="n.icon" class="size-[1.05rem]" />{{ n.label }}<em>tez orada</em>
          </span>
        </template>
      </nav>

      <div class="mt-auto p-3" data-s>
        <a href="/" target="_blank" rel="noopener" class="site-link"><UIcon name="i-lucide-arrow-up-right" class="size-4" />Saytni ochish</a>
        <div class="user">
          <span class="avatar">{{ initials }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm text-cream">{{ me?.fullName || me?.email }}</span>
            <span class="role">{{ me?.role === 'admin' ? 'Egasi' : 'Xodim' }}</span>
          </span>
          <button type="button" class="logout" aria-label="Chiqish" title="Chiqish" @click="logout"><UIcon name="i-lucide-log-out" class="size-4" /></button>
        </div>
      </div>
    </aside>

    <main class="sheet">
      <header class="top">
        <div>
          <p v-if="props.eyebrow" class="text-[0.66rem] font-semibold tracking-[0.3em] text-wine uppercase" data-t>{{ props.eyebrow }}</p>
          <SplitText :key="title" :text="title" tag="h1" chars class="page-title mt-1.5 block font-serif text-[2.6rem] leading-none text-ink [perspective:600px]" />
        </div>
        <div class="flex items-center gap-3">
          <span v-if="paused" class="chip chip-paused" data-t><span class="dot is-paused" />Buyurtmalar pauzada</span>
          <span class="chip" data-t><span class="dot" :class="open ? 'is-open' : 'is-closed'" />{{ open ? 'Restoran ochiq' : 'Restoran yopiq' }}</span>
          <span class="chip tabular-nums" data-t><UIcon name="i-lucide-clock-3" class="size-3.5 opacity-60" />Toshkent {{ clock }}</span>
          <slot name="actions" />
        </div>
      </header>
      <div class="px-10 pb-12">
        <slot />
      </div>
    </main>
  </div>
</template>

<style scoped>
.admin {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  min-height: 100svh;
  padding: 0.75rem 0.75rem 0.75rem 0;
  background:
    radial-gradient(60rem 40rem at 0% 0%, rgb(106 26 28 / 0.55), transparent 60%),
    radial-gradient(40rem 30rem at 100% 100%, rgb(200 155 90 / 0.12), transparent 60%),
    #160d0b;
  color: var(--color-ink);
}
.side { position: sticky; top: 0.75rem; display: flex; flex-direction: column; height: calc(100svh - 1.5rem); }
.nav-pill {
  position: absolute;
  top: 0;
  left: 0.75rem;
  right: 0.75rem;
  border-radius: 1rem;
  background: linear-gradient(180deg, rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.05));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.14), inset 0 0 0 1px rgb(200 155 90 / 0.25), 0 10px 30px -12px rgb(0 0 0 / 0.6);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  opacity: 0;
  pointer-events: none;
}
.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.85rem;
  height: 2.85rem;
  padding: 0 0.95rem;
  border-radius: 1rem;
  font-size: 0.9rem;
  color: rgb(239 231 217 / 0.6);
  transition: color 0.4s, translate 0.5s var(--ease-out-expo);
}
.nav-item:hover:not(.is-soon) { color: var(--color-cream); translate: 3px 0; }
.nav-item.is-on { color: var(--color-cream); }
.nav-item.is-on :deep(svg), .nav-item.is-on .iconify { color: var(--color-gold); }
.nav-item.is-soon { color: rgb(239 231 217 / 0.28); cursor: default; }
.nav-item em { margin-left: auto; font-size: 0.58rem; font-style: normal; letter-spacing: 0.14em; text-transform: uppercase; color: rgb(200 155 90 / 0.55); }
.site-link { display: flex; align-items: center; gap: 0.6rem; height: 2.5rem; padding: 0 0.95rem; border-radius: 0.9rem; font-size: 0.82rem; color: rgb(239 231 217 / 0.55); transition: color 0.3s, background-color 0.3s; }
.site-link:hover { color: var(--color-cream); background: rgb(255 255 255 / 0.05); }
.user { display: flex; align-items: center; gap: 0.75rem; margin-top: 0.5rem; padding: 0.7rem; border-radius: 1.1rem; background: rgb(255 255 255 / 0.05); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06); }
.avatar { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; flex-shrink: 0; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; color: var(--color-ink); background: linear-gradient(135deg, #e3c08a, var(--color-gold)); }
.role { display: block; font-size: 0.6rem; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: var(--color-gold); }
.logout { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 9999px; color: rgb(239 231 217 / 0.5); transition: color 0.3s, background-color 0.3s, rotate 0.5s var(--ease-out-expo); }
.logout:hover { color: var(--color-cream); background: rgb(255 255 255 / 0.08); rotate: -12deg; }

.sheet {
  min-height: calc(100svh - 1.5rem);
  border-radius: 2rem;
  background: radial-gradient(120% 60% at 100% 0%, #fffaf2 0%, transparent 60%), var(--color-cream);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08), 0 40px 120px -40px rgb(0 0 0 / 0.8);
  overflow: clip;
}
.top { display: flex; align-items: flex-end; justify-content: space-between; gap: 1.5rem; padding: 2.4rem 2.5rem 2rem; }
.chip { display: inline-flex; align-items: center; gap: 0.5rem; height: 2.3rem; padding: 0 0.95rem; border-radius: 9999px; font-size: 0.78rem; color: rgb(42 26 23 / 0.75); background: rgb(255 255 255 / 0.6); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9); }
.dot { position: relative; width: 0.5rem; height: 0.5rem; border-radius: 9999px; }
.dot.is-open { background: #5aa469; }
.dot.is-open::after { content: ''; position: absolute; inset: -4px; border-radius: inherit; border: 1px solid #5aa469; animation: ping 2s var(--ease-out-expo) infinite; }
.dot.is-closed { background: #a23a22; }
@keyframes ping { from { opacity: 0.9; scale: 0.5; } to { opacity: 0; scale: 1.7; } }
.chip-paused { color: #7a4a0c; background: rgb(200 155 90 / 0.25) !important; }
.dot.is-paused { background: #c8862a; animation: pp 1.6s ease-in-out infinite; }
@keyframes pp { 50% { opacity: 0.3; } }
</style>
