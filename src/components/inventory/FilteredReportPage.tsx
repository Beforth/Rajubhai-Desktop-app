import { useCallback, useState } from 'react'

import { useAuth } from '../../auth/AuthContext'
import { downloadCsv } from '../../utils/exportCsv'
import { showToast } from '../../utils/toast'
import { useReport } from '../../utils/useReport'
import { InventoryPageShell } from '../layout/InventoryPageShell'
import { OutlineButton, PrimaryButton } from '../menu/MenuActionButtons'
import { ReportTable } from './ReportTable'

export interface ReportFilter {
  key: string
  label: string
  type: 'date' | 'text' | 'select'
  initial: string
  options?: { value: string; label: string }[]
}

interface FilteredReportPageProps<Row> {
  title: string
  note?: string
  fileName: string
  /** Declare outside the page component so it stays stable. */
  filters: ReportFilter[]
  fetchRows: (
    outletId: string,
    values: Record<string, string>,
  ) => Promise<Row[]>
  headers: string[]
  toCells: (row: Row) => (string | number)[]
  /** Adds a client-side dropdown over the values this returns. */
  groupBy?: { label: string; value: (row: Row) => string }
}

const inputClass =
  'h-10 w-full rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary'

export function FilteredReportPage<Row>({
  title,
  note,
  fileName,
  filters,
  fetchRows,
  headers,
  toCells,
  groupBy,
}: FilteredReportPageProps<Row>) {
  const { encryptedOutletId } = useAuth()
  const defaults = () =>
    Object.fromEntries(filters.map((filter) => [filter.key, filter.initial]))
  const [values, setValues] = useState<Record<string, string>>(defaults)
  const [applied, setApplied] = useState<Record<string, string>>(defaults)
  const [group, setGroup] = useState('')

  const load = useCallback(
    () =>
      encryptedOutletId ? fetchRows(encryptedOutletId, applied) : null,
    [encryptedOutletId, fetchRows, applied],
  )
  const { data, loading } = useReport(load)
  const all = data ?? []
  const groups = groupBy ? [...new Set(all.map(groupBy.value))].sort() : []
  const rows = all
    .filter((row) => !group || groupBy?.value(row) === group)
    .map(toCells)

  function handleClear() {
    setValues(defaults())
    setApplied(defaults())
    setGroup('')
  }

  function exportAll() {
    downloadCsv(`${fileName}.csv`, headers, rows)
    showToast(`Exported ${rows.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">{title}</h1>
          {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}
        </div>
        <OutlineButton disabled={rows.length === 0} onClick={exportAll}>
          Export
        </OutlineButton>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        {filters.map((filter) => (
          <label key={filter.key} className="block min-w-[170px]">
            <span className="mb-1.5 block text-sm font-medium text-ink">
              {filter.label}
            </span>
            {filter.type === 'select' ? (
              <select
                value={values[filter.key]}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    [filter.key]: event.target.value,
                  }))
                }
                className={inputClass}
              >
                {filter.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={filter.type}
                value={values[filter.key]}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    [filter.key]: event.target.value,
                  }))
                }
                className={inputClass}
              />
            )}
          </label>
        ))}
        {groupBy ? (
          <label className="block min-w-[170px]">
            <span className="mb-1.5 block text-sm font-medium text-ink">
              {groupBy.label}
            </span>
            <select
              value={group}
              onChange={(event) => setGroup(event.target.value)}
              className={inputClass}
            >
              <option value="">All</option>
              {groups.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <PrimaryButton onClick={() => setApplied({ ...values })}>
          Search
        </PrimaryButton>
        <OutlineButton variant="gray" onClick={handleClear}>
          Clear
        </OutlineButton>
      </div>

      <ReportTable
        headers={headers}
        rows={rows}
        emptyText={loading ? 'Loading…' : 'No Record Found'}
      />
    </InventoryPageShell>
  )
}
