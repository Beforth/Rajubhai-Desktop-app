import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, Loader2, MapPin, RefreshCw, Truck, X } from 'lucide-react'
import { ApiError } from '../../services/apiClient'
import {
  bookRiderApi,
  cancelRiderApi,
  getDeliveryBookingApi,
  getMangwaleAccountApi,
  quoteDeliveryApi,
  RIDER_STATUS_LABEL,
  saveDropPinApi,
  saveMangwaleAccountApi,
  type DeliveryBooking,
  type MangwaleAccount,
  type MangwaleQuote,
  type VehicleType,
} from '../../services/deliveryService'
import type { WebsiteOrder } from '../../services/websiteOrderApi'
import { showToast } from '../../utils/toast'
import { formatINR } from '../../utils/format'
import { MapPinPicker, type LatLng } from '../common/MapPinPicker'
import { SelectDropdown, type SelectDropdownOption } from '../common/SelectDropdown'
import { ConfirmDialog } from '../common/ConfirmDialog'

// Nashik city centre: where the map opens when the order has no pin yet.
const NASHIK: LatLng = { lat: 19.9975, lng: 73.7898 }

const VEHICLES: SelectDropdownOption[] = [
  { value: 'bike', label: 'Bike' },
  { value: '3wheeler', label: '3-wheeler' },
  { value: '4wheeler', label: '4-wheeler' },
]

interface Props {
  outletId: string
  order: WebsiteOrder
  onClose: () => void
  /** Called after anything that changes the order (pin saved, rider booked/cancelled/updated). */
  onChanged: () => void
}

const inputClass =
  'h-9 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary'

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

export function MangwaleRiderDialog({ outletId, order, onClose, onChanged }: Props) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [account, setAccount] = useState<MangwaleAccount | null>(null)
  const [booking, setBooking] = useState<DeliveryBooking | null>(null)
  const [pin, setPin] = useState<LatLng | null>(
    order.latitude && order.longitude
      ? { lat: Number(order.latitude), lng: Number(order.longitude) }
      : null,
  )
  const [savedPin, setSavedPin] = useState<LatLng | null>(pin)
  const [vehicle, setVehicle] = useState<VehicleType>('bike')
  const [quote, setQuote] = useState<MangwaleQuote | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [form, setForm] = useState({
    api_key: '',
    api_secret: '',
    webhook_secret: '',
    environment: 'test' as 'test' | 'live',
  })

  const activeBooking = booking && (booking.status === 'open' || booking.status === 'pending')

  const load = useCallback(
    async (refresh: boolean) => {
      setError('')
      try {
        const acct = await getMangwaleAccountApi(outletId)
        setAccount(acct)
        if (acct.configured) {
          setBooking(await getDeliveryBookingApi(outletId, order.id, refresh))
        }
      } catch (err) {
        setError(errorText(err, 'Could not load the delivery details.'))
      } finally {
        setLoading(false)
      }
    },
    [outletId, order.id],
  )

  useEffect(() => {
    void load(true)
  }, [load])

  async function run(name: string, work: () => Promise<void>) {
    setBusy(name)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(errorText(err, 'Something went wrong. Please try again.'))
    } finally {
      setBusy('')
    }
  }

  const saveCredentials = () =>
    run('creds', async () => {
      const next = await saveMangwaleAccountApi(outletId, {
        api_key: form.api_key,
        api_secret: form.api_secret,
        environment: form.environment,
        ...(form.webhook_secret ? { webhook_secret: form.webhook_secret } : {}),
      })
      setAccount(next)
      setForm((prev) => ({ ...prev, api_key: '', api_secret: '', webhook_secret: '' }))
      showToast('Mangwale connected')
      await load(false)
    })

  const savePin = () =>
    run('pin', async () => {
      if (!pin) return
      await saveDropPinApi(outletId, order.id, { latitude: pin.lat, longitude: pin.lng })
      setSavedPin(pin)
      setQuote(null)
      showToast('Drop pin saved')
      onChanged()
    })

  const getQuote = () =>
    run('quote', async () => {
      setQuote(await quoteDeliveryApi(outletId, order.id, vehicle))
    })

  const book = () =>
    run('book', async () => {
      setBooking(await bookRiderApi(outletId, order.id, vehicle))
      showToast('Rider booked')
      onChanged()
    })

  const refresh = () =>
    run('refresh', async () => {
      setBooking(await getDeliveryBookingApi(outletId, order.id, true))
      onChanged()
    })

  const cancel = () =>
    run('cancel', async () => {
      setConfirmCancel(false)
      setBooking(await cancelRiderApi(outletId, order.id, 'Cancelled from the POS'))
      showToast('Rider booking cancelled')
      onChanged()
    })

  const pinChanged =
    pin !== null && (savedPin === null || pin.lat !== savedPin.lat || pin.lng !== savedPin.lng)
  const canBook = savedPin !== null && !pinChanged

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Delivery rider"
        className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-xl border border-line bg-card shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Truck size={18} className="text-primary" />
              Delivery rider (Mangwale)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              #{order.reference} · {order.customer_name || 'Customer'} · {order.customer_phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
          >
            <X size={16} />
          </button>
        </header>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted">
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : !account?.configured ? (
            <section className="space-y-3">
              <p className="text-muted">
                Connect this outlet to Mangwale once. Paste the API key and secret from the Mangwale
                Business portal.
              </p>
              <label className="block space-y-1">
                <span className="font-medium text-ink">Environment</span>
                <SelectDropdown
                  value={form.environment}
                  options={[
                    { value: 'test', label: 'Test (simulated riders)' },
                    { value: 'live', label: 'Live (real riders, uses wallet)' },
                  ]}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, environment: value as 'test' | 'live' }))
                  }
                  triggerClassName="h-9 w-full"
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-ink">API key</span>
                <input
                  value={form.api_key}
                  onChange={(event) => setForm((prev) => ({ ...prev, api_key: event.target.value }))}
                  placeholder={`mw_${form.environment}_…`}
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-ink">API secret</span>
                <input
                  type="password"
                  value={form.api_secret}
                  onChange={(event) => setForm((prev) => ({ ...prev, api_secret: event.target.value }))}
                  placeholder={`sk_${form.environment}_…`}
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-ink">Webhook signing secret (optional)</span>
                <input
                  type="password"
                  value={form.webhook_secret}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, webhook_secret: event.target.value }))
                  }
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <button
                type="button"
                onClick={() => void saveCredentials()}
                disabled={busy !== '' || !form.api_key || !form.api_secret}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy === 'creds' && <Loader2 size={14} className="animate-spin" />}
                Connect Mangwale
              </button>
            </section>
          ) : activeBooking && booking ? (
            <section className="space-y-3">
              <div className="rounded-lg border border-line bg-page p-3">
                <p className="text-sm font-bold text-ink">
                  {RIDER_STATUS_LABEL[booking.provider_status] ??
                    (booking.status === 'pending' ? 'Waiting for Mangwale' : 'Rider booked')}
                </p>
                <dl className="mt-2 grid grid-cols-[110px_1fr] gap-y-1 text-muted">
                  <dt>Mangwale order</dt>
                  <dd className="text-ink">{booking.mangwale_order_id || '—'}</dd>
                  <dt>Fare</dt>
                  <dd className="text-ink">{formatINR(Number(booking.fare), 2)}</dd>
                  <dt>Rider</dt>
                  <dd className="text-ink">
                    {booking.rider?.name
                      ? `${booking.rider.name}${booking.rider.phone ? ` · ${booking.rider.phone}` : ''}`
                      : 'Not assigned yet'}
                  </dd>
                  <dt>Mode</dt>
                  <dd className="text-ink">
                    {booking.environment === 'test' ? 'Test (no real rider)' : 'Live'}
                  </dd>
                </dl>
                {booking.tracking_url && (
                  <a
                    href={booking.tracking_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <ExternalLink size={13} /> Open tracking link
                  </a>
                )}
                {booking.error_message && (
                  <p className="mt-2 text-xs text-danger">{booking.error_message}</p>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={busy !== ''}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-60"
                >
                  {busy === 'refresh' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RefreshCw size={14} />
                  )}
                  Refresh status
                </button>
                {booking.can_cancel && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    disabled={busy !== ''}
                    className="inline-flex h-9 cursor-pointer items-center rounded-md border border-danger px-3 text-sm font-semibold text-danger hover:bg-danger/5 disabled:opacity-60"
                  >
                    Cancel rider
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="space-y-3">
              {booking && (booking.status === 'cancelled' || booking.status === 'failed') && (
                <p className="rounded-md bg-page px-3 py-2 text-xs text-muted">
                  Last booking {booking.status}
                  {booking.refund_amount ? ` · refunded ${formatINR(Number(booking.refund_amount), 2)}` : ''}
                  {booking.error_message ? ` · ${booking.error_message}` : ''}. You can book again.
                </p>
              )}
              <div>
                <p className="flex items-start gap-1.5 text-muted">
                  <MapPin size={14} className="mt-0.5 shrink-0" />
                  <span>
                    {order.address}
                    {order.landmark ? ` (Landmark: ${order.landmark})` : ''}
                  </span>
                </p>
                {!savedPin && (
                  <p className="mt-1 text-xs text-danger">
                    This address has no map pin yet. Place it below, then save it.
                  </p>
                )}
              </div>
              <MapPinPicker
                value={pin}
                fallback={NASHIK}
                initialQuery={order.address}
                onChange={(next) => {
                  setPin(next)
                  setQuote(null)
                }}
              />
              {pinChanged && (
                <button
                  type="button"
                  onClick={() => void savePin()}
                  disabled={busy !== ''}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-primary bg-card px-3 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-60"
                >
                  {busy === 'pin' && <Loader2 size={14} className="animate-spin" />}
                  Save this pin
                </button>
              )}
              <div className="flex flex-wrap items-end gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-ink">Vehicle</span>
                  <SelectDropdown
                    value={vehicle}
                    options={VEHICLES}
                    onChange={(value) => {
                      setVehicle(value as VehicleType)
                      setQuote(null)
                    }}
                    triggerClassName="h-9 min-w-[140px]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void getQuote()}
                  disabled={busy !== '' || !canBook}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy === 'quote' && <Loader2 size={14} className="animate-spin" />}
                  Get price
                </button>
              </div>
              {quote && (
                <p className="rounded-md bg-page px-3 py-2 text-ink">
                  <span className="font-bold">{formatINR(Number(quote.fare), 2)}</span>
                  {quote.distance_km ? ` · ${quote.distance_km} km` : ''}
                  {quote.estimated_time_minutes ? ` · about ${quote.estimated_time_minutes} min` : ''}
                  {quote.simulation ? ' (test price)' : ''}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void book()}
                  disabled={busy !== '' || !canBook}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy === 'book' ? <Loader2 size={14} className="animate-spin" /> : <Truck size={14} />}
                  Book rider
                </button>
              </div>
            </section>
          )}

          {error && (
            <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel the rider?"
        target={`#${order.reference}`}
        message="Mangwale will stop looking for a rider and refund the fare to the wallet. The customer's order stays as it is."
        confirmLabel="Cancel rider"
        cancelLabel="Keep rider"
        tone="danger"
        loading={busy === 'cancel'}
        zClassName="z-[90]"
        onConfirm={() => void cancel()}
        onClose={() => setConfirmCancel(false)}
      />
    </div>,
    document.body,
  )
}
