import { app, ipcMain, safeStorage } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/**
 * The offline store: one SQLite file in the user's data folder.
 *
 * SQLite itself has no encryption, so every value is sealed with AES-256-GCM before it is
 * written (readers of the file see only random bytes plus the table and key names). The key is
 * made once and kept in `offline.key`, locked to this Windows user by the system (DPAPI) through
 * Electron's safeStorage, so copying the folder to another computer or account does not open it.
 *
 * Passwords are never stored: an account keeps a salted scrypt hash, used only to check what
 * is typed when the server cannot be reached.
 */

type Json = unknown

let db: DatabaseSync | null = null
let key: Buffer | null = null

function loadKey(): Buffer {
  const file = path.join(app.getPath('userData'), 'offline.key')
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file)
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8')
    return Buffer.from(text, 'base64')
  }
  const fresh = crypto.randomBytes(32)
  const text = fresh.toString('base64')
  fs.writeFileSync(file, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text))
  return fresh
}

function seal(value: Json): Buffer {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key!, iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(value ?? null), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}

function open(blob: Uint8Array): Json {
  const data = Buffer.from(blob)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key!, data.subarray(0, 12))
  decipher.setAuthTag(data.subarray(12, 28))
  const text = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
  return JSON.parse(text) as Json
}

function database(): DatabaseSync {
  if (db) return db
  key = loadKey()
  db = new DatabaseSync(path.join(app.getPath('userData'), 'offline.db'))
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (ns TEXT NOT NULL, k TEXT NOT NULL, v BLOB NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (ns, k));
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, v BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (username TEXT PRIMARY KEY, salt BLOB NOT NULL, hash BLOB NOT NULL, v BLOB NOT NULL);
  `)
  return db
}

const hashPassword = (password: string, salt: Buffer): Buffer => crypto.scryptSync(password, salt, 64)
const accountName = (username: string): string => String(username).trim().toLowerCase()

export function registerOfflineIpc(): void {
  ipcMain.handle('offline:get', (_event, ns: string, k: string) => {
    const row = database().prepare('SELECT v FROM kv WHERE ns = ? AND k = ?').get(ns, k) as { v: Uint8Array } | undefined
    return row ? open(row.v) : null
  })
  ipcMain.handle('offline:set', (_event, ns: string, k: string, value: Json) => {
    database()
      .prepare('INSERT INTO kv (ns, k, v, at) VALUES (?, ?, ?, ?) ON CONFLICT(ns, k) DO UPDATE SET v = excluded.v, at = excluded.at')
      .run(ns, k, seal(value), Date.now())
  })
  ipcMain.handle('offline:del', (_event, ns: string, k: string) => {
    database().prepare('DELETE FROM kv WHERE ns = ? AND k = ?').run(ns, k)
  })
  ipcMain.handle('offline:clear', (_event, ns: string) => {
    database().prepare('DELETE FROM kv WHERE ns = ?').run(ns)
  })

  ipcMain.handle('offline:outbox:add', (_event, entry: Json) => {
    const res = database().prepare('INSERT INTO outbox (at, v) VALUES (?, ?)').run(Date.now(), seal(entry))
    return Number(res.lastInsertRowid)
  })
  ipcMain.handle('offline:outbox:list', () => {
    const rows = database().prepare('SELECT id, at, v FROM outbox ORDER BY id').all() as Array<{ id: number; at: number; v: Uint8Array }>
    return rows.map((row) => ({ ...(open(row.v) as object), id: row.id, at: row.at }))
  })
  ipcMain.handle('offline:outbox:update', (_event, id: number, patch: Record<string, unknown>) => {
    const row = database().prepare('SELECT v FROM outbox WHERE id = ?').get(id) as { v: Uint8Array } | undefined
    if (!row) return
    database().prepare('UPDATE outbox SET v = ? WHERE id = ?').run(seal({ ...(open(row.v) as object), ...patch }), id)
  })
  ipcMain.handle('offline:outbox:remove', (_event, id: number) => {
    database().prepare('DELETE FROM outbox WHERE id = ?').run(id)
  })

  ipcMain.handle('offline:account:save', (_event, username: string, password: string, payload: Json) => {
    const salt = crypto.randomBytes(16)
    database()
      .prepare(
        'INSERT INTO accounts (username, salt, hash, v) VALUES (?, ?, ?, ?) ON CONFLICT(username) DO UPDATE SET salt = excluded.salt, hash = excluded.hash, v = excluded.v',
      )
      .run(accountName(username), salt, hashPassword(password, salt), seal(payload))
  })
  ipcMain.handle('offline:account:verify', (_event, username: string, password: string) => {
    const row = database().prepare('SELECT salt, hash, v FROM accounts WHERE username = ?').get(accountName(username)) as
      | { salt: Uint8Array; hash: Uint8Array; v: Uint8Array }
      | undefined
    if (!row) return null
    const given = hashPassword(password, Buffer.from(row.salt))
    const saved = Buffer.from(row.hash)
    return given.length === saved.length && crypto.timingSafeEqual(given, saved) ? open(row.v) : null
  })
}
