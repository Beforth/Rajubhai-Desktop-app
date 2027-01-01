import { splitAddons } from '../../utils/itemOptions'
import { printJob } from '../../desktop/printJob'
import { fs } from '../../desktop/printScale'
import React, { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { type KotTicket } from '../../mocks/kotViewData'

interface KOTPrintTemplateProps {
  ticket: KotTicket
  /** When true, triggers print immediately and closes after printing. */
  autoPrint?: boolean
  /** Menu item ids that print on their own separate KOT slip (e.g. Chaat). */
  separateItemIds?: Set<string>
  /** Heading shown on the separate slip. */
  separateLabel?: string
  onClose: () => void
}

/** 16/11/26 15:58 */
function formatDateTime(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${two(d.getFullYear() % 100)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

// Short heavy dots. Drawn as SVG: a CSS dotted border comes out hairline or long-dashed on paper.
function Divider() {
  return (
    <svg width="100%" height="3" style={{ display: 'block', margin: '5px 0' }} aria-hidden="true">
      <line x1="0" y1="1.5" x2="100%" y2="1.5" stroke="#000" strokeWidth="2.5" strokeDasharray="3 2.5" />
    </svg>
  )
}

export function KOTPrintTemplate({
  ticket,
  autoPrint = false,
  separateItemIds,
  separateLabel,
  onClose,
}: KOTPrintTemplateProps) {
  const orderTypeLabel =
    ticket.orderType === 'dine-in'
      ? 'DINE IN'
      : ticket.orderType === 'delivery'
        ? 'DELIVERY'
        : ticket.orderType === 'pick-up'
          ? 'PARCEL'
          : 'OTHER'

  // Separate-KOT items (e.g. Chaat) print on their own slip; the rest stay together.
  const sepItems = ticket.items.filter((i) => i.itemId && separateItemIds?.has(i.itemId))
  const restItems = ticket.items.filter((i) => !(i.itemId && separateItemIds?.has(i.itemId)))
  const slips = [
    ...(restItems.length > 0 || sepItems.length === 0
      ? [{ key: 'main', label: '', items: restItems }]
      : []),
    ...(sepItems.length > 0
      ? [{ key: 'sep', label: separateLabel ?? '', items: sepItems }]
      : []),
  ]

  // Each slip is its own print job (own cut): print slip 0, then on afterprint slip 1, ...
  // (browsers only paginate the first page of the absolutely-positioned ticket).
  const [printing, setPrinting] = useState(autoPrint)
  const [activeIdx, setActiveIdx] = useState(0)
  const last = slips.length - 1

  // Printing is asynchronous in the desktop app, so the latest onClose is read from a ref:
  // a changing onClose must not restart the print.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!printing) return
    const timer = window.setTimeout(() => void printJob('kot'), 80)
    const handleAfterPrint = () => {
      if (activeIdx < last) {
        setActiveIdx(activeIdx + 1)
        return
      }
      setPrinting(false)
      setActiveIdx(0)
      if (autoPrint) onCloseRef.current()
    }
    window.addEventListener('afterprint', handleAfterPrint)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('afterprint', handleAfterPrint)
    }
  }, [printing, activeIdx, last, autoPrint])

  const handlePrint = () => {
    setActiveIdx(0)
    setPrinting(true)
  }

  return (
    <div
      className={autoPrint ? 'direct-kot-print-container' : undefined}
      style={autoPrint ? undefined : outerWrapperStyle}
    >
      <style>{`
        .direct-kot-print-container {
          position: fixed;
          left: -9999px;
          top: 0;
          width: 302px;
          height: 0;
          opacity: 0;
          overflow: hidden;
          pointer-events: none;
          z-index: -9999;
        }
        @media print {
          .direct-kot-print-container {
            position: static !important;
            left: auto !important;
            top: auto !important;
            width: 100% !important;
            height: auto !important;
            opacity: 1 !important;
            overflow: visible !important;
            pointer-events: auto !important;
            z-index: auto !important;
          }
          @page {
            size: 80mm auto;
            margin: 0;
          }
          html, body {
            width: auto;
            margin: 0;
            padding: 0;
          }
          body * {
            visibility: hidden !important;
          }
          #kot-ticket, #kot-ticket * {
            visibility: visible !important;
          }
          #kot-ticket {
            position: absolute !important;
            top: 0 !important;
            left: calc(var(--print-left-shift, 0mm) * -1) !important;
            width: 100% !important;
            margin: 0 !important;
            box-shadow: none !important;
          }
          /* The page is the printer's own width (72mm); fill it instead of being squeezed in. */
          .kot-slip {
            width: 100% !important;
            box-sizing: border-box !important;
            padding-left: 0.5mm !important;
            padding-right: 0.5mm !important;
          }
          .no-print {
            display: none !important;
          }
          .kot-slip[data-hidden='true'] {
            display: none !important;
          }
        }
      `}</style>

      {!autoPrint && (
        <button
          onClick={onClose}
          aria-label="Close KOT print preview"
          data-tooltip="Close print preview"
          className="no-print"
          style={closeButtonStyle}
        >
          <X size={16} />
        </button>
      )}

      <div id="kot-ticket" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {slips.map((slip, idx) => (
      <div
        key={slip.key}
        className="kot-slip"
        data-hidden={printing && idx !== activeIdx ? 'true' : 'false'}
        style={ticketStyle}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={kotLabelStyle}>KITCHEN ORDER TICKET</div>
          {slip.label ? (
            <div style={{ ...kotLabelStyle, fontSize: fs(18) }}>{slip.label}</div>
          ) : null}
          <div>{formatDateTime(new Date(ticket.createdAt))}</div>
          <div>KOT - {ticket.kotNo}</div>
          <div style={boldStyle}>{orderTypeLabel}</div>
          {ticket.orderType === 'dine-in' && ticket.tableId && ticket.tableId !== 'no-table' ? (
            <div style={boldStyle}>Table {ticket.tableNo}</div>
          ) : null}
        </div>

        <Divider />

        {ticket.customerName?.trim() ? (
          <>
            <div>Name : {ticket.customerName.trim()}</div>
            <Divider />
          </>
        ) : null}

        <table style={itemTableStyle}>
          <colgroup>
            <col style={{ width: '56%' }} />
            <col style={{ width: '27%' }} />
            <col style={{ width: '17%' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={thStyle}>Item</th>
              <th style={thStyle}>
                Special
                <br />
                Note
              </th>
              <th style={{ ...thStyle, textAlign: 'center' }}>Qty.</th>
            </tr>
          </thead>
          <tbody>
            {slip.items.map((item) => {
              const { title, addons } = splitAddons(item.name, item.addons)
              return (
                <tr key={item.id}>
                  <td style={{ ...cellStyle, ...boldStyle }}>
                    {title}
                    {addons.map((addon, index) => (
                      <div key={index} style={addonStyle}>
                        + {addon.name}
                      </div>
                    ))}
                  </td>
                  <td style={cellStyle}>{item.note || '--'}</td>
                  <td style={{ ...cellStyle, textAlign: 'center' }}>{item.qty}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {ticket.note ? (
          <>
            <Divider />
            <div>Remarks: {ticket.note}</div>
          </>
        ) : null}
      </div>
      ))}
      </div>

      {!autoPrint && (
        <button onClick={handlePrint} className="no-print" style={printButtonStyle}>
          Print KOT
        </button>
      )}
    </div>
  )
}

/* ---------- Styles ---------- */

const outerWrapperStyle: React.CSSProperties = {
  fontFamily: 'Verdana, Geneva, Tahoma, sans-serif',
  position: 'fixed',
  inset: 0,
  zIndex: 90,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 12,
  padding: 16,
  background: '#e5e5e5',
  overflowY: 'auto',
}

const closeButtonStyle: React.CSSProperties = {
  position: 'absolute',
  top: 12,
  right: 12,
  padding: 6,
  fontSize: fs(14),
  fontWeight: 'bold',
  cursor: 'pointer',
  border: '1px solid #000',
  background: '#fff',
  borderRadius: 4,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const printButtonStyle: React.CSSProperties = {
  padding: '8px 16px',
  fontSize: fs(14),
  fontWeight: 'bold',
  cursor: 'pointer',
  border: '1px solid #000',
  background: '#fff',
  borderRadius: 4,
}

const ticketStyle: React.CSSProperties = {
  width: '302px',
  background: '#fff',
  color: '#000',
  padding: '6px 6px 4px 6px',
  fontFamily: 'Verdana, Geneva, Tahoma, sans-serif',
  fontSize: fs(15),
  lineHeight: 1.35,
  boxShadow: '0 0 4px rgba(0,0,0,0.3)',
}

const kotLabelStyle: React.CSSProperties = {
  fontSize: fs(15),
  fontWeight: 'bold',
  letterSpacing: 1,
  marginTop: 2,
}

const boldStyle: React.CSSProperties = {
  fontWeight: 'bold',
}

const itemTableStyle: React.CSSProperties = {
  width: '100%',
  tableLayout: 'fixed',
  borderCollapse: 'collapse',
}

const thStyle: React.CSSProperties = {
  fontWeight: 'normal',
  textAlign: 'left',
  paddingBottom: 4,
}

const cellStyle: React.CSSProperties = {
  padding: '2px 4px 0 0',
  verticalAlign: 'top',
  overflowWrap: 'break-word',
}

const addonStyle: React.CSSProperties = {
  fontSize: fs(14),
  fontWeight: 'normal',
}
