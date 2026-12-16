# Rajubhai Billing (desktop)

Windows desktop app for the POS billing panel. Electron + React 19 + Vite + TypeScript + Tailwind 4.3.5.
It is a separate project: the web POS in `../Rajubhai-pos` is untouched and keeps working.

## What is here

- `src/` – login page and every `/billing/*` screen, copied from `Rajubhai-pos/src` (same code, same API).
- `electron/main.ts` – window, `app://` server for the built web app, settings, silent printing.
- `electron/preload.cts` – the small `window.desktop` bridge the web app uses.
- `src/desktop/` – `printJob()` and the `window.print()` patch. `src/components/desktop/` – settings dialog (server address / printers).

## Run

```
npm install
npm run dev      # Vite on :5174 + Electron window
npm run start    # build, then run the built app
npm run dist     # Windows installer in release/
```

Default server: installers built by GitHub Actions point to the prod API; a local `npm run dist` build points to
`http://127.0.0.1:8000` (override with the `POS_API_URL` env var). The POS server must be running. Change it on the login page
under **Server address**; it is saved per computer in `%APPDATA%\Rajubhai Billing\settings.json`.

## Printing (no print window)

- The browser print dialog is a browser rule; Electron's main process prints silently with
  `webContents.print({ silent: true, deviceName })`.
- Bill, KOT and report prints each go to their own Windows printer (Operations → **Bill / KOT Print** →
  **Choose printers**). "Windows default" uses the default printer. **Test print** checks a printer.
- `BillReceipt` and `KOTPrintTemplate` call `printJob('bill' | 'kot')`. Every other `window.print()`
  (reports, expenses, day end) is routed to the report printer by `src/desktop/printPatch.ts`.
- Bills and KOTs use the existing print layouts (`@page { size: 80mm auto }`). Raw ESC/POS and
  cash-drawer pulses are not implemented.

## Ring without a click

`main.ts` sets Chromium's `autoplay-policy=no-user-gesture-required`, so the new-order ring starts
with no click, even right after the app starts.

## Keeping in sync with the web POS

Screens are a copy. A fix made in `Rajubhai-pos/src` must be copied here too, except the files edited
for desktop: `config/api.ts`, `pages/Login.tsx`, `pages/billing/BillingPrinters.tsx`,
`components/billing/{BillReceipt,KOTPrintTemplate}.tsx`, `auth/AuthContext.tsx`, `auth/routePermissions.ts`,
`App.tsx`, `main.tsx`.
