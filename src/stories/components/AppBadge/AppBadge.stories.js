import AppBadge from '@/components/AppBadge/AppBadge'
import { VARIANT } from '@/enums/variants'

const variants = [VARIANT.INFO, VARIANT.PRIMARY, VARIANT.SUCCESS, VARIANT.WARNING, VARIANT.DANGER, VARIANT.SECONDARY]

export default {
  title: 'Components/AppBadge/AppBadge',
  component: AppBadge,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: variants
    }
  },
  args: {
    label: 'beta',
    variant: VARIANT.INFO
  }
}

export const Default = {}

export const Variants = {
  render: args => ({
    components: { AppBadge },
    setup() {
      return { args, variants }
    },
    template: `
      <div class="d-flex gap-2">
        <app-badge v-for="variant in variants" :key="variant" :label="args.label" :variant="variant" />
      </div>
    `
  })
}
