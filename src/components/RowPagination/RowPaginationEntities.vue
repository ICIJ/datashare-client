<script setup>
import RowPagination from '@/components/RowPagination/RowPagination'
</script>

<template>
  <row-pagination
    keypath-row-range="rowPaginationEntities.rowRange"
    keypath-row-range-compact="rowPaginationEntities.rowRangeCompact"
    keypath-row-range-fewer="rowPaginationEntities.rowRangeFewer"
  />
</template>
