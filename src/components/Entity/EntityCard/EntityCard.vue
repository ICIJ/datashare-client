<script setup>
import { computed } from 'vue'

import EntityCardProperties from './EntityCardProperties'

import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import ProjectButton from '@/components/Project/ProjectButton'

import ItemCard from '@/components/Card/ItemCard'
import { entityCaption, featuredProperties } from '@/composables/useEntityProperties'

const props = defineProps({
  entity: {
    type: Object
  },
  /**
   * The project the entity belongs to, shown next to the entity type and used to resolve source
   * documents.
   */
  project: {
    type: [Object, String],
    required: true
  },
  /**
   * The elasticsearch index holding the source documents. Defaults to the project name.
   */
  index: {
    type: String
  },
  /**
   * Model property rows to render. Omit it and the card asks the ontology for its own schema's
   * featured properties, so a Person card and a Company card in one list show different rows.
   */
  properties: {
    type: Array,
    default: undefined
  },
  /**
   * Shows the creation date on a row of its own (a list setting).
   */
  showCreatedAt: {
    type: Boolean,
    default: false
  },
  /**
   * Route the card opens. The whole card becomes the link.
   */
  to: {
    type: [Object, String],
    default: undefined
  },
  active: {
    type: Boolean
  },
  selected: {
    type: Boolean
  },
  /**
   * Reserved for the selection the diagram feature will need. The card reflects `selected` but
   * ships no checkbox yet.
   */
  selectMode: {
    type: Boolean,
    default: false
  }
})

// Never undefined: `index` is a required prop downstream and feeds RouterLinkDocument's route
// params, where undefined resolves to a broken document link rather than failing loudly.
const projectName = computed(() => {
  return (typeof props.project === 'string' ? props.project : props.project?.name) ?? ''
})

const index = computed(() => props.index ?? projectName.value)

const properties = computed(() => props.properties ?? featuredProperties(props.entity))

const caption = computed(() => entityCaption(props.entity))
</script>

<template>
  <item-card
    class="entity-card"
    :active="active"
    :select-mode="selectMode"
    :selected="selected"
  >
    <p class="entity-card__title fw-medium text-break mb-2">
      <!-- A stretched link rather than a wrapping one: the card holds source document links, and
      an anchor cannot contain another anchor. In the title, its text is the card's one name. -->
      <router-link
        v-if="to"
        :to="to"
        class="entity-card__link stretched-link text-reset text-decoration-none"
      >
        {{ caption }}
      </router-link>
      <template v-else>
        {{ caption }}
      </template>
    </p>
    <entity-card-properties
      :entity="entity"
      :properties="properties"
      :index="index"
      :project="projectName"
      :show-created-at="showCreatedAt"
      :to="to"
    />
    <div class="entity-card__badges d-flex flex-wrap justify-content-between gap-2 mt-2">
      <project-button
        :project="project"
        size="sm"
        no-link
        disabled
      />
      <entity-type-badge
        :model="entity?.model"
        :entity-type="entity?.entityType"
      />
    </div>
  </item-card>
</template>

<style lang="scss" scoped>
.entity-card {
  // The link's only content is visually hidden, so its own box is empty: the focus ring goes on
  // the overlay that covers the card, where a keyboard user is looking.
  &__link:focus-visible {
    outline: none;

    &::after {
      border-radius: var(--bs-border-radius);
      box-shadow: $focus-ring-box-shadow;
    }
  }
}
</style>
