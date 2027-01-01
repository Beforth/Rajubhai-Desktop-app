import { useCallback, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { CircleCheck, Sparkles, X } from 'lucide-react'
import { brand } from '../../theme/brand'

/**
 * Newest first, written for the people using the POS. Every change they can see
 * goes here the day it is made: add a line to that day's entry, or a new entry
 * on top. `version` is the release carrying it; set `brand.appVersion` to the
 * desktop app's version, so it matches the update message.
 */
export interface ChangelogEntry {
  date: string
  version: string
  title: string
  items: string[]
}

export const changelogEntries: ChangelogEntry[] = [
  {
    date: '01 Jan 2027',
    version: '1.0.33',
    title: 'KOT lines print clearly',
    items: ['The KOT separates its sections with short bold dots'],
  },
  {
    date: '01 Jan 2027',
    version: '1.0.32',
    title: 'Finer lines on the KOT',
    items: ['The KOT now separates its sections with small dotted lines instead of thick dashes'],
  },
  {
    date: '01 Jan 2027',
    version: '1.0.31',
    title: 'Removing an item already sent to the kitchen',
    items: [
      'Fixed: an item removed after its KOT stayed in Live Orders and on the kitchen screen. It is now removed there and from the bill',
      'If it was the only item on the bill, that bill is cancelled with your reason',
      'On a bill you open again, removed items also leave the kitchen, and KOT sends only the new items',
      'Opening a bill from Live Orders is faster',
      'Fixed: old KOTs stayed on the screens after the day closed. Only an open table keeps its KOTs; other unpaid bills stay in Live Orders under Running',
    ],
  },
  {
    date: '31 Dec 2026',
    version: '1.0.30',
    title: 'Choose menu channels when adding an outlet',
    items: [
      'Add Outlet and Edit Outlet have a new Menu Channels tab (Super Admin): choose what the outlet sells on, and tick Show on website and app',
      'Fixed: Edit Outlet opened blank because the timings could not load',
      'Fixed: a new outlet name was not saved, and deleting an outlet did not work',
    ],
  },
  {
    date: '31 Dec 2026',
    version: '1.0.29',
    title: 'Day close now happens automatically',
    items: [
      "Your day now closes by itself at your outlet's Closing Hours. You do not need to press Day End to start a new day: KOT numbers start again from 1 and the kitchen screens clear",
      'Please check Closing Hours for each outlet (Outlet Settings > Outlet Timings): with 2:00 AM, a sale at 1:30 AM counts for the day before',
      'Unpaid bills and tables stay until paid',
      'Reports, dashboard, Day End and the hold token numbers follow the same day; reports show the hours they cover',
      "Press Day End only when you want to save the day's summary",
      'A bill or KOT made while offline now keeps the time it was made, not the time it uploaded',
      'KOTs printed while offline are numbered from 901, so the numbers you make online still start at 1',
    ],
  },
  {
    date: '31 Dec 2026',
    version: '1.0.28',
    title: 'Choose bill icons, customer name on the KOT',
    items: [
      'Billing and Captain Orders: choose which icons show above the bill (table, persons, customer, notes, held bills) in Outlet Settings > Display',
      'The KOT prints the customer name on its own line, as "Name : ..."',
      'Fixed: the customer name was sometimes missing from the KOT when Cash, Card or UPI was tapped after typing it',
      "This What's new screen shows the date of each change",
      'Customer display: a Ready token shows a 5 minute timer and leaves the screen when it ends',
      'Billing: Split and Advance Order sit on the same row as the Total, and the Total amount is black',
      'A customer name entered after the KOT was sent now prints when that KOT is reprinted',
      "After an update, What's new opens once by itself; open it again from the menu",
    ],
  },
  {
    date: '30 Dec 2026',
    version: '1.0.27',
    title: 'Hold bill, simpler billing screen and new KOT slip',
    items: [
      'Billing: Parcel is now the left button and Dine In the right; Dine In is still selected to start with',
      'Hold saves a bill at once, without asking for a name, and gives it a token number',
      'The On Hold list can be searched and a held bill removed with the red ×; the Hold icon shows how many are waiting',
      'A red × removes an item from the bill; an item not yet sent to the kitchen goes without asking',
      'Item cards no longer show the heart or the quantity corner; favourite items are set in Menu > Edit item on the website',
      'The "Other: type / Change" row under the payment buttons is gone; pressing Other still opens the choices',
      'The KOT prints in a new slip layout with Item, Special Note and Qty. columns',
      'Toast Messages uses on / off switches',
      'Menu: items added by CSV import are numbered 01, 02 ...',
    ],
  },
  {
    date: '30 Dec 2026',
    version: '1.0.26',
    title: 'Movable Offline badge and a reload key',
    items: [
      'Windows app: drag the Offline badge anywhere on the screen; it stays where you leave it',
      'Windows app: Ctrl+Shift+R reloads the screen instead of opening Day End Summary (Ctrl+R still opens it)',
      'Billing > Outlet Settings > Toast Messages: choose which confirmation messages show',
      'The KOT lists each add-on under its item',
      'A long item name in the cart shows in full when you point at it',
      'Menu: add-ons and variations can be imported from CSV files',
      'Menu: Add Item and Edit Item have separate Variation and Addon switches',
      'Menu: an item with variations may have a base price of 0',
      'Menu: "Import Excel" on Addons and Variants works, and separate items per size become one item that asks for the size',
      'Menu on / off: "All items" shows the whole menu at once',
    ],
  },
  {
    date: '24 Dec 2026',
    version: '1.0.25',
    title: 'Offline billing, printing and report search',
    items: [
      'Bills and KOTs print at full size; they could come out small, mostly when offline',
      'Windows app: a bill printed without internet now carries the outlet logo',
      'Windows app: signing in without internet is much quicker',
      'Bill, cancellation, discount, due, online order and KOT reports have a Mobile column, so a customer can be searched by name or mobile',
      'Windows app: a new update is announced within about a minute, after you sign in, in a card that matches the app',
    ],
  },
  {
    date: '23 Dec 2026',
    version: '1.0.24',
    title: 'Rider tracking, Windows app screens and printer warning',
    items: [
      'Customers tracking a delivery order see "Searching for Rider" and "Rider Allocated", on the website and in the food app',
      'Food app: search for the delivery address and set the pin on a map',
      'Windows app: Reports, Table View, Screens and Customer Display now open from the menu',
      'Windows app: a warning appears when the printer is offline or unplugged',
    ],
  },
  {
    date: '17 Dec 2026',
    version: '1.0.23',
    title: 'Windows app and faster billing',
    items: [
      'Windows app for the billing counter: bills and KOTs print without a print box, on the printers you choose',
      'The Windows app updates itself (now or later), and has a Check for updates button',
      'Web POS: Download app installs the Windows app, or adds the POS as a web app',
      'Saving a bill is quicker, the menu opens faster and Billing uses less internet while idle',
      'Type a bill number in the Bill No box and press Enter to open that bill',
      'A KOT opened from Live Orders has a Cancel button',
      'A Super Admin goes straight back to the last outlet after signing in',
    ],
  },
  {
    date: '16 Dec 2026',
    version: '1.0.22',
    title: 'Offline billing, delivery riders and Super Admin',
    items: [
      'Windows app: billing, KOTs and printing keep working without internet, and bills upload when the connection is back',
      'A delivery rider (Mangwale) is booked when a website or food app delivery order is accepted, for outlets where it is set up',
      'Website checkout suggests addresses, can use the current location and shows a map pin',
      'Website customers can cancel an order until the restaurant accepts it',
      'Online orders print their bill and KOT when accepted (Zomato, Swiggy, website and food app)',
      'New Super Admin role; only a Super Admin can add outlets',
      'Users are listed per outlet, and switching outlet shows that outlet\'s own users',
    ],
  },
  {
    date: '9 Dec 2026',
    version: '1.0.21',
    title: 'Online orders, cancellations and Chaat KOT',
    items: [
      'Online Orders panel in the billing header: accept website and app orders without leaving the bill',
      'Chaat items print on their own KOT slip',
      'Cancel Order from All Orders or from a running bill, and print the cancelled bill',
      'All Orders shows website and app orders separately',
      'The Other payment type and the customer details open as popups, and the customer popup can be dragged',
      'Executive Sales Summary adds order type, payment mode, online, web and advance order sections, and average per customer',
      'Parcel orders read "Parcel" on the KOT and the kitchen screen',
    ],
  },
  {
    date: '8 Dec 2026',
    version: '1.0.20',
    title: 'Kitchen login and install as an app',
    items: [
      'Kitchen users: a kitchen-only login that stays on the Kitchen Screens',
      'Kitchen Screens can be filtered by menu category and item',
      'The web POS can be installed as an app from the browser',
    ],
  },
  {
    date: 'Nov–Dec 2026',
    version: '1.0.19',
    title: 'Takeaway, online payment and website / app switches',
    items: [
      'Website and food app take takeaway orders, at parcel prices with no delivery charge',
      'Website orders can be paid online with Razorpay, where online payment is set up',
      'Each item has separate on / off switches for the website and the food app',
      'Billing reports can be filtered by payment method',
      'A settled ticket opens as its original bill, so the sale is not recorded twice',
    ],
  },
  {
    date: 'Nov–Dec 2026',
    version: '1.0.18',
    title: 'Action Center and more inventory tools',
    items: [
      'Dashboard Action Center shows real counts and links to the items that need attention',
      'Dashboard totals show UPI apart from Card, and the sales chart shows delivery separately',
      'Purchases can be linked to purchase orders and carry batches',
      'More inventory reports, including incoming purchase orders, orderwise consumption, food costing and purchase bill payments',
      'Inventory entries have Other details, preferences and a change log',
    ],
  },
  {
    date: 'Nov–Dec 2026',
    version: '1.0.17',
    title: 'Activity logs and accounting screens',
    items: [
      'User Logs show real history: online store, online item on / off, auto accept changes, closing hours, expenses and withdrawals',
      'Expense and Withdrawal management with titles, totals and details',
      'Service Payment History shows real records, and Utility Bill Operators can be added and edited',
    ],
  },
  {
    date: 'Nov–Dec 2026',
    version: '1.0.16',
    title: 'Finance, customer accounts and the food app',
    items: [
      'Finance Dashboard, Transactions and Expenses show real figures from your bills, expenses, withdrawals and Swiggy / Zomato orders',
      'GST information is saved for the outlet',
      'Virtual Wallet: create wallets, top up and see the history',
      'Website and food app customers can sign in, see past orders and save addresses',
      'The food app follows the order status live',
    ],
  },
  {
    date: '16 Nov 2026',
    version: '1.0.15',
    title: 'Order sound and clearer prints',
    items: [
      'A new online order rings until someone answers it',
      'Bills and KOTs print in larger, clearer lettering',
    ],
  },
  {
    date: '5 Nov 2026',
    version: '1.0.14',
    title: 'Website ordering and inventory reports',
    items: [
      'Customers can order from the website, and the orders arrive on Accept Orders',
      'Website orders can be marked out for delivery and delivered; Preparing is started from the kitchen screen, and the cooking note reaches the kitchen',
      'Inventory reports show real data: Stock Summary, Opening - Closing, Consumption, Manual Stock Entry, Stock Timewise, Recipe Costing, Payment Ledger, and Supplier and Transfer Payments',
      'The Suppliers list is real, and raw materials can be searched by barcode',
    ],
  },
  {
    date: '2 Nov 2026',
    version: '1.0.13',
    title: 'Finished goods, goods categories and billing-to-inventory stock',
    items: [
      'Finished Goods: keep a menu item in stock, then record batches of it from the item recipe; each batch has its own batch number, an optional expiry date, and can be edited or deleted',
      'Goods Category on Item Recipes: Semi Finished Good, Finished Good, or No Finished Goods (On the go)',
      'Billing now updates inventory: sending a KOT takes stock off (On the go uses the recipe raw materials, Finished uses the item stock, Semi Finished uses stock first and the recipe for the rest), and cancelling or deleting the KOT gives it back',
      'Short stock never blocks a sale: the KOT goes through and a Low stock warning is shown',
      'Stock counts accept zero, only the current period can be counted, and a count locks once stock has moved again',
      'Menu item dropdown on Finished Goods loads lazily as you scroll and can add a new menu item through the full menu item page',
      'Purchase, Purchase Order and Purchase Return lists redesigned with summary cards and payment status badges',
      'Negative stock shows in red on Raw Materials and the Current Stock report',
      'Dashboard: the Online orders and Expenses & Withdrawals panels now show real figures for the chosen date range instead of sample numbers',
      'Notifications are real: the bell shows new online orders, cancelled online orders and bills, low and negative stock, and batches about to expire, with an unread count, Mark all read, and a click that opens the related page',
      'Fixes: Add new was hidden in unit dropdowns, and stock in a bigger unit (bags) now converts to the consumption unit correctly',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.12',
    title: 'Outlet setup stored per outlet',
    items: [
      'Payment Information lists the real payments',
      'Area / Locality Wise Delivery Charges and Delivery Distance are saved per outlet',
      'Sub Order Types are saved per outlet, and orders are checked against them',
      'Online Orders Activity loads from the server and can look back up to 90 days',
      'Outlet View / Edit covers every Add Outlet field including timings, outlets can be deleted, and the Menu Management outlet list is live',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.11',
    title: 'Billing follows your settings',
    items: [
      'Billing offers the payment methods set in Outlet Configuration > Payment',
      'Billing honours the Display settings: price, item images, search box, tap-to-select with Add, add-on limits and auto-add from the popup',
      'On-screen keyboard in the touch layout',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.10',
    title: 'Variations, advance orders and KOT numbering',
    items: [
      'Variants screen lists single variations; an item can have its own price and terms for each variation, and add-ons can be set per variation',
      'An advance order can be opened in Billing and settled',
      'Cancelling an order cancels its open kitchen tickets',
      'KOT numbers restart at Day End instead of midnight',
      'Split Bill prints one bill per share',
      'Counter summary report has the standard payment columns and Not Paid',
      'New command to give every item its default taxes',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.9',
    title: 'Online order and menu import additions',
    items: [
      'Online orders: a Food Ready button tells the delivery partner the food is ready',
      'Menu sheet import gives each new item a short code (01, 02, ...) in the order of the sheet',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.8',
    title: 'Cancelling an order asks why',
    items: [
      'Cancelling a bill from All Orders now asks for a reason, which is saved with who cancelled it and printed on the cancellation',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.7',
    title: 'Many new reports and billing outlet settings',
    items: [
      'New reports: Group, Variation, Cover Size, Tip Summary, Employee, Counter, Captain Wise, Locality Wise, Settlement, NC Item and Assignee Wise summaries; Category Wise now has Orders, Items, Net Amount, Discount, Tax, Total Sales and Percentage',
      'Tips are saved with the bill (on top of the bill amount) and feed the Tip Summary',
      'Open or close your store at Swiggy and Zomato from the POS',
      'Billers land on the Billing screen after login',
      'Billing has its own Outlet Settings and its own inventory pages',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.6',
    title: 'Printers, expenses, withdrawals and currency rates',
    items: [
      'Printers are saved once and shared across all devices',
      'Custom order statuses can be set up for the outlet',
      'Expenses and Withdrawals are recorded and listed with daily totals',
      'Currency rates can be saved for the outlet',
      'Fix: opening, editing or deleting a tax gave an error',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.5',
    title: 'Live Orders, All Orders and KOT numbers',
    items: [
      'Live Orders: the Running Tables tab is back and lists the occupied tables',
      'All Orders has more filters and shows each order\'s table',
      'KOT numbers restart at 1 every day, and a KOT shows the number of the bill it belongs to',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.4',
    title: 'Reports, menu import and variations in billing',
    items: [
      'Billing sidebar has 12 Reports',
      'Excel menu import keeps the sheet order, fills Online Display Name and treats "N/A" in a channel price column as not on that channel; Short Code 2, descriptions, SAP/FSN codes and Item Unit are no longer required, and the import closes by itself with the menu updating without a refresh',
      'Items can have a menu Category group; sheet prices follow what the sheet shows',
      'Live Orders cards are a uniform size with scrolling item lists, in plain words, and one page body for all three screens',
      'V+ and A tags on an item are clickable, and add-ons get a price per menu',
      'Billing and Captain Orders ask for the variation and add-ons when you add an item',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.3',
    title: 'Online order acceptance and menu fixes',
    items: [
      'Accept Online Orders page with accept / reject, and a quiet counter instead of a pop-up; Accept Orders moved to the left sidebar',
      'Online orders appear on the billing Online Orders page instantly, without a page refresh',
      'Cancelling a KOT in Billing or Captain Orders now really cancels it',
      'Saving an item is all-or-nothing, a category can be deleted when it has no items, and Add Item no longer stays on "Loading menu data" when an outlet has no categories',
      'The Display preference for the Menu (On the Left / On the Right) now takes effect',
      'Outlet documents are private with a login-protected download, and a saved image shows in the preview instead of asking for a download',
      'Fixes: Wera error and a clearer reason when a live connection is refused',
    ],
  },
  {
    date: 'Oct–Nov 2026',
    version: '1.0.2',
    title: 'Wera webhooks and pushing the menu to Swiggy and Zomato',
    items: [
      'Wera webhooks for place order, cancel order, auto-accept and delivery agent',
      'Swiggy and Zomato menu push with preview, push and request tracking, plus a Push button on the channel menu pages',
      'Add / Edit Addon Group screens rebuilt with group rules and an add-on table',
      'Toasts appear at the top right, just below the header',
    ],
  },
  {
    date: '27 Oct 2026',
    version: '1.0.1',
    title: 'Billing counter, KOT and Live Orders improvements',
    items: [
      'Billing: Dine In / Parcel order types, Split and Advance Order buttons, and a redesigned payment method bar',
      'Advance Order: book the current bill for a chosen date and time with an advance payment and customer note',
      'Save & eBill sends the KOT to the kitchen, prints the KOT slip and empties the cart; ticking Its Paid marks the bill as paid',
      'Customer name and mobile are optional; the Final Bill name popup is removed and details clear after each order',
      'Short code search now looks across the whole menu; item cards redesigned so full item names are visible',
      'KOT view: order note shown above the items, long item lists scroll inside the card, and New Order works from the KOT view',
      'Live Orders works like a restaurant POS: Running shows unpaid orders, kitchen tickets sit on the kitchen board, and Day End resets the boards',
      'Day End, the daily chart and date filters use the outlet\'s own day, and a Day End Excel report is available',
      'Favorite Items: a heart on every menu card, with best sellers filling the rail automatically',
      'A due taken from the KOT view reaches Due Payment Settlement and needs a 10-digit mobile number; paid tickets no longer show an amount in Billing',
      'Wera Foods integration started',
    ],
  },
  {
    date: '18 Aug 2026',
    version: '1.0.0',
    title: 'Initial release',
    items: [
      'Dashboard with sales overview, channel chart, and order mix',
      'Billing, captain orders, KOT, and table view',
      'Online orders, live orders, and due payment settlement',
      'Menu, inventory, finance, and reports',
      'User management, configuration, and print settings',
      'Support agent, notifications, and edit profile',
    ],
  },
]

interface ChangelogModalProps {
  open: boolean
  onClose: () => void
}

/** The newest entry this computer has been shown. */
const SEEN_KEY = 'rajubhai.whatsNewSeen'

/** Counts the lines too, so lines added to a day already seen are shown. */
const entryKey = (entry: ChangelogEntry) =>
  `${entry.date}|${entry.version}|${entry.items.length}`

/** Entries to pop up after an update; none once they have been closed. */
function unseenEntries(): ChangelogEntry[] {
  const seen = localStorage.getItem(SEEN_KEY) ?? ''
  if (seen === entryKey(changelogEntries[0])) return []
  const last = changelogEntries.findIndex((entry) =>
    seen.startsWith(`${entry.date}|${entry.version}|`),
  )
  // Never seen any (or only the newest, since extended): just the newest.
  return changelogEntries.slice(0, Math.max(last, 1))
}

/**
 * The What's new window. Opens when `open`, and once by itself after an update
 * with only what is new, so every header that renders it gets the popup.
 */
export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  const titleId = useId()
  const [unseen, setUnseen] = useState(unseenEntries)
  const popup = !open && unseen.length > 0
  const visible = open || popup
  const entries = popup ? unseen : changelogEntries

  const close = useCallback(() => {
    localStorage.setItem(SEEN_KEY, entryKey(changelogEntries[0]))
    setUnseen([])
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!visible) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [visible, close])

  if (!visible) return null

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close changelog"
        className="absolute inset-0 cursor-pointer bg-ink/40"
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[min(86vh,760px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line bg-card px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles size={22} />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-bold leading-tight text-ink">
                {popup ? 'What’s new in this update' : 'What’s new'}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {brand.shortName} · Release notes
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
              v{brand.appVersion}
            </span>
            <button
              type="button"
              aria-label="Close"
              data-tooltip="Close"
              onClick={close}
              className="inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-page px-6 py-5">
          <ol className="relative space-y-5 border-l-2 border-line pl-6">
            {entries.map((entry, index) => (
              <li key={`${entry.date}-${entry.version}`} className="relative">
                <span
                  aria-hidden
                  className={`absolute -left-[33px] top-5 size-4 rounded-full border-2 border-page ${
                    index === 0 ? 'bg-primary' : 'bg-line'
                  }`}
                />
                <article className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-sm font-bold text-primary">
                      {entry.date}
                    </span>
                    <span className="text-xs font-semibold text-muted">
                      v{entry.version}
                    </span>
                    {index === 0 ? (
                      <span className="rounded-md bg-success/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-success">
                        Latest
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-ink">
                    {entry.title}
                  </h3>
                  <ul className="mt-3 space-y-2.5">
                    {entry.items.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-ink"
                      >
                        <CircleCheck
                          size={16}
                          className="mt-0.5 shrink-0 text-success"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            ))}
          </ol>
        </div>

        {popup ? (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-3">
            <p className="text-sm text-muted">
              See it again any time from What&apos;s New in the menu.
            </p>
            <button
              type="button"
              onClick={close}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              Got it
            </button>
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
