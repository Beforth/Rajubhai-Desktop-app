import { kvGet, kvSet } from './store'

/**
 * Offline-made orders and KOTs carry `local:…` ids. Once the server has them, this remembers
 * which server id each became, and every later request swaps the ids in before it is sent
 * (a table that was opened offline keeps working after the upload).
 */
const LOCAL_ID = /local:[a-f0-9]{32}/g
let map: Record<string, string> = {}

export async function loadIdMap(): Promise<void> {
  map = (await kvGet<Record<string, string>>('idmap', 'map')) ?? {}
}

export async function rememberId(local: string, server: string): Promise<void> {
  map[local] = server
  await kvSet('idmap', 'map', map)
}

export const resolveIds = (value: string): string => value.replace(LOCAL_ID, (id) => map[id] ?? id)
export const hasLocalIds = (value: string): boolean => /local:[a-f0-9]{32}/.test(value)
