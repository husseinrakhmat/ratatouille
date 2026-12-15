<script setup lang="ts">
import type { Locale } from '@ratatouille/shared/i18n';
/**
 * Footer. Yuqorida — jonli holat (Toshkent vaqti bo'yicha "hozir ochiq/yopiq" va soat), sahifalar,
 * tashrif ma'lumoti va scroll progressini ko'rsatuvchi "yuqoriga" tugmasi (magnit).
 * Pastda — brend so'zi: harflar avval ingichka kontur bo'lib ko'tariladi, so'ng sousdek pastdan "to'ladi".
 * Sichqoncha harflar ustida yursa, kursor atrofida vino rangli yorug'lik ergashadi va yaqin harflar
 * 3D'da ozgina ko'tariladi.
 */
const { t } = useI18n();
const { hrefFor, follow } = useNav();
const root = ref<HTMLElement>();
const word = 'Ratatouille';
const settings = useSettings();
const { locale } = useI18n();
const hoursText = computed(() => hoursSummary(settings.value, t));
const where = computed(() => addressOf(settings.value, locale.value as Locale));

const links = computed(() => [
  { label: t('nav.home'), to: '#top' },
  { label: t('nav.menu'), to: '/menu' },
  { label: t('nav.blog'), to: '/blog' },
  { label: t('nav.reserve'), to: '#tables' },
  { label: t('nav.contact'), to: '#contact' },
]);

// ── Toshkent vaqti (faqat brauzerda: server va mijoz soati farq qilmasin) ──
const now = ref<{ h: number; m: number } | null>(null);
let clock: ReturnType<typeof setInterval> | undefined;
function readClock() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  now.value = { h, m };
}
const state = computed(() => (now.value ? openState(settings.value, t) : { open: false, time: '' }));
const isOpen = computed(() => state.value.open);
const status = computed(() => (state.value.open ? t('footer.open', { t: state.value.time }) : state.value.time ? t('footer.closed', { t: state.value.time }) : ''));
const pad = (n: number) => String(n).padStart(2, '0');

function go(e: MouseEvent, to: string) {
  e.preventDefault();
  follow(to);
}

// ── "Yuqoriga": progress halqasi, magnit va uchib ketadigan strelka ──
const topBtn = ref<HTMLElement>();
function toTop() {
  const { gsap, lenis, reduced } = useMotion();
  if (!reduced && topBtn.value) {
    const arrow = topBtn.value.querySelector('.ft-arrow');
    gsap.timeline()
      .to(arrow, { yPercent: -160, duration: 0.35, ease: 'power3.in' })
      .set(arrow, { yPercent: 160 })
      .to(arrow, { yPercent: 0, duration: 0.6, ease: 'expo.out' });
  }
  lenis.scrollTo(0, { duration: reduced ? 0 : 2.2 });
}

let ctx: gsap.Context | undefined;
let offScroll: (() => void) | undefined;

onMounted(() => {
  readClock();
  clock = setInterval(readClock, 20_000);
  const { gsap, lenis, reduced } = useMotion();
  const el = root.value!;
  const ring = el.querySelector<SVGCircleElement>('.ft-ring-fill')!;
  const onScroll = () => ring.style.setProperty('stroke-dashoffset', String(1 - (lenis.progress || 0)));
  lenis.on('scroll', onScroll);
  onScroll();
  offScroll = () => lenis.off('scroll', onScroll);

  ctx = gsap.context(() => {
    const chars = gsap.utils.toArray<HTMLElement>('.ft-ch');
    if (reduced) {
      gsap.set(chars, { '--fill': '0%' });
      return;
    }
    gsap.set(chars, { '--fill': '100%' });
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 82%', once: true }, defaults: { ease: 'expo.out' } })
      .fromTo('.ft-rule', { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut', stagger: 0.1 }, 0)
      .fromTo('.ft-status', { scale: 0.85, autoAlpha: 0, filter: 'blur(8px)' }, { scale: 1, autoAlpha: 1, filter: 'blur(0px)', duration: 1, clearProps: 'filter' }, 0.1)
      .fromTo('.ft-lead .line-inner', { yPercent: 110 }, { yPercent: 0, duration: 1.2, stagger: 0.08 }, 0.15)
      .fromTo('.ft-col', { y: 28, autoAlpha: 0, filter: 'blur(8px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1.1, stagger: 0.1, clearProps: 'filter' }, 0.25)
      .fromTo('.ft-link', { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.9, stagger: 0.05 }, 0.4)
      .fromTo('.ft-top', { scale: 0.6, rotate: -90, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 1.2 }, 0.5)
      .fromTo('.ft-bar', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.9 }, 0.9);
    // Brend so'zi: kontur harflar ko'tariladi, so'ng to'lqin bo'lib "to'ladi"
    gsap.timeline({ scrollTrigger: { trigger: '.ft-word', start: 'top 92%', once: true } })
      .fromTo(chars, { yPercent: 105, rotateX: -60 }, { yPercent: 0, rotateX: 0, stagger: 0.045, duration: 1.4, ease: 'expo.out' }, 0)
      .to(chars, { '--fill': '0%', stagger: { each: 0.06, from: 'start' }, duration: 1.3, ease: 'power2.inOut' }, 0.7);
    // Footer kelayotganda ichki qatlam sekinroq yuradi — sahifa footer ustidan "ko'tarilgandek"
    gsap.fromTo('.ft-inner', { yPercent: -12 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom bottom', scrub: true } });

    if (!window.matchMedia('(pointer: fine)').matches) return;
    // Harflar: kursor atrofidagi yorug'lik (har harfga o'z koordinatasi) va 3D ko'tarilish
    const wordEl = el.querySelector<HTMLElement>('.ft-word')!;
    const lifts = chars.map((c) => ({
      y: gsap.quickTo(c, 'yPercent', { duration: 0.7, ease: 'power3.out' }),
      r: gsap.quickTo(c, 'rotateX', { duration: 0.9, ease: 'power3.out' }),
    }));
    wordEl.addEventListener('pointermove', (e) => {
      chars.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--lx', `${e.clientX - r.left}px`);
        c.style.setProperty('--ly', `${e.clientY - r.top}px`);
        const d = Math.abs(e.clientX - (r.left + r.width / 2));
        const k = Math.max(0, 1 - d / 280);
        lifts[i]!.y(-9 * k * k);
        lifts[i]!.r(16 * k * k);
      });
      wordEl.classList.add('is-lit');
    });
    wordEl.addEventListener('pointerleave', () => {
      wordEl.classList.remove('is-lit');
      lifts.forEach((l) => { l.y(0); l.r(0); });
    });

    // Magnit tugma
    const btn = topBtn.value!;
    const mx = gsap.quickTo(btn, 'x', { duration: 0.6, ease: 'power3.out' });
    const my = gsap.quickTo(btn, 'y', { duration: 0.6, ease: 'power3.out' });
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      mx((e.clientX - (r.left + r.width / 2)) * 0.35);
      my((e.clientY - (r.top + r.height / 2)) * 0.35);
    });
    btn.addEventListener('pointerleave', () => {
      gsap.to(btn, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, 0.45)', overwrite: true });
    });
  }, el);
});
onBeforeUnmount(() => {
  clearInterval(clock);
  offScroll?.();
  ctx?.revert();
});
</script>

<template>
  <footer ref="root" data-tone="dark" class="ft relative overflow-hidden bg-cream text-ink">
    <div class="ft-inner px-6 pt-24 pb-8 sm:px-[7vw] md:pt-28">
      <div class="grid gap-14 md:grid-cols-[1.5fr_1fr_1fr_auto] md:gap-10">
        <!-- holat va shior -->
        <div>
          <p class="ft-status glass glass-light inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-[0.72rem] font-semibold tracking-[0.06em]">
            <span class="ft-dot" :class="isOpen ? 'is-open' : 'is-closed'" />
            <ClientOnly><span>{{ status }}</span><template #fallback><span>{{ hoursText }}</span></template></ClientOnly>
          </p>
          <SplitText tag="p" :text="t('home.tagline')" class="ft-lead mt-7 max-w-[24rem] font-serif text-[clamp(1.6rem,2.4vw,2.3rem)] leading-[1.1]" />
        </div>

        <!-- sahifalar -->
        <nav class="ft-col" :aria-label="t('footer.explore')">
          <p class="eyebrow mb-5 opacity-50">{{ t('footer.explore') }}</p>
          <ul class="space-y-1.5">
            <li v-for="(l, i) in links" :key="l.to" class="overflow-hidden">
              <a :href="hrefFor(l.to)" class="ft-link group" data-cursor="link" @click="go($event, l.to)">
                <span class="ft-num tabular-nums">{{ pad(i + 1) }}</span>
                <span class="ft-roll"><span>{{ l.label }}</span><span aria-hidden="true">{{ l.label }}</span></span>
                <UIcon name="i-lucide-arrow-up-right" class="ft-go size-3.5" />
              </a>
            </li>
          </ul>
        </nav>

        <!-- tashrif -->
        <div class="ft-col">
          <p class="eyebrow mb-5 opacity-50">{{ t('footer.visit') }}</p>
          <p class="font-serif text-xl">{{ hoursText }}</p>
          <p class="mt-1 font-serif text-xl">{{ where }}</p>
          <a v-if="settings.contact.phone" :href="telHref(settings.contact.phone)" class="ft-tel mt-1 inline-block font-serif text-xl tabular-nums" data-cursor="link">{{ prettyTel(settings.contact.phone) }}</a>
          <div v-if="settings.contact.instagram || settings.contact.telegram" class="mt-3 flex gap-2">
            <a v-if="settings.contact.instagram" :href="settings.contact.instagram" target="_blank" rel="noopener" class="ft-soc" aria-label="Instagram" data-cursor="link"><UIcon name="i-lucide-instagram" class="size-4" /></a>
            <a v-if="settings.contact.telegram" :href="settings.contact.telegram" target="_blank" rel="noopener" class="ft-soc" aria-label="Telegram" data-cursor="link"><UIcon name="i-lucide-send" class="size-4" /></a>
          </div>
          <p class="mt-6 text-[0.68rem] tracking-[0.16em] uppercase opacity-50">{{ t('footer.local') }}</p>
          <p class="ft-clock mt-1 font-serif text-3xl tabular-nums">
            <ClientOnly><template v-if="now">{{ pad(now.h) }}<span class="ft-colon">:</span>{{ pad(now.m) }}</template><template #fallback>--:--</template></ClientOnly>
          </p>
        </div>

        <!-- yuqoriga -->
        <div class="flex md:justify-end">
          <button ref="topBtn" type="button" class="ft-top" :aria-label="t('footer.top')" data-cursor="link" @click="toTop">
            <svg viewBox="0 0 64 64" class="ft-ring" aria-hidden="true">
              <circle cx="32" cy="32" r="30" class="ft-ring-track" pathLength="1" />
              <circle cx="32" cy="32" r="30" class="ft-ring-fill" pathLength="1" />
            </svg>
            <span class="ft-arrow-mask"><UIcon name="i-lucide-arrow-up" class="ft-arrow size-5" /></span>
          </button>
        </div>
      </div>

      <span class="ft-rule mt-16 block h-px origin-left bg-ink/15" />

      <!-- brend so'zi -->
      <div class="ft-word" aria-hidden="true">
        <span v-for="(c, i) in word" :key="i" class="ft-ch display" :data-c="c">{{ c }}</span>
      </div>

      <div class="ft-bar flex flex-wrap items-center justify-between gap-4 border-t border-ink/15 pt-6 text-xs tracking-wider">
        <span class="opacity-60">© {{ new Date().getFullYear() }} Ratatouille · {{ t('footer.rights') }}</span>
        <span class="font-serif text-base italic opacity-70">{{ t('footer.made') }}</span>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.ft-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #b4462f;
}
.ft-dot.is-open { background: #3f8a52; }
.ft-dot.is-open::after {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1px solid #3f8a52;
  animation: ft-ping 2.4s var(--ease-out-expo) infinite;
}
@keyframes ft-ping {
  from { transform: scale(0.5); opacity: 1; }
  to { transform: scale(2.2); opacity: 0; }
}

/* havola: raqam, ikki qatlamli "aylanadigan" yozuv, strelka sirpanadi */
.ft-link {
  display: flex;
  align-items: baseline;
  gap: 0.9rem;
  padding: 0.2rem 0;
  font-size: 1.05rem;
}
.ft-num {
  font-size: 0.62rem;
  letter-spacing: 0.12em;
  opacity: 0.4;
  transition: opacity 0.5s, color 0.5s;
}
.ft-roll {
  position: relative;
  display: inline-grid;
  overflow: hidden;
  line-height: 1.25;
}
.ft-roll > span {
  grid-area: 1 / 1;
  transition: transform 0.6s var(--ease-out-expo);
}
.ft-roll > span:last-child {
  transform: translateY(105%);
  color: var(--color-wine);
  font-family: var(--font-serif);
  font-style: italic;
}
.ft-go {
  align-self: center;
  opacity: 0;
  transform: translate(-6px, 6px);
  transition: opacity 0.5s, transform 0.6s var(--ease-out-expo);
  color: var(--color-wine);
}
.ft-link:hover .ft-roll > span:first-child,
.ft-link:focus-visible .ft-roll > span:first-child { transform: translateY(-105%); }
.ft-link:hover .ft-roll > span:last-child,
.ft-link:focus-visible .ft-roll > span:last-child { transform: translateY(0); }
.ft-link:hover .ft-go,
.ft-link:focus-visible .ft-go { opacity: 1; transform: translate(0, 0); }
.ft-link:hover .ft-num { opacity: 1; color: var(--color-wine); }

.ft-colon { animation: ft-blink 2s steps(1) infinite; }
@keyframes ft-blink { 50% { opacity: 0.2; } }

/* yuqoriga tugmasi: atrofida scroll progressi */
.ft-top {
  position: relative;
  display: grid;
  place-items: center;
  width: 4.5rem;
  height: 4.5rem;
  border-radius: 50%;
  color: var(--color-ink);
  transition: background-color 0.5s, color 0.5s;
}
.ft-top:hover { background: var(--color-ink); color: var(--color-cream); }
.ft-ring {
  position: absolute;
  inset: 0;
  rotate: -90deg;
}
.ft-ring circle { fill: none; stroke-width: 1; vector-effect: non-scaling-stroke; }
.ft-ring-track { stroke: rgb(42 26 23 / 0.15); }
.ft-ring-fill { stroke: var(--color-wine); stroke-dasharray: 1; stroke-dashoffset: 1; }
.ft-arrow-mask { overflow: hidden; display: grid; }

/* brend so'zi: kontur → to'la; kursor atrofida vino yorug'lik */
.ft-word {
  display: flex;
  justify-content: center;
  margin-top: clamp(2rem, 5vw, 4rem);
  padding-bottom: 0.4rem;
  overflow: hidden;
  perspective: 900px;
  cursor: default;
}
.ft-ch {
  --fill: 0%;
  --lx: -999px;
  --ly: -999px;
  position: relative;
  display: inline-block;
  font-size: clamp(2.6rem, 12.2vw, 14rem);
  line-height: 0.85;
  color: transparent;
  -webkit-text-stroke: 1px rgb(42 26 23 / 0.35);
  transform-origin: 50% 100%;
  transform-style: preserve-3d;
}
.ft-ch::before,
.ft-ch::after {
  content: attr(data-c);
  position: absolute;
  inset: 0;
  -webkit-text-stroke: 0;
  pointer-events: none;
}
.ft-ch::before {
  color: var(--color-ink);
  clip-path: inset(var(--fill) 0 0 0);
}
.ft-ch::after {
  color: var(--color-wine);
  opacity: 0;
  -webkit-mask-image: radial-gradient(circle 190px at var(--lx) var(--ly), #000 0%, rgb(0 0 0 / 0.65) 45%, transparent 75%);
  mask-image: radial-gradient(circle 190px at var(--lx) var(--ly), #000 0%, rgb(0 0 0 / 0.65) 45%, transparent 75%);
  transition: opacity 0.6s var(--ease-out-expo);
}
.ft-word.is-lit .ft-ch::after { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .ft-dot.is-open::after,
  .ft-colon { animation: none; }
}
.ft-tel { transition: opacity 0.3s; }
.ft-tel:hover { opacity: 0.7; }
.ft-soc { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 9999px; border: 1px solid currentColor; opacity: 0.6; transition: opacity 0.3s, transform 0.5s var(--ease-out-expo); }
.ft-soc:hover { opacity: 1; transform: translateY(-3px) rotate(-8deg); }
</style>
