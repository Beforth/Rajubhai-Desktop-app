import type { PrintJob } from '../types/desktop'
import { showToast } from '../utils/toast'

// Prints run one at a time: the KOT must be fully handed to the printer before the bill starts.
let queue: Promise<void> = Promise.resolve()

/**
 * Prints the page that is on screen. In the desktop app this goes straight to the printer
 * chosen for the job, with no print dialog. In a plain browser it falls back to the normal
 * print dialog.
 */
export function printJob(job: PrintJob): Promise<void> {
  if (!window.desktop) {
    window.print()
    return Promise.resolve()
  }
  const run = queue.then(() => printNow(job))
  queue = run.catch(() => {})
  return run
}

async function printNow(job: PrintJob): Promise<void> {
  const desktop = window.desktop
  if (!desktop) return
  // The receipt and KOT screens close or advance on "afterprint"; make sure it fires once.
  let afterPrint = false
  const seen = () => {
    afterPrint = true
  }
  window.addEventListener('afterprint', seen)
  // The bill and KOT print layouts read this to shift left (see print CSS: --print-left-shift).
  const { leftShiftMm } = await desktop.getSettings()
  document.documentElement.style.setProperty('--print-left-shift', `${leftShiftMm}mm`)
  const result = await desktop.print(job)
  await new Promise((resolve) => window.setTimeout(resolve, 300))
  window.removeEventListener('afterprint', seen)
  if (!result.ok) {
    showToast('Could not print', result.reason || 'Check the printer under Printers → Desktop printing', 'error')
  }
  if (!afterPrint) window.dispatchEvent(new Event('afterprint'))
}
