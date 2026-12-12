import { dishImage } from '~/data/showcase';

/**
 * Taom rasmi savat belgisiga yoy bo'ylab "uchib" boradi, yetib borganda belgi tebranadi.
 * Harakatni kamaytirish yoqilgan bo'lsa — faqat tebranish.
 */
export function useFlyToCart() {
  const pulse = useCartPulse();

  return function fly(from: Element | null | undefined, slug: string, delay = 0, src?: string | null): Promise<void> {
    const { gsap, reduced } = useMotion();
    const target = document.querySelector<HTMLElement>('[data-cart-target]');
    if (reduced || !from || !target) {
      pulse.value++;
      return Promise.resolve();
    }
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const size = 72;
    const img = document.createElement('img');
    img.src = src === undefined ? dishImage(slug, true) : (src ?? '/images/home/plate.webp');
    img.alt = '';
    Object.assign(img.style, {
      position: 'fixed',
      zIndex: '95',
      width: `${size}px`,
      height: `${size}px`,
      left: `${a.left + a.width / 2 - size / 2}px`,
      top: `${a.top + a.height / 2 - size / 2}px`,
      pointerEvents: 'none',
      filter: 'drop-shadow(0 10px 14px rgb(30 15 10 / .35))',
    });
    document.body.appendChild(img);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    return new Promise((done) => {
      gsap.timeline({ delay, onComplete: () => { img.remove(); pulse.value++; done(); } })
        .fromTo(img, { scale: Math.min(3, a.width / size), opacity: 0 }, { scale: 1.3, opacity: 1, duration: 0.3, ease: 'power2.out' })
        .to(img, { x: dx, duration: 0.9, ease: 'power1.inOut' }, 0.25)
        .to(img, { y: dy, duration: 0.9, ease: 'back.in(1.3)' }, 0.25)
        .to(img, { scale: 0.25, rotate: 300, duration: 0.9, ease: 'power2.in' }, 0.25);
    });
  };
}
