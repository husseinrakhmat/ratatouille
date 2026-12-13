/** Admin sahifalari: sessiya va xodim roli bo'lmasa — kirish sahifasiga. */
export default defineNuxtRouteMiddleware(async () => {
  if (import.meta.server) return;
  const { me, loadMe } = useAdmin();
  if (me.value) return;
  try {
    await loadMe();
  } catch {
    return navigateTo(useLocalePath()('/admin/login'), { replace: true });
  }
});
