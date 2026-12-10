import type { Ref } from 'vue';

/**
 * Bo'lim ichidagi barcha <BlogFloat> ingredientlarini jonlantiradi:
 *  1) bo'lim ko'ringanda chetdan aylanib, xiralikdan tiniqlashib "uchib keladi";
 *  2) scroll paytida chuqurligiga qarab turli tezlikda ko'tariladi (parallaks);
 *  3) sichqonchaga qarab ozgina siljiydi — sahna "3D" chuqurlikka ega bo'ladi;
 *  4) doim juda sekin nafas olgandek suzadi (hech qachon butunlay qotmaydi).
 */
export function useFloaters(root: Ref<HTMLElement | undefined>, opts: { immediate?: boolean } = {}) {
  let ctx: gsap.Context | undefined;
  let onPointer: ((e: PointerEvent) => void) | undefined;

  function setup() {
    const el = root.value;
    if (!el) return;
    const { gsap, reduced } = useMotion();
    const items = [...el.querySelectorAll<HTMLElement>('[data-float]')];
    const movers: { x: (v: number) => void; y: (v: number) => void; d: number }[] = [];

    ctx = gsap.context(() => {
      const w = el.clientWidth;
      items.forEach((it, i) => {
        const d = Number(it.dataset.depth || 1);
        const side = it.offsetLeft + it.offsetWidth / 2 < w / 2 ? -1 : 1;
        const spin = i % 2 ? 1 : -1;
        const scroller = it.querySelector<HTMLElement>('.fl-scroll')!;
        const mouse = it.querySelector<HTMLElement>('.fl-mouse')!;
        const img = it.querySelector<HTMLElement>('.fl-img')!;

        gsap.fromTo(
          it,
          { autoAlpha: 0, x: side * (60 + 50 * d), y: 40, rotate: spin * 70, scale: 0.55, filter: 'blur(14px)' },
          {
            autoAlpha: 1, x: 0, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)',
            duration: reduced ? 0.3 : 1.6, ease: 'expo.out', delay: 0.15 + i * 0.07,
            scrollTrigger: opts.immediate ? undefined : { trigger: el, start: 'top 78%', once: true },
            clearProps: 'filter',
          },
        );
        if (reduced) return;

        gsap.to(scroller, {
          yPercent: -55 * d,
          rotate: spin * 28 * d,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
        });
        gsap.to(img, {
          y: 6 + 5 * d,
          rotate: spin * (3 + d * 2),
          duration: 2.6 + (i % 3) * 0.7,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
          delay: i * 0.3,
        });
        movers.push({
          x: gsap.quickTo(mouse, 'x', { duration: 1.4, ease: 'expo.out' }),
          y: gsap.quickTo(mouse, 'y', { duration: 1.4, ease: 'expo.out' }),
          d,
        });
      });
    }, el);

    if (!reduced && matchMedia('(pointer: fine)').matches) {
      onPointer = (e) => {
        const nx = e.clientX / innerWidth - 0.5;
        const ny = e.clientY / innerHeight - 0.5;
        for (const m of movers) {
          m.x(-nx * 34 * m.d);
          m.y(-ny * 24 * m.d);
        }
      };
      window.addEventListener('pointermove', onPointer, { passive: true });
    }
  }

  onMounted(() => (opts.immediate ? onIntroDone(setup) : requestAnimationFrame(setup)));
  onBeforeUnmount(() => {
    ctx?.revert();
    if (onPointer) window.removeEventListener('pointermove', onPointer);
  });
}
