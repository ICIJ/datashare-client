import { useTemplateRef } from 'vue'

import DocumentContentQuotePopover from '@/components/Document/DocumentContentQuotePopover'

export default {
  component: DocumentContentQuotePopover,
  title: 'Components/Document/DocumentContentQuotePopover/DocumentContentQuotePopover',
  tags: ['autodocs'],
  args: {
    document: {
      index: 'local-datashare',
      id: 'foo',
      routing: 'foo',
      routerParams: { index: 'local-datashare', id: 'foo', routing: 'foo' }
    }
  },
  render: args => ({
    components: {
      DocumentContentQuotePopover
    },
    setup() {
      const container = useTemplateRef('container')
      return { args, container }
    },
    template: `
      <div ref="container" class="document-content p-sm-5 p-3">
        <p class="text-secondary">Select some text below to show the quote bar.</p>
        <div class="document-content__body">
          <p>The shell company was registered in 2014 by a nominee director who signed on behalf of more than a hundred other firms.</p>
          <p>Its only bank account was closed two years later, shortly after the auditors raised questions about the origin of the funds.</p>
        </div>
        <document-content-quote-popover v-bind="args" :container="container" />
      </div>
    `
  })
}

export const Default = {}
