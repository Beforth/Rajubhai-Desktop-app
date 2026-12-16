import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BillingHeader } from '../../components/billing/BillingHeader'
import { LiveSummaryBoard } from '../../components/live-orders/LiveSummaryBoard'
import { useNewOrder } from '../../state/useNewOrder'

export default function BillingLiveOrders() {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const [billNo, setBillNo] = useState('')

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-page">
      <BillingHeader
        billNo={billNo}
        onBillNoChange={setBillNo}
        onNewOrder={() => startNewOrder()}
        onViewKot={() => navigate('/billing?kot=1')}
      />

      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        <LiveSummaryBoard cardsTo="/billing/live-orders" />
      </main>
    </div>
  )
}
