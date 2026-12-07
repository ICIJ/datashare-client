import { mount } from '@vue/test-utils'
import { AppIcon } from '@icij/murmur'

import CoreSetup from '~tests/unit/CoreSetup'
import EntityTypeBadge from '@/components/Entity/EntityTypeBadge/EntityTypeBadge'
import { ENTITY_MODELS } from '@/enums/entityModels'
import { useStructuredEntityModelStore } from '@/store/modules/structuredEntityModel'

const ONTOLOGY = {
  name: 'ftm',
  version: '4.10.2',
  types: {
    Company: { name: 'Company', label: 'Company', ancestors: ['Asset', 'Company', 'LegalEntity', 'Organization', 'Thing', 'Value'] },
    PublicBody: { name: 'PublicBody', label: 'Public body', ancestors: ['LegalEntity', 'Organization', 'PublicBody', 'Thing'] }
  }
}

const ftmFamily = name => ENTITY_MODELS.ftm.families.find(family => family.name === name)

describe('EntityTypeBadge.vue', () => {
  const { plugins } = CoreSetup.init().useAll()

  const mountBadge = (props, ontology = ONTOLOGY) => {
    const wrapper = mount(EntityTypeBadge, { global: { plugins }, props: { model: 'ftm', ...props } })
    useStructuredEntityModelStore().model = ontology
    return wrapper
  }

  it('shows the schema label', async () => {
    const wrapper = mountBadge({ entityType: 'PublicBody' })
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toBe('Public body')
  })

  it('adds the family token modifier', async () => {
    const wrapper = mountBadge({ entityType: 'Company' })
    await wrapper.vm.$nextTick()
    expect(wrapper.classes()).toContain('entity-type-badge--entity-ftm-company')
  })

  it('renders the icon of its family', async () => {
    const wrapper = mountBadge({ entityType: 'Company' })
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(AppIcon).props('name')).toBe(ftmFamily('company').icon)
  })

  it('colors the icon with its family color', async () => {
    const wrapper = mountBadge({ entityType: 'Company' })
    await wrapper.vm.$nextTick()
    expect(wrapper.attributes('style')).toContain('--entity-type-badge-color: #1d63d6')
  })

  // The light values nearly vanish on the dark theme's body background, so the badge also carries
  // the Figma variable's dark mode value for the dark theme to read.
  it('carries the dark mode value of its family color', async () => {
    const wrapper = mountBadge({ entityType: 'Company' })
    await wrapper.vm.$nextTick()
    expect(wrapper.attributes('style')).toContain('--entity-type-badge-color-dark: #8db4f5')
  })

  it('falls back to the ftm other family and the raw name without the ontology', async () => {
    const wrapper = mountBadge({ entityType: 'Company' }, null)
    await wrapper.vm.$nextTick()
    expect(wrapper.classes()).toContain('entity-type-badge--entity-ftm-other')
    expect(wrapper.text()).toBe('Company')
  })

  it('falls back to the generic other family for an unknown standard', async () => {
    const wrapper = mountBadge({ model: 'acme', entityType: 'Company' })
    await wrapper.vm.$nextTick()
    expect(wrapper.classes()).toContain('entity-type-badge--entity-other')
  })

  // An entity indexed without a type still renders its card: the badge falls back instead of
  // logging a missing required prop for every such card.
  it('renders without warning when the entity has no type', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mount(EntityTypeBadge, { global: { plugins }, props: { model: 'ftm' } })
    expect(warn.mock.calls.flat().join(' ')).not.toContain('Missing required prop')
    warn.mockRestore()
  })
})
