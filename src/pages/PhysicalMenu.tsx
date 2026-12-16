import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, FileText, ImageIcon, Plus, Trash2, Upload } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import { PrimaryButton } from '../components/menu/MenuActionButtons'
import { UploadPhysicalMenuModal } from '../components/menu/UploadPhysicalMenuModal'
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal'
import { deletePhysicalMenuApi, getPhysicalMenuApi } from '../services/menuService'
import type { PhysicalMenu } from '../types/menu'
import { useAuth } from '../auth/AuthContext'
import { showToast } from '../utils/toast'

function formatUploadedAt(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** File name and extension from the stored URL. */
function fileInfo(url: string | null) {
  if (!url) return { name: 'Physical Menu', ext: '' }
  const last = decodeURIComponent(url.split('?')[0].split('/').pop() ?? '')
  const ext = last.includes('.') ? last.split('.').pop()!.toUpperCase() : ''
  return { name: last || 'Physical Menu', ext }
}

export default function PhysicalMenu() {
  const { encryptedOutletId } = useAuth()
  const [menu, setMenu] = useState<PhysicalMenu | null>(null)
  const [loading, setLoading] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!encryptedOutletId) return
    setLoading(true)
    getPhysicalMenuApi(encryptedOutletId)
      .then((result) => {
        if (!cancelled) setMenu(result)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showToast(
            error instanceof Error
              ? error.message
              : 'Failed to load physical menu',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  function refresh() {
    if (!encryptedOutletId) return
    getPhysicalMenuApi(encryptedOutletId)
      .then((result) => setMenu(result))
      .catch((error: unknown) => {
        showToast(
          error instanceof Error
            ? error.message
            : 'Failed to load physical menu',
        )
      })
  }

  async function handleDelete() {
    if (!encryptedOutletId) return
    try {
      await deletePhysicalMenuApi(encryptedOutletId)
      showToast('Physical menu deleted')
      refresh()
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? error.message
          : 'Failed to delete physical menu',
      )
    }
  }

  return (
    <MenuPageShell
      backTo="/menu"
      activeItem="physical-menu"
      title={
        <span className="flex flex-wrap items-center gap-1 text-sm! font-medium! sm:text-sm!">
          <Link to="/menu" className="text-primary hover:underline">
            Menu
          </Link>
          <span className="font-normal text-muted">&gt;</span>
          <span className="font-semibold text-ink">Physical Menu</span>
        </span>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink sm:text-lg">Physical Menu</h2>
          <p className="text-xs text-muted">
            The menu file you upload here is what customers see and can print.
          </p>
        </div>
        <PrimaryButton onClick={() => setUploadOpen(true)}>
          <Plus size={15} />
          Add File
        </PrimaryButton>
      </div>

      {loading ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-line bg-card text-sm text-muted">
          Loading...
        </div>
      ) : menu ? (
        (() => {
          const { name, ext } = fileInfo(menu.url)
          const isImage = ['JPG', 'JPEG', 'PNG'].includes(ext)
          return (
            <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {isImage ? <ImageIcon size={26} /> : <FileText size={26} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink">{name}</p>
                    {ext ? <Badge variant="neutral">{ext}</Badge> : null}
                    <Badge variant="success" dot>
                      Live
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    Uploaded {formatUploadedAt(menu.uploaded_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {menu.url ? (
                    <a
                      href={menu.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:border-primary hover:text-primary"
                    >
                      <ExternalLink size={14} />
                      Open
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:border-primary hover:text-primary"
                  >
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )
        })()
      ) : (
        <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-card px-6 py-16 text-center">
          <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Upload size={28} strokeWidth={1.75} />
          </span>
          <p className="text-base font-semibold text-ink">No physical menu uploaded</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Upload a JPG, PNG or PDF (max 15MB) of your printed menu.
          </p>
          <div className="mt-5">
            <PrimaryButton onClick={() => setUploadOpen(true)}>
              <Plus size={15} />
              Add File
            </PrimaryButton>
          </div>
        </div>
      )}

      <UploadPhysicalMenuModal
        open={uploadOpen}
        encryptedOutletId={encryptedOutletId ?? ''}
        onClose={() => setUploadOpen(false)}
        onUploaded={refresh}
      />

      <ConfirmDeleteModal
        open={confirmDelete}
        title="Delete physical menu"
        message="The uploaded menu file will be removed from outlet storage."
        consequences={[
          'The physical menu stops being available to print or share.',
          'The menu record itself is archived, not erased.',
        ]}
        note="The file is permanently deleted and cannot be recovered — only the record stays behind."
        confirmLabel="Delete"
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirmDelete(false)}
      />
    </MenuPageShell>
  )
}