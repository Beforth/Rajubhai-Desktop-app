import {
  FilteredReportPage,
  type ReportFilter,
} from '../../components/inventory/FilteredReportPage'
import {
  getPoVarianceReportApi,
  type VarianceRow,
} from '../../services/inventoryService'
import { isoOffset } from '../../utils/reportDates'

const FILTERS: ReportFilter[] = [
  { key: 'date_from', label: 'From Date', type: 'date', initial: isoOffset(-30) },
  { key: 'date_to', label: 'To Date', type: 'date', initial: isoOffset(0) },
]

const fetchRows = (outletId: string, values: Record<string, string>) =>
  getPoVarianceReportApi(outletId, {
    date_from: values.date_from,
    date_to: values.date_to,
  })

export default function RaisedPoVarianceReport() {
  return (
    <FilteredReportPage<VarianceRow>
      title="Purchase Order Variance Report"
      note="Variance = received − ordered. Dates are PO delivery dates."
      fileName="raised-po-variance"
      filters={FILTERS}
      fetchRows={fetchRows}
      groupBy={{ label: 'To', value: (row) => row.party_name }}
      headers={[
        'PO Number',
        'Date',
        'Supplier',
        'Raw Material',
        'Unit',
        'Ordered Qty',
        'Received Qty',
        'Variance Qty',
        'Variance Amount (₹)',
      ]}
      toCells={(row) => [
        row.po_number,
        row.date ?? '—',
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
