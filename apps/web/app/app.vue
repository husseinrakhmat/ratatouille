<script setup lang="ts">
// Admin panelda sayt "libosi" (kirish pardasi, kursor, header, footer, savat) ko'rsatilmaydi
const route = useRoute();
const isAdmin = computed(() => /(^|\/)admin(\/|$)/.test(route.path));
</script>

<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <template v-if="!isAdmin">
      <SiteIntroLoader />
      <SiteCursor />
      <SiteHeader />
    </template>
    <NuxtPage />
    <template v-if="!isAdmin">
      <SiteFooter />
      <SiteCart />
    </template>
  </UApp>
</template>
