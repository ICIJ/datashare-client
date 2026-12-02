import ProjectLabel from '@/components/Project/ProjectLabel'

export default {
  title: 'Components/Project/ProjectLabel',
  tags: ['autodocs'],
  component: ProjectLabel,
  args: {
    project: {
      name: 'banana-papers',
      label: 'Banana Papers'
    }
  }
}

export const Default = {}

export const WithId = {
  args: {
    showId: true
  }
}

export const WithIdAndNoLabel = {
  args: {
    showId: true,
    project: {
      name: 'france1998'
    }
  }
}

export const WithLongId = {
  args: {
    showId: true,
    project: {
      name: 'birdinvestigation-2026-archives',
      label: 'Gurgali'
    }
  },
  decorators: [() => ({ template: '<div style="width: 12rem"><story /></div>' })]
}
