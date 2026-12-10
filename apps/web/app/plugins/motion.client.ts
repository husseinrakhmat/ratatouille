import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

/**
 * Harakat tizimi: GSAP + ScrollTrigger va Lenis silliq scroll'i bitta soatda ishlaydi.
 * Lenis scroll'ni "inertsiya" bilan yumshatadi, ScrollTrigger uning har bir qadamini o'qiydi.
 */
export default defineNuxtPlugin((nuxtApp) => {
  gsap.registerPlugin(ScrollTrigger);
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
  return { provide: { lenis, gsap, ScrollTrigger, reducedMotion: reduced } };
});
