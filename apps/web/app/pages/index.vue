<script setup lang="ts">
import { formatPrice, pickText, type Locale } from '@ratatouille/shared/i18n';

const { t, locale } = useI18n();
const { data: menu, error } = await useMenu();
const lang = computed(() => locale.value as Locale);

useSeoMeta({ title: () => `Ratatouille — ${t('home.tagline')}` });
</script>

<template>
  <main>
    <section class="bg-elevated">
      <UContainer class="flex flex-col items-center gap-6 py-24 text-center">
        <h1 class="font-serif text-5xl font-bold sm:text-6xl">{{ t('home.title') }}</h1>
        <p class="max-w-xl text-lg text-muted">{{ t('home.tagline') }}</p>
        <div class="flex gap-3">
          <UButton size="lg" icon="i-lucide-calendar-check" :label="t('home.reserveCta')" disabled />
          <UButton size="lg" color="neutral" variant="outline" to="#menu" :label="t('home.menuCta')" />
        </div>
      </UContainer>
    </section>

    <UContainer id="menu" class="py-16">
      <h2 class="mb-8 font-serif text-3xl font-semibold">{{ t('nav.menu') }}</h2>
      <p v-if="error || !menu?.length" class="text-muted">{{ t('menu.empty') }}</p>
      <section v-for="category in menu" :key="category.id" class="mb-12">
        <h3 class="mb-4 text-xl font-semibold">{{ pickText(category.name, lang) }}</h3>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <UCard v-for="item in category.items" :key="item.id" :class="{ 'opacity-50': !item.isAvailable }">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-medium">{{ pickText(item.name, lang) }}</p>
                <p v-if="item.description" class="mt-1 text-sm text-muted">{{ pickText(item.description, lang) }}</p>
              </div>
              <span class="whitespace-nowrap font-semibold text-primary">{{ formatPrice(item.price, lang) }}</span>
            </div>
            <UBadge v-if="!item.isAvailable" class="mt-3" color="neutral" variant="soft" :label="t('menu.unavailable')" />
          </UCard>
        </div>
      </section>
    </UContainer>
  </main>
</template>
