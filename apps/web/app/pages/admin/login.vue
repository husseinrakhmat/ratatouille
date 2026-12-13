<script setup lang="ts">
/**
 * Admin kirish sahifasi. Chapda tun bo'yi aylanib turgan osh likopchasi va oltin halqalar,
 * o'ngda shisha karta. Xato bo'lsa karta "bosh chayqaydi"; muvaffaqiyatda karta erib,
 * likopcha kattalashadi va panelga o'tiladi.
 */
useSeoMeta({ title: 'Kirish — Ratatouille admin', robots: 'noindex' });
const { me, loadMe, signIn } = useAdmin();
const localePath = useLocalePath();

const email = ref('');
const password = ref('');
const reveal = ref(false);
const busy = ref(false);
const error = ref('');

const MSG = {
  invalid: "Email yoki parol noto'g'ri.",
  forbidden: "Bu akkauntga panelga kirish ruxsati berilmagan. Restoran egasiga murojaat qiling.",
  network: "Server bilan bog'lanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.",
};

const root = ref<HTMLElement>();
let motion: ReturnType<typeof useMotion> | undefined;
const q = (s: string) => (root.value ? [...root.value.querySelectorAll<HTMLElement>(s)] : []);

async function submit() {
  if (busy.value) return;
  error.value = '';
  if (!email.value.includes('@') || !password.value) {
    error.value = MSG.invalid;
    return shake();
  }
  busy.value = true;
  const res = await signIn(email.value.trim(), password.value);
  busy.value = false;
  if (res !== 'ok') {
    error.value = MSG[res];
    return shake();
  }
  await outro();
  await navigateTo(localePath('/admin'), { replace: true });
}

function shake() {
  if (!motion || motion.reduced) return;
  motion.gsap.fromTo(q('.card'), { x: 0 }, { keyframes: { x: [0, -12, 10, -7, 5, -2, 0] }, duration: 0.6, ease: 'none' });
}

async function outro() {
  if (!motion || motion.reduced) return;
  const { gsap } = motion;
  await gsap
    .timeline({ defaults: { ease: 'expo.inOut' } })
    .to(q('.card'), { y: -20, opacity: 0, filter: 'blur(10px)', scale: 0.97, duration: 0.7 }, 0)
    .to(q('.ring'), { scale: 1.5, opacity: 0, stagger: 0.06, duration: 1.1 }, 0.1)
    .to(q('.plate'), { scale: 1.25, rotation: '+=40', duration: 1.1 }, 0.1)
    .to(q('.stage'), { opacity: 0, duration: 0.5, ease: 'power2.in' }, 0.8);
}

onMounted(async () => {
  motion = useMotion();
  // Allaqachon kirgan bo'lsa — to'g'ri panelga
  try {
    if (me.value || (await loadMe())) return navigateTo(localePath('/admin'), { replace: true });
  } catch {
    /* sessiya yo'q — forma ko'rsatiladi */
  }
  const { gsap, reduced } = motion;
  const d = reduced ? 0.01 : 1;
  gsap.set(q('.stage'), { opacity: 1 });
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo(q('.ring'), { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, stagger: 0.1, duration: 1.8 * d }, 0)
    .fromTo(q('.ring circle'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, stagger: 0.1, duration: 2.2 * d, ease: 'power2.inOut' }, 0)
    .fromTo(q('.plate'), { scale: 0.7, rotation: -90, opacity: 0, filter: 'blur(12px)' }, { scale: 1, rotation: 0, opacity: 1, filter: 'blur(0px)', duration: 2 * d, clearProps: 'filter' }, 0.15)
    .fromTo(q('.quote > *'), { y: 18, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.1, duration: 1.2 * d }, 0.7)
    .fromTo(q('.card'), { x: 60, opacity: 0, rotationY: -12, transformPerspective: 1200 }, { x: 0, opacity: 1, rotationY: 0, duration: 1.4 * d, clearProps: 'transform' }, 0.35)
    .fromTo(q('.card [data-c]'), { y: 14, opacity: 0, filter: 'blur(5px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', stagger: 0.06, duration: 0.9 * d, clearProps: 'filter' }, 0.6);
  if (!reduced) gsap.to(q('.plate'), { rotation: '+=360', duration: 160, ease: 'none', repeat: -1 });
  q('input')[0]?.focus({ preventScroll: true });
});
</script>

<template>
  <div ref="root" class="login">
    <div class="stage">
      <div class="art" aria-hidden="true">
        <svg v-for="(r, i) in [46, 40, 33]" :key="r" class="ring" viewBox="0 0 100 100" :style="{ '--i': i }">
          <circle cx="50" cy="50" :r="r" pathLength="1" />
        </svg>
        <img class="plate" src="/images/dishes/osh.webp" alt="" draggable="false" />
      </div>
      <div class="quote">
        <p class="font-serif text-[2.1rem] leading-tight text-cream italic">"Qozon qaynasa — uy to'kin."</p>
        <p class="mt-3 text-[0.66rem] font-semibold tracking-[0.3em] text-gold/80 uppercase">Ratatouille · Boshqaruv</p>
      </div>

      <form class="card" novalidate @submit.prevent="submit">
        <p class="text-[0.66rem] font-semibold tracking-[0.3em] text-gold uppercase" data-c>Boshqaruv paneli</p>
        <h1 class="mt-3 font-serif text-[2.8rem] leading-none text-cream" data-c>Xush kelibsiz</h1>
        <p class="mt-3 text-sm leading-relaxed text-cream/55" data-c>Restoran xodimlari uchun. Akkauntni restoran egasi beradi.</p>

        <label class="field mt-8" data-c>
          <span>Email</span>
          <input v-model="email" type="email" autocomplete="username" required />
        </label>
        <label class="field mt-3" data-c>
          <span>Parol</span>
          <input v-model="password" :type="reveal ? 'text' : 'password'" autocomplete="current-password" required />
          <button type="button" class="eye" :aria-label="reveal ? 'Parolni yashirish' : 'Parolni ko\'rsatish'" @click="reveal = !reveal">
            <Transition name="swap" mode="out-in"><UIcon :key="String(reveal)" :name="reveal ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-4" /></Transition>
          </button>
        </label>

        <Transition name="err"><p v-if="error" class="mt-4 flex items-start gap-2 text-sm text-[#f0a48f]" role="alert"><UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />{{ error }}</p></Transition>

        <button type="submit" class="go" :class="{ 'is-busy': busy }" :disabled="busy" data-c>
          <span class="go-sheen" aria-hidden="true" />
          <Transition name="swap" mode="out-in">
            <span v-if="!busy" key="a" class="relative flex items-center justify-center gap-2">Kirish<UIcon name="i-lucide-arrow-right" class="size-4" /></span>
            <span v-else key="b" class="relative flex items-center justify-center gap-2">Tekshirilmoqda<span class="dots"><i /><i /><i /></span></span>
          </Transition>
        </button>
        <a href="/" class="mx-auto mt-5 block w-fit text-xs tracking-[0.14em] text-cream/40 uppercase underline-offset-4 hover:text-cream hover:underline" data-c>← Saytga qaytish</a>
      </form>
    </div>
  </div>
</template>

<style scoped>
.login {
  min-height: 100svh;
  background:
    radial-gradient(50rem 40rem at 25% 50%, rgb(106 26 28 / 0.55), transparent 65%),
    radial-gradient(30rem 30rem at 90% 10%, rgb(200 155 90 / 0.1), transparent 60%),
    #120a09;
  overflow: hidden;
}
.stage { position: relative; display: grid; grid-template-columns: 1.15fr 0.85fr; align-items: center; min-height: 100svh; padding: 3rem 6vw; opacity: 0; }
.art { position: relative; width: min(38rem, 44vw); aspect-ratio: 1; justify-self: center; }
.ring { position: absolute; inset: 0; width: 100%; height: 100%; }
.ring circle { fill: none; stroke: rgb(200 155 90 / calc(0.45 - var(--i) * 0.1)); stroke-width: 0.18; stroke-dasharray: 1; }
.plate { position: absolute; inset: 17%; width: 66%; height: 66%; object-fit: contain; filter: drop-shadow(0 40px 60px rgb(0 0 0 / 0.65)); }
.quote { position: absolute; left: 6vw; bottom: 3.5rem; }
.card {
  width: min(27rem, 100%);
  justify-self: center;
  padding: 2.6rem 2.4rem 2.2rem;
  border-radius: 2rem;
  background: linear-gradient(160deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.03));
  -webkit-backdrop-filter: blur(28px) saturate(150%);
  backdrop-filter: blur(28px) saturate(150%);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.16), inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 50px 120px -40px rgb(0 0 0 / 0.9);
}
.field { position: relative; display: block; padding: 0.8rem 1.1rem; border-radius: 1.1rem; background: rgb(0 0 0 / 0.22); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08); transition: box-shadow 0.4s; }
.field:focus-within { box-shadow: inset 0 0 0 1px rgb(200 155 90 / 0.7), 0 0 0 4px rgb(200 155 90 / 0.12); }
.field span { display: block; font-size: 0.62rem; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; color: rgb(239 231 217 / 0.45); }
.field input { width: 100%; margin-top: 0.25rem; background: transparent; font-size: 1rem; color: var(--color-cream); outline: none; }
.eye { position: absolute; right: 0.8rem; top: 50%; translate: 0 -50%; display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 9999px; color: rgb(239 231 217 / 0.5); transition: color 0.3s, background-color 0.3s; }
.eye:hover { color: var(--color-cream); background: rgb(255 255 255 / 0.06); }
.go {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 3.6rem;
  margin-top: 1.6rem;
  border-radius: 9999px;
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-ink);
  background: linear-gradient(180deg, #e7c690, var(--color-gold));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.5), 0 20px 40px -20px rgb(200 155 90 / 0.8);
  transition: scale 0.5s var(--ease-out-expo), filter 0.4s;
}
.go:hover { filter: brightness(1.06); }
.go:active { scale: 0.97; }
.go-sheen { position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / 0.4) 50%, transparent 65%); translate: -120% 0; }
.go:hover .go-sheen { translate: 120% 0; transition: translate 1.1s var(--ease-out-expo); }
.go.is-busy .go-sheen { animation: sheen 1.2s linear infinite; }
@keyframes sheen { to { translate: 120% 0; } }
.dots { display: inline-flex; gap: 3px; }
.dots i { width: 4px; height: 4px; border-radius: 9999px; background: currentColor; animation: dot 1s ease-in-out infinite; }
.dots i:nth-child(2) { animation-delay: 0.15s; }
.dots i:nth-child(3) { animation-delay: 0.3s; }
@keyframes dot { 50% { translate: 0 -4px; opacity: 0.4; } }
.swap-enter-active, .swap-leave-active { transition: opacity 0.25s, translate 0.35s var(--ease-out-expo); }
.swap-enter-from { opacity: 0; translate: 0 6px; }
.swap-leave-to { opacity: 0; translate: 0 -6px; }
.err-enter-active, .err-leave-active { transition: opacity 0.35s, translate 0.45s var(--ease-out-expo); }
.err-enter-from, .err-leave-to { opacity: 0; translate: 0 -6px; }
</style>
