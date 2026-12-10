/**
 * Navigatsiya: "#bo'lim" havolalari bosh sahifada silliq scroll qiladi,
 * boshqa sahifada esa avval bosh sahifaga o'tadi; "/yo'l" havolalari sahifa ochadi.
 */
export function useNav() {
  const localePath = useLocalePath();
  const route = useRoute();
  const isHome = computed(() => route.path === localePath('/'));

  const hrefFor = (to: string) => (to.startsWith('#') ? (isHome.value ? to : `${localePath('/')}${to === '#top' ? '' : to}`) : localePath(to));

  function follow(to: string) {
    if (to.startsWith('#') && isHome.value) {
      useMotion().lenis.scrollTo(to === '#top' ? 0 : to, { duration: 1.6 });
      return;
    }
    navigateTo(hrefFor(to));
  }

  return { isHome, hrefFor, follow };
}
