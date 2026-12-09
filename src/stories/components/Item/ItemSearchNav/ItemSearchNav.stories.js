import ItemSearchNav from '@/components/Item/ItemSearchNav/ItemSearchNav'
import { PLACEMENT } from '@/enums/placements'

export default {
  title: 'Components/Item/ItemSearchNav/ItemSearchNav',
  component: ItemSearchNav,
  tags: ['autodocs'],
  args: {
    disabledPrevious: false,
    disabledNext: false,
    tooltipPlacement: PLACEMENT.BOTTOM
  }
}

export const Default = {}
