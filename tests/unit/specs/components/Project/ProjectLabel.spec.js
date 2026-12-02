import { mount } from '@vue/test-utils'

import CoreSetup from '~tests/unit/CoreSetup'
import ProjectLabel from '@/components/Project/ProjectLabel'

describe('ProjectLabel.vue', () => {
  const { plugins, config } = CoreSetup.init().useAll()

  beforeAll(() => {
    config.set('projects', [{ name: 'banana-papers', label: 'Banana Papers' }])
  })

  function mountLabel(props) {
    return mount(ProjectLabel, { global: { plugins }, props })
  }

  it('does not display the project id by default', () => {
    const wrapper = mountLabel({ project: 'banana-papers' })
    expect(wrapper.find('.project-label__id').exists()).toBe(false)
  })

  it('displays the project id under the label when `showId` is set', () => {
    const wrapper = mountLabel({ project: 'banana-papers', showId: true })
    expect(wrapper.find('.project-label__display').text()).toBe('Banana Papers')
    expect(wrapper.find('.project-label__id').text()).toBe('banana-papers')
  })

  it('displays the project id even when the project has no label', () => {
    const wrapper = mountLabel({ project: 'france1998', showId: true })
    expect(wrapper.find('.project-label__display').text()).toBe('France 1998')
    expect(wrapper.find('.project-label__id').text()).toBe('france1998')
  })

  it('names the project id in a tooltip', () => {
    const wrapper = mountLabel({ project: 'banana-papers', showId: true })
    expect(wrapper.find('.project-label__id').attributes('title')).toBe('Project ID: banana-papers')
  })

  it('names the project id for screen readers instead of the bare id', () => {
    const wrapper = mountLabel({ project: 'banana-papers', showId: true })
    expect(wrapper.find('.project-label__id').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('.project-label__id-sr').text()).toBe('(Project ID: banana-papers)')
    expect(wrapper.find('.project-label__id-sr').classes()).toContain('visually-hidden')
  })
})
