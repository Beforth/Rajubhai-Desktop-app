import { useEffect, useState } from 'react'

import { showToast } from '../../utils/toast'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Hash,
  MapPin,
  ReceiptText,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  ConfigBreadcrumb,
  ConfigFormRow,
  ConfigSaveBar,
  ConfigSectionCard,
  MutedHelp,
} from '../../components/management/ConfigSectionCard'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { OutlineButton } from '../../components/menu/MenuActionButtons'
import { brand } from '../../theme/brand'
import { useOutletSettings } from '../../services/useOutletSettings'

const STATE_OPTIONS = [
  'Maharashtra',
  'Gujarat',
  'Karnataka',
  'Delhi',
  'Rajasthan',
  'Madhya Pradesh',
  'Goa',
  'Other',
]

const CITY_OPTIONS = [
  'Bhiwandi',
  'Nashik',
  'Mumbai',
  'Pune',
  'Thane',
  'Nagpur',
  'Other',
]

const inputClass =
  'h-10 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary disabled:cursor-not-allowed disabled:bg-page disabled:text-muted'
const textareaClass =
  'min-h-[88px] w-full rounded-md border border-line bg-card px-3 py-2 text-sm text-ink outline-none focus:border-primary disabled:cursor-not-allowed disabled:bg-page disabled:text-muted'
const selectClass =
  'h-10 w-full max-w-md rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary'

type GstForm = {
  hasGst: boolean
  gstNo: string
  registeredName: string
  registeredAddress: string
  state: string
  city: string
  vatNumber: string
  pan: string
  cin: string
  location: string
  zipCode: string
}

const EMPTY: GstForm = {
  hasGst: false,
  gstNo: '',
  registeredName: '',
  registeredAddress: '',
  state: '',
  city: '',
  vatNumber: '',
  pan: '',
  cin: '',
  location: '',
  zipCode: '',
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function formFromRecord(data: Record<string, unknown>): GstForm {
  return {
    hasGst: Boolean(data.has_gst),
    gstNo: text(data.gst_no),
    registeredName: text(data.registered_name),
    registeredAddress: text(data.registered_address),
    state: text(data.state),
    city: text(data.city),
    vatNumber: text(data.vat_number),
    pan: text(data.pan),
    cin: text(data.cin),
    location: text(data.location),
    zipCode: text(data.zip_code),
  }
}

/** The list plus the saved value, so a value outside the list still shows. */
function withCurrent(options: string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : options
}

export default function GstInformation() {
  const navigate = useNavigate()
  const { loading, saving, loadError, data, save } = useOutletSettings('gst')
  const [form, setForm] = useState<GstForm>(EMPTY)
  const [gstEditable, setGstEditable] = useState(false)
  const [gstVerified, setGstVerified] = useState(false)

  // Reload the form whenever the server record changes (first load and after
  // every save).
  useEffect(() => {
    if (!data) return
    setForm(formFromRecord(data))
    setGstVerified(Boolean(data.gst_verified))
    setGstEditable(false)
  }, [data])

  function update<K extends keyof GstForm>(key: K, value: GstForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const { hasGst, gstNo, registeredName, registeredAddress } = form
  const { state, city, vatNumber, pan, cin, location, zipCode } = form

  function goBack() {
    navigate('/management/accounting')
  }

  function handleCancel() {
    if (data) {
      setForm(formFromRecord(data))
      setGstVerified(Boolean(data.gst_verified))
    }
    setGstEditable(false)
    showToast('Changes discarded')
  }

  async function handleSave() {
    if (hasGst && !gstNo.trim()) {
      showToast('Please enter GST No')
      return
    }
    try {
      await save({
        has_gst: hasGst,
        gst_no: hasGst ? gstNo.trim() : '',
        registered_name: registeredName.trim(),
        registered_address: registeredAddress.trim(),
        state,
        city,
        location: location.trim(),
        zip_code: zipCode.trim(),
        vat_number: vatNumber.trim(),
        pan: pan.trim(),
        cin: cin.trim(),
      })
      showToast('GST information saved')
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to save GST information',
      )
    }
  }

  function handleEditGst() {
    setGstEditable(true)
    setGstVerified(false)
    showToast('Edit GST No and save to re-verify')
  }

  if (loading && !data) {
    return (
      <ReportsPageShell
        title={
          <ConfigBreadcrumb
            onNavigate={goBack}
            current="GST Information"
            parent="Accounting"
          />
        }
        activeItem="acct-gst-information"
      >
        <div className="py-10 text-center text-sm text-muted">Loading…</div>
      </ReportsPageShell>
    )
  }

  return (
    <ReportsPageShell
      title={
        <ConfigBreadcrumb
          onNavigate={goBack}
          current="GST Information"
          parent="Accounting"
        />
      }
      activeItem="acct-gst-information"
    >

      <div className="mb-4 max-w-xs">
        <select
          defaultValue={brand.shopName}
          className="h-10 w-full rounded-md border border-line bg-card px-3 text-sm font-medium text-ink outline-none focus:border-primary"
          aria-label="Business"
        >
          <option value={brand.shopName}>{brand.shopName}</option>
        </select>
      </div>

      <ConfigSectionCard
        icon={<ReceiptText size={16} />}
        title="GST Registration"
        description="Configure whether your outlet is registered under GST."
      >
        <div className="space-y-4">
          <ConfigFormRow label="Do you have GST No?" align="center">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input
                  type="radio"
                  name="has-gst"
                  checked={hasGst}
                  onChange={() => update('hasGst', true)}
                  className="size-4 accent-primary"
                />
                Yes
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input
                  type="radio"
                  name="has-gst"
                  checked={!hasGst}
                  onChange={() => update('hasGst', false)}
                  className="size-4 accent-primary"
                />
                No
              </label>
            </div>
          </ConfigFormRow>

          {hasGst ? (
            <ConfigFormRow label="GST No">
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1 max-w-md">
                    <input
                      type="text"
                      value={gstNo}
                      onChange={(event) =>
                        update('gstNo', event.target.value.toUpperCase())
                      }
                      disabled={!gstEditable}
                      className={`${inputClass} pr-16`}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-1">
                      {!gstVerified ? (
                        <AlertCircle size={16} className="text-muted" />
                      ) : null}
                      {gstVerified ? (
                        <CheckCircle2 size={18} className="text-success" />
                      ) : null}
                    </span>
                  </div>
                  <OutlineButton onClick={handleEditGst}>
                    Edit GST No
                  </OutlineButton>
                </div>
                <MutedHelp>
                  Note:- Your GST No is verified.{' '}
                  <button
                    type="button"
                    onClick={handleEditGst}
                    className="font-medium text-primary hover:underline"
                  >
                    Click here
                  </button>{' '}
                  to edit and re-verify.
                </MutedHelp>
              </>
            </ConfigFormRow>
          ) : null}
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Building2 size={16} />}
        title="Registered Details"
        description="These details appear on invoices generated for your customers."
      >
        <div className="space-y-4">
          <ConfigFormRow label="Registered Name For Invoice" align="center">
            <input
              type="text"
              value={registeredName}
              onChange={(event) => update('registeredName', event.target.value)}
              disabled={hasGst && gstVerified && !gstEditable}
              className={`${inputClass} max-w-xl`}
            />
          </ConfigFormRow>

          <ConfigFormRow label="Registered Address For Invoice">
            <textarea
              value={registeredAddress}
              onChange={(event) => update('registeredAddress', event.target.value)}
              disabled={hasGst && gstVerified && !gstEditable}
              className={`${textareaClass} max-w-xl`}
              rows={3}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<MapPin size={16} />}
        title="Location"
      >
        <div className="space-y-4">
          <ConfigFormRow label="State" align="center">
            <select
              value={state}
              onChange={(event) => update('state', event.target.value)}
              className={selectClass}
            >
              <option value="">Select</option>
              {withCurrent(STATE_OPTIONS, state).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>

          <ConfigFormRow label="City" align="center">
            <select
              value={city}
              onChange={(event) => update('city', event.target.value)}
              className={selectClass}
            >
              <option value="">Select</option>
              {withCurrent(CITY_OPTIONS, city).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>

          <ConfigFormRow label="Location" align="center">
            <input
              type="text"
              value={location}
              onChange={(event) => update('location', event.target.value)}
              className={`${inputClass} max-w-md`}
            />
          </ConfigFormRow>

          <ConfigFormRow label="Zip Code" align="center">
            <input
              type="text"
              value={zipCode}
              onChange={(event) => update('zipCode', event.target.value)}
              className={`${inputClass} max-w-md`}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Hash size={16} />}
        title="Other Tax Identifiers"
        description="Optional registration numbers, if applicable to your business."
      >
        <div className="space-y-4">
          <ConfigFormRow label="Vat Number (If Any)" align="center">
            <input
              type="text"
              value={vatNumber}
              onChange={(event) => update('vatNumber', event.target.value)}
              className={`${inputClass} max-w-md`}
            />
          </ConfigFormRow>

          <ConfigFormRow label="PAN" align="center">
            <input
              type="text"
              value={pan}
              onChange={(event) => update('pan', event.target.value.toUpperCase())}
              className={`${inputClass} max-w-md`}
            />
          </ConfigFormRow>

          <ConfigFormRow label="CIN" align="center">
            <input
              type="text"
              value={cin}
              onChange={(event) => update('cin', event.target.value.toUpperCase())}
              className={`${inputClass} max-w-md`}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      {loadError ? (
        <p className="mb-2 text-sm text-danger">{loadError}</p>
      ) : null}
      <ConfigSaveBar
        onCancel={handleCancel}
        onSave={() => {
          if (!saving) void handleSave()
        }}
      />
    </ReportsPageShell>
  )
}
