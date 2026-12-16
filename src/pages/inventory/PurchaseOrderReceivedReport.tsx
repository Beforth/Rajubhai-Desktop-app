import {
  FilteredReportPage,
  type ReportFilter,
} from '../../components/inventory/FilteredReportPage'
import {
  getPoReceivedReportApi,
  type PoReceivedRow,
} from '../../services/inventoryService'
import { isoOffset } from '../../utils/reportDates'

const FILTERS: ReportFilter[] = [
  { key: 'date_from', label: 'From Date', type: 'date', initial: isoOffset(-30) },
  { key: 'date_to', label: 'To Date', type: 'date', initial: isoOffset(0) },
]

const STATUS = {
  pending: 'Pending',
  partial: 'Partly Received',
  received: 'Received',
}

const fetchRows = (outletId: string, values: Record<string, string>) =>
  getPoReceivedReportApi(outletId, {
    date_from: values.date_from,
    date_to: values.date_to,
  })

export default function PurchaseOrderReceivedReport() {
  return (
    <FilteredReportPage<PoReceivedRow>
      title="Purchase Order Received Report"
      note="Dates are PO delivery dates. Received counts purchases linked to the PO."
      fileName="po-received"
      filters={FILTERS}
      fetchRows={fetchRows}
      groupBy={{ label: 'Status', value: (row) => STATUS[row.status] }}
      headers={[
        'PO Number',
        'Delivery Date',
        'From',
        'Status',
        'Ordered Amount',
        'Received Amount',
      ]}
      toCells={(row) => [
        row.po_number,
        row.date,
        row.party_name,
        STATUS[row.status],
        row.ordered_amount,
        row.received_amount,
      ]}
    />
  )
}
