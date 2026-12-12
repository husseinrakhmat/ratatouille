/** Sahifalar o'rtasida bo'lishiladigan harakat holati. */
export const useIntroDone = () => useState('intro-done', () => false);

/** 0: lag'mon (vino fon), 1: ingredientlar, 2: durdona, 3: hikoyadan keyingi bo'limlar. */
export const useStoryChapter = () => useState('story-chapter', () => 0);

/** Header ohangi: vino fonda "light" (krem matn), krem fonda "dark". */
export const useHeaderTone = () => useState<'light' | 'dark'>('header-tone', () => 'light');

/** Header o'rtasidagi bob nomi (bo'sh bo'lsa navigatsiya ko'rsatiladi). */
export const useHeaderTitle = () => useState('header-title', () => '');

export const useMenuOpen = () => useState('menu-open', () => false);

/** Nuxt plugin'idagi GSAP/Lenis; faqat brauzerda (onMounted ichida) chaqiring. */
export function useMotion() {
  const { $gsap, $ScrollTrigger, $Flip, $lenis, $reducedMotion } = useNuxtApp();
  return {
    gsap: $gsap as typeof import('gsap').gsap,
    ScrollTrigger: $ScrollTrigger as typeof import('gsap/ScrollTrigger').ScrollTrigger,
    Flip: $Flip as typeof import('gsap/Flip').Flip,
    lenis: $lenis as import('lenis').default,
    reduced: $reducedMotion as boolean,
  };
}

/** Kirish pardasi (IntroLoader) tugagach ishga tushadi; allaqachon tugagan bo'lsa — darhol. */
export function onIntroDone(cb: () => void) {
  const done = useIntroDone();
  if (done.value) return void requestAnimationFrame(cb);
  const stop = watch(done, (v) => {
    if (!v) return;
    stop();
    requestAnimationFrame(cb);
  });
}
