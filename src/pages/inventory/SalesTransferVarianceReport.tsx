import {
  FilteredReportPage,
  type ReportFilter,
} from '../../components/inventory/FilteredReportPage'
import {
  getSalesTransferVarianceApi,
  type VarianceRow,
} from '../../services/inventoryService'
import { isoOffset } from '../../utils/reportDates'

const FILTERS: ReportFilter[] = [
  {
    key: 'mode',
    label: 'Type',
    type: 'select',
    initial: 'po',
    options: [
      { value: 'po', label: 'With Purchase Order' },
      { value: 'direct', label: 'With Direct Sales / Transfer' },
    ],
  },
  { key: 'date_from', label: 'From Date', type: 'date', initial: isoOffset(-30) },
  { key: 'date_to', label: 'To Date', type: 'date', initial: isoOffset(0) },
]

const fetchRows = (outletId: string, values: Record<string, string>) =>
  getSalesTransferVarianceApi(outletId, {
    mode: values.mode,
    date_from: values.date_from,
    date_to: values.date_to,
  })

export default function SalesTransferVarianceReport() {
  return (
    <FilteredReportPage<VarianceRow>
      title="Sales And Transfer Variance Report"
      note="With PO: ordered vs sold or transferred. Direct (up to 31 days): sent by you vs recorded as purchased by that outlet."
      fileName="sales-transfer-variance"
      filters={FILTERS}
      fetchRows={fetchRows}
      groupBy={{ label: 'Outlet', value: (row) => row.party_name }}
      headers={[
        'PO Number',
        'Outlet',
        'Raw Material',
        'Unit',
        'Ordered / Sent Qty',
        'Sent / Received Qty',
        'Variance Qty',
        'Variance Amount (₹)',
      ]}
      toCells={(row) => [
        row.po_number || '—',
        row.party_name,
        row.raw_material_name,
        row.unit_name,
        row.expected_qty,
        row.actual_qty,
        row.variance_qty,
        row.variance_amount,
      ]}
    />
  )
}
