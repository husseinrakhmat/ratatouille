<script setup lang="ts">
/**
 * Obuna bo'limi (video 4, oxirgi kadr): markazda sarlavha, ostida shisha "tabletka" input,
 * atrofida ingredientlar. Holatlar harakat bilan almashadi:
 *  - noto'g'ri email: tabletka chayqaladi, xabar pastdan chiqadi;
 *  - yuborish: tugma doiraga aylanib aylanadi, keyin belgi (✓) chiziladi va tabletka yopiladi;
 *  - tayyor: minnatdorchilik matni so'zma-so'z chiqadi.
 * Hozircha manzil hech qayerga saqlanmaydi — matnda ham shuni halol aytamiz.
 */
const { t } = useI18n();
const root = ref<HTMLElement>();
const form = ref<HTMLElement>();
const btn = ref<HTMLElement>();
useFloaters(root);

const email = ref('');
const state = ref<'idle' | 'invalid' | 'sending' | 'done'>('idle');
const valid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
let motion: ReturnType<typeof useMotion> | undefined;
let ctx: gsap.Context | undefined;

watch(email, () => {
  if (state.value === 'invalid') state.value = 'idle';
});

async function submit() {
  if (!motion || state.value === 'sending' || state.value === 'done') return;
  const { gsap } = motion;
  if (!valid(email.value)) {
    state.value = 'invalid';
    gsap.fromTo(form.value!, { x: 0 }, { keyframes: { x: [0, -12, 10, -7, 4, 0] }, duration: 0.55, ease: 'power2.out' });
    await nextTick();
    gsap.fromTo('.bn-msg', { y: -8, autoAlpha: 0, filter: 'blur(4px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' });
    return;
  }
  state.value = 'sending';
  await nextTick();
  const b = btn.value!;
  const w = b.offsetWidth;
  await gsap.timeline()
    .to(b.querySelector('.bn-label'), { autoAlpha: 0, y: -8, duration: 0.2 })
    .fromTo(b, { width: w }, { width: b.offsetHeight, duration: 0.5, ease: 'expo.inOut' }, 0.1)
    .to(b.querySelector('.bn-spin'), { autoAlpha: 1, duration: 0.2 }, 0.45)
    .to({}, { duration: 0.8 });
  state.value = 'done';
  await nextTick();
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    .fromTo('.bn-check path', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' })
    .fromTo('.bn-thanks-w', { y: 14, autoAlpha: 0, filter: 'blur(6px)' }, { y: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 0.8, stagger: 0.04 }, 0.35);
}

// bosilganda siqiladi, qo'yib yuborilganda prujinadek qaytadi
function press(down: boolean) {
  if (!motion || !btn.value) return;
  motion.gsap.to(btn.value, down ? { scale: 0.94, duration: 0.15, ease: 'power2.out' } : { scale: 1, duration: 0.8, ease: 'elastic.out(1.1, 0.45)' });
}

onMounted(() => {
  motion = useMotion();
  const { gsap } = motion;
  requestAnimationFrame(() => {
    ctx = gsap.context(() => {
      gsap.timeline({ scrollTrigger: { trigger: root.value, start: 'top 70%', once: true }, defaults: { ease: 'expo.out' } })
        .from('.bn-head .line-inner', { yPercent: 115, duration: 1.2, stagger: 0.1 })
        .from('.bn-sub', { y: 14, autoAlpha: 0, filter: 'blur(6px)', duration: 0.9, clearProps: 'filter' }, 0.2)
        .from(form.value!, { scaleX: 0.12, autoAlpha: 0, duration: 1.2, transformOrigin: 'right center' }, 0.35)
        .from('.bn-input', { autoAlpha: 0, x: 20, duration: 0.8 }, 0.8)
        .fromTo(btn.value!, { scale: 0.5, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.9 }, 0.55);
    }, root.value);
  });
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
  <section ref="root" class="relative overflow-hidden px-6 py-32 text-center sm:py-44">
    <BlogFloat src="/images/blog/garlic.webp" :depth="0.8" size="clamp(3rem,4.5vw,4.5rem)" class="top-[12%] left-[16%]" />
    <BlogFloat src="/images/blog/chili.webp" :depth="1.2" size="clamp(4rem,6vw,6rem)" class="top-[46%] left-[3%] max-md:top-[78%]" />
    <BlogFloat src="/images/blog/tomato.webp" :depth="1" size="clamp(3.5rem,5vw,5rem)" class="top-[22%] right-[18%] max-md:hidden" />
    <BlogFloat src="/images/blog/fork.webp" :depth="1.5" size="clamp(6rem,11vw,11rem)" class="top-[34%] right-[-2%] max-md:hidden" />
    <BlogFloat src="/images/blog/beef.webp" :depth="0.7" size="clamp(3rem,4vw,4rem)" class="bottom-[10%] left-[40%]" />

    <div class="relative z-[1] mx-auto max-w-[40rem]">
      <SplitText :text="t('blog.newsTitle')" tag="h2" class="bn-head font-serif text-[clamp(2.2rem,4vw,3.8rem)] leading-[1.02] font-semibold text-ink" />
      <p class="bn-sub mx-auto mt-5 max-w-[26rem] text-sm leading-relaxed text-ink/60">{{ t('blog.newsSub') }}</p>

      <form ref="form" class="bn-form glass-light" novalidate @submit.prevent="submit">
        <label for="bn-email" class="sr-only">{{ t('blog.email') }}</label>
        <input
          v-if="state !== 'done'"
          id="bn-email"
          v-model="email"
          type="email"
          autocomplete="email"
          inputmode="email"
          :placeholder="t('blog.email')"
          class="bn-input"
          :aria-invalid="state === 'invalid'"
          aria-describedby="bn-msg"
        />
        <p v-else class="bn-thanks" role="status">
          <span v-for="(w, i) in t('blog.thanks').split(' ')" :key="i" class="bn-thanks-w">{{ w }}</span>
        </p>
        <button ref="btn" type="submit" class="bn-btn" :class="`is-${state}`" data-cursor="link" :aria-label="t('blog.subscribe')" @pointerdown="press(true)" @pointerup="press(false)" @pointerleave="press(false)">
          <span class="bn-label">{{ t('blog.subscribe') }}</span>
          <span v-if="state === 'sending'" class="bn-spin" />
          <svg v-if="state === 'done'" viewBox="0 0 24 24" class="bn-check" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
        </button>
      </form>
      <p id="bn-msg" class="bn-msg" :class="{ 'is-on': state === 'invalid' }" aria-live="polite">{{ state === 'invalid' ? t('blog.invalid') : '' }}</p>
    </div>
  </section>
</template>

<style scoped>
.bn-form {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 2.6rem auto 0;
  width: min(34rem, 100%);
  height: 4rem;
  padding: 0.4rem 0.4rem 0.4rem 1.6rem;
  border-radius: 999px;
  --glass-bg: rgb(255 255 255 / 0.72);
  box-shadow: 0 20px 50px -20px rgb(60 35 25 / 0.28);
  transition: box-shadow 0.6s var(--ease-out-expo);
}
.bn-form:focus-within {
  box-shadow: 0 0 0 3px rgb(106 26 28 / 0.16), 0 26px 60px -20px rgb(60 35 25 / 0.35);
}
.bn-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  outline: none;
  font-size: 0.95rem;
  color: var(--color-ink);
}
.bn-input::placeholder {
  color: rgb(42 26 23 / 0.4);
}
.bn-thanks {
  flex: 1;
  text-align: left;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  font-style: italic;
  color: var(--color-ink);
}
@media (max-width: 639px) {
  .bn-thanks {
    font-size: 0.95rem;
    line-height: 1.25;
  }
}
.bn-thanks-w {
  display: inline-block;
  margin-right: 0.26em;
}
.bn-btn {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  height: 100%;
  padding: 0 1.6rem;
  border-radius: 999px;
  background: var(--color-wine);
  color: var(--color-cream);
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  overflow: hidden;
  transition: background 0.4s;
}
.bn-btn:hover {
  background: var(--color-wine-soft);
}
.bn-btn.is-sending,
.bn-btn.is-done {
  padding: 0;
}
.bn-btn.is-done {
  width: 3.2rem;
  background: #2f6b3a;
}
.bn-btn.is-done .bn-label {
  visibility: hidden;
}
.bn-spin {
  position: absolute;
  inset: 30%;
  border-radius: 50%;
  border: 2px solid rgb(239 231 217 / 0.3);
  border-top-color: var(--color-cream);
  opacity: 0;
  animation: bn-rot 0.8s linear infinite;
}
@keyframes bn-rot {
  to { transform: rotate(360deg); }
}
.bn-check {
  position: absolute;
  inset: 28%;
  fill: none;
  stroke: var(--color-cream);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
}
.bn-msg {
  min-height: 1.5rem;
  margin-top: 0.9rem;
  font-size: 0.8rem;
  color: var(--color-wine);
  visibility: hidden;
}
.bn-msg.is-on {
  visibility: visible;
}
</style>
