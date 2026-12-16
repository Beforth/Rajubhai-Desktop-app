import { printJob } from './printJob'

// Every other screen that calls window.print() (reports, expenses, day end...) prints silently
// to the "Reports" printer in the desktop app. Bill and KOT screens call printJob directly.
if (window.desktop) {
  window.print = () => {
    void printJob('report')
  }
}
