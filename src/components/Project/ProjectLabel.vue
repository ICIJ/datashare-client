<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCore } from '@/composables/useCore'
import ProjectThumbnail from '@/components/Project/ProjectThumbnail'
import { displayLabelOf, resolveProject } from '@/utils/projects'

const props = defineProps({
  /**
   * The project to use to generate the thumbnail. Can contain `name`, `label` and `logoUrl` which
   * will be used to generate the thumbnail consistently. If passed as a string, the project will be
   * retrieved from the config.
   */
  project: {
    type: [Object, String],
    required: true
  },
  /**
   * Hide the project thumbnail.
   */
  hideThumbnail: {
    type: Boolean
  },
  /**
   * Size of the project thumbnail
   */
  thumbnailWidth: {
    type: String,
    default: '1.25em'
  },
  /**
   * Remove the project caption on thumbnail.
   */
  noCaption: {
    type: Boolean
  },
  /**
   * Display the project id (its `name`) under the label.
   */
  showId: {
    type: Boolean
  }
})

const core = useCore()
const { t } = useI18n()

const resolvedProject = computed(() => resolveProject(props.project, core))

const showThumbnail = computed(() => !props.hideThumbnail)

const projectDisplay = computed(() => displayLabelOf(resolvedProject.value))

const projectIdDescription = computed(() => t('projectLabel.id', { id: resolvedProject.value.name }))
</script>

<template>
  <span class="project-label">
    <slot name="thumbnail">
      <project-thumbnail
        v-if="showThumbnail"
        :project="resolvedProject"
        :no-caption="noCaption"
        :width="thumbnailWidth"
        :rounded="1"
        class="project-label__thumbnail me-2"
      />
    </slot>
    <span class="project-label__text">
      <span class="project-label__display">
        <slot>{{ projectDisplay }}</slot>
      </span>
      <template v-if="showId">
        <span
          class="project-label__id font-monospace text-body-secondary text-truncate"
          :title="projectIdDescription"
          aria-hidden="true"
        >{{ resolvedProject.name }}</span>
        <span class="project-label__id-sr visually-hidden">({{ projectIdDescription }})</span>
      </template>
    </span>
  </span>
</template>

<style lang="scss" scoped>
.project-label {
  display: inline-flex;
  justify-content: flex-start;
  align-items: center;
  vertical-align: top;
  max-width: 100%;

  &__thumbnail {
    flex-shrink: 0;
  }

  &__text {
    display: inline-flex;
    flex-direction: column;
    min-width: 0;
  }

  &__id {
    font-size: 0.75rem;
    font-weight: normal;
    line-height: 1.25rem;
  }
}
</style>
