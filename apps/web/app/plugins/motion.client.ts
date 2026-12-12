import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';

/**
 * Harakat tizimi: GSAP + ScrollTrigger va Lenis silliq scroll'i bitta soatda ishlaydi.
 * Lenis scroll'ni "inertsiya" bilan yumshatadi, ScrollTrigger uning har bir qadamini o'qiydi.
 */
export default defineNuxtPlugin((nuxtApp) => {
  gsap.registerPlugin(ScrollTrigger, Flip);
  gsap.defaults({ ease: 'expo.out', duration: 1.1 });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lenis = new Lenis({
    duration: reduced ? 0 : 1.15,
    easing: (t) => 1 - Math.pow(1 - t, 4),
    smoothWheel: !reduced,
    anchors: { offset: -24 },
  });

  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  nuxtApp.hook('app:mounted', () => document.documentElement.classList.add('motion-ready'));
  // Shriftlar kech yuklansa matn balandligi o'zgaradi — scroll nuqtalarini qayta o'lchaymiz
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  // Sahifa almashganda yuqoridan boshlaymiz va ScrollTrigger o'lchamlarini yangilaymiz
  nuxtApp.hook('page:finish', () => {
    lenis.scrollTo(0, { immediate: true, force: true });
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      const hash = window.location.hash;
      if (hash && document.querySelector(hash)) setTimeout(() => lenis.scrollTo(hash, { duration: 1.4 }), 250);
    });
  });
  return { provide: { lenis, gsap, ScrollTrigger, Flip, reducedMotion: reduced } };
});
