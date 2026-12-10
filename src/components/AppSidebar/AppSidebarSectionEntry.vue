<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { AppIcon } from '@icij/murmur'
import IPhPlus from '~icons/ph/plus'

import AppBadge from '@/components/AppBadge/AppBadge'

import { preload as vPreload } from '@/directives/preload'

const props = defineProps({
  compact: {
    type: Boolean
  },
  active: {
    type: Boolean
  },
  title: {
    type: String
  },
  to: {
    type: Object
  },
  actionTo: {
    type: Object
  },
  actionIcon: {
    type: [String, Object, Array],
    default: () => IPhPlus
  },
  actionTitle: {
    type: String
  },
  icon: {
    type: [String, Object, Array]
  },
  exactMatch: {
    type: Boolean
  },
  badge: {
    type: String
  }
})

const classList = computed(() => {
  return {
    'app-sidebar-section-entry--compact': props.compact,
    'app-sidebar-section-entry--active': props.active,
    'app-sidebar-section-entry--exact-match': props.exactMatch
  }
})

const router = useRouter()

</script>

<template>
  <div
    class="app-sidebar-section-entry d-flex align-entrys-center flex-truncate"
    :class="classList"
  >
    <router-link
      v-preload="{ to, router }"
      :to="to"
      class="app-sidebar-section-entry__link text-truncate d-flex flex-grow-1"
    >
      <app-icon
        class="app-sidebar-section-entry__link__icon me-2"
        size="1.25em"
        :name="icon"
      />
      <slot>{{ title }}</slot>
      <app-badge
        v-if="badge"
        :label="badge"
        class="ms-2"
      />
    </router-link>
    <router-link
      v-if="actionTo"
      v-preload="{ to: actionTo, router }"
      v-b-tooltip.body.right
      :to="actionTo"
      class="app-sidebar-section-entry__action ms-2 d-flex"
      :title="actionTitle"
    >
      <app-icon
        class="app-sidebar-section-entry__action__icon"
        size="1.25em"
        :name="actionIcon"
      />
      <span class="visually-hidden">{{ actionTitle }}</span>
    </router-link>
  </div>
</template>

<style scoped lang="scss">
.app-sidebar-section-entry {
  position: relative;

  &--active,
  &:not(&--exact-match):has(.router-link-active),
  &:has(.router-link-exact-active) {
    font-weight: 500;
  }

  &--active:before,
  &:not(&--exact-match):has(.router-link-active):before,
  &:has(.router-link-exact-active):before,
  &:hover:before {
    content: '';
    position: absolute;
    left: -$spacer-xs;
    top: $spacer-xxs;
    bottom: $spacer-xxs;
    width: 2px;
    border-radius: 1px;
    background: var(--bs-primary);
  }

  &__action-icon {
    cursor: pointer;
    width: $font-size-base * $line-height-base;
    height: $font-size-base * $line-height-base;
  }

  &__link,
  &__action {
    cursor: pointer;
    color: inherit;
  }
}
</style>
