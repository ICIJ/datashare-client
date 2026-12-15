import { vueRouter } from 'storybook-vue3-router'

import IPhTag from '~icons/ph/tag'

import EntityPropertiesEntry from '@/components/Entity/EntityProperties/EntityPropertiesEntry'

const routes = [
  { path: '/', name: 'home' },
  { path: '/entities/:project/:id', name: 'entity.view' }
]

const to = id => ({ name: 'entity.view', params: { project: 'banana-papers', id } })

export default {
  title: 'Components/Entity/EntityProperties/EntityPropertiesEntry',
  decorators: [vueRouter(routes)],
  component: EntityPropertiesEntry,
  tags: ['autodocs'],
  args: {
    label: 'Alias',
    icon: IPhTag,
    values: [{ text: 'Y. Seryaev' }, { text: 'Yazmurad Seryaev' }, { text: 'M. Y. N. Seryaev' }, { text: 'Seryaev Yazmurad' }]
  }
}

// Every value, never capped: the panel has the room the card does not.
export const TextValues = {}

// A value pointing at another entity is a link to it.
export const Links = {
  args: { label: 'Address', values: [{ text: 'Greenville', to: to('ftm_addr-1') }, { text: 'Madison', to: to('ftm_addr-2') }] }
}

// A link whose target is not in the project: its raw id, as text.
export const UnresolvedId = {
  args: { label: 'Address', values: [{ text: 'Greenville', to: to('ftm_addr-1') }, { text: 'addr-404' }] }
}

// A link still resolving: a placeholder until its caption is known.
export const LoadingValue = {
  args: { label: 'Address', values: [{ text: 'Greenville', to: to('ftm_addr-1') }, { text: 'addr-2', loading: true }] }
}

// A long value wraps instead of overflowing the panel.
export const LongValue = {
  args: { label: 'Notes', values: [{ text: 'Registered agent of record for a chain of holding companies incorporated between 1999 and 2004, according to the leaked registry extract.' }] }
}
