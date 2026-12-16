import {
  FilteredReportPage,
  type ReportFilter,
} from '../../components/inventory/FilteredReportPage'
import {
  getExpiryBatchReportApi,
  type ExpiryBatchRow,
} from '../../services/inventoryService'

const FILTERS: ReportFilter[] = [
  {
    key: 'view',
    label: 'Report View',
    type: 'select',
    initial: 'all',
    options: [
      { value: 'all', label: 'Expiry and batchwise' },
      { value: 'expiry', label: 'Expiry only' },
      { value: 'batch', label: 'Batchwise only' },
    ],
  },
  {
    key: 'within_days',
    label: 'Expiry In',
    type: 'select',
    initial: 'all',
    options: [
      { value: 'all', label: 'All' },
      ...['7', '15', '30', '60', '90'].map((days) => ({
        value: days,
        label: `${days} Days`,
      })),
    ],
  },
  { key: 'search', label: 'Raw Material Name', type: 'text', initial: '' },
]

const fetchRows = (outletId: string, values: Record<string, string>) =>
  getExpiryBatchReportApi(outletId, {
    view: values.view,
    within_days: values.within_days,
    search: values.search,
  })

export default function ExpiryBatchwiseInsightReport() {
  return (
    <FilteredReportPage<ExpiryBatchRow>
      title="Expiry And Batchwise Insights"
      note="Quantity is what came in with the batch, not what is left. An expiry window includes expired batches."
      fileName="expiry-batchwise-insight"
      filters={FILTERS}
      fetchRows={fetchRows}
      headers={[
        'Raw Material',
        'Batch No',
        'Expiry Date',
        'Qty Received',
        'Unit',
        'Source',
      ]}
      toCells={(row) => [
        row.raw_material_name,
        row.batch_no || '—',
        row.expiry_date ?? '—',
        row.qty,
        row.unit_name,
        row.source,
      ]}
    />
  )
}
