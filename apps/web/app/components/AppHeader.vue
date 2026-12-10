<script setup lang="ts">
import { localeNames, type Locale } from '@ratatouille/shared/i18n';

const { t, locale, locales, setLocale } = useI18n();
const localePath = useLocalePath();

const languageItems = computed(() =>
  locales.value.map((l) => ({ label: localeNames[l.code as Locale], onSelect: () => setLocale(l.code) })),
);
</script>

<template>
  <header class="sticky top-0 z-10 border-b border-default bg-default/80 backdrop-blur">
    <UContainer class="flex h-16 items-center justify-between gap-4">
      <NuxtLink :to="localePath('/')" class="font-serif text-xl font-semibold">Ratatouille</NuxtLink>
      <nav class="hidden gap-6 text-sm sm:flex">
        <NuxtLink :to="localePath('/#menu')">{{ t('nav.menu') }}</NuxtLink>
        <span class="text-muted">{{ t('nav.reserve') }}</span>
      </nav>
      <UDropdownMenu :items="languageItems">
        <UButton color="neutral" variant="ghost" icon="i-lucide-languages" :label="localeNames[locale as Locale]" />
      </UDropdownMenu>
    </UContainer>
  </header>
</template>
