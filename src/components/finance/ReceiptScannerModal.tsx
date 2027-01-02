import { useMemo, useState, type DragEvent } from 'react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useFinance } from '@/contexts/FinanceContext'
import { formatCurrencyFromMinor, toMinorUnits } from '@/lib/currency'
import { formatReadableDate, toLocalISODate } from '@/lib/date-utils'
import { findPossibleDuplicateExpenses, PAYMENT_METHODS } from '@/lib/finance-engine'
import { linkReceiptToExpense, uploadReceiptAttachment } from '@/lib/finance-repository'
import type { OcrExtractedTransaction, PaymentMethod } from '@/types/finance'
import type { CurrencyCode } from '@/types/savings'

interface ReceiptScannerModalProps {
  open: boolean
  onClose: () => void
}

interface QueuedScan {
  id: string
  file: File
  previewUrl: string
  status: 'ready' | 'scanning' | 'extracted' | 'error'
  provider: string | null
  error: string | null
  aiNotConfigured?: boolean
  receiptRecordId: string | null
  drafts: Array<
    OcrExtractedTransaction & {
      draftId: string
      saved: boolean
      ignoreDuplicate: boolean
    }
  >
}

const MAX_FILE_BYTES = 8 * 1024 * 1024
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const commaIdx = result.indexOf(',')
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result)
    }
    reader.onerror = () => reject(new Error('Could not read file.'))
    reader.readAsDataURL(file)
  })
}

export function ReceiptScannerModal({ open, onClose }: ReceiptScannerModalProps) {
  const { userId, session } = useAuth()
  const { categories, expenses, receipts, preferences, addExpense, removeReceipt } = useFinance()

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories]
  )

  const [tab, setTab] = useState<'scan' | 'history'>('scan')
  const [queue, setQueue] = useState<QueuedScan[]>([])
  const [activeScanId, setActiveScanId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null)
  const [globalError, setGlobalError] = useState<string | null>(null)

  const activeScan = queue.find((q) => q.id === activeScanId) ?? queue[0] ?? null

  const createEmptyDraft = (): QueuedScan['drafts'][number] => ({
    draftId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Scanned Expense',
    merchant: '',
    amount: null,
    currency: preferences.defaultCurrency,
    date: toLocalISODate(),
    time: null,
    category: expenseCategories[0]?.name ?? 'Other',
    paymentMethod: null,
    taxAmount: null,
    referenceId: null,
    notes: null,
    items: [],
    confidence: 0,
    uncertainFields: ['merchant', 'amount', 'date'],
    saved: false,
    ignoreDuplicate: false,
  })

  const scanOneItem = async (itemId: string, file: File) => {
    setQueue((prev) =>
      prev.map((q) => (q.id === itemId ? { ...q, status: 'scanning', error: null } : q))
    )

    try {
      const base64 = await fileToBase64(file)
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`
      }

      const resp = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
        }),
      })

      const data = (await resp.json().catch(() => ({}))) as {
        errorCode?: string
        error?: string
        provider?: string
        transactions?: OcrExtractedTransaction[]
      }

      if (!resp.ok) {
        const isUnconfigured = data.errorCode === 'AI_NOT_CONFIGURED' || resp.status === 503
        const uploaded = await uploadReceiptAttachment(
          userId,
          file,
          'failed',
          null,
          null,
          null
        ).catch(() => null)

        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                  ...q,
                  status: 'error',
                  aiNotConfigured: isUnconfigured,
                  error:
                    data.error ??
                    'Receipt OCR service returned an error. You can retry or enter details manually.',
                  receiptRecordId: uploaded?.id ?? null,
                  drafts: q.drafts.length > 0 ? q.drafts : [createEmptyDraft()],
                }
              : q
          )
        )
        return
      }

      const extracted = Array.isArray(data.transactions) && data.transactions.length > 0
        ? data.transactions
        : [createEmptyDraft()]

      const avgConf =
        extracted.reduce((acc, t) => acc + (typeof t.confidence === 'number' ? t.confidence : 0), 0) /
        extracted.length

      const uploaded = await uploadReceiptAttachment(
        userId,
        file,
        'extracted',
        data.provider ?? 'vision',
        extracted,
        avgConf
      ).catch(() => null)

      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? {
                ...q,
                status: 'extracted',
                provider: data.provider ?? 'vision',
                error: null,
                receiptRecordId: uploaded?.id ?? null,
                drafts: extracted.map((t, idx) => ({
                  ...t,
                  draftId: `${itemId}-d${idx}`,
                  title: t.title || t.merchant || 'Scanned Expense',
                  merchant: t.merchant || '',
                  date: t.date || toLocalISODate(),
                  currency: (t.currency as CurrencyCode) || preferences.defaultCurrency,
                  category:
                    expenseCategories.some((c) => c.name === t.category)
                      ? t.category
                      : 'Other',
                  uncertainFields: Array.isArray(t.uncertainFields) ? t.uncertainFields : [],
                  items: Array.isArray(t.items) ? t.items : [],
                  saved: false,
                  ignoreDuplicate: false,
                })),
              }
            : q
        )
      )
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? {
                ...q,
                status: 'error',
                error: err instanceof Error ? err.message : 'Network error during scan.',
                drafts: q.drafts.length > 0 ? q.drafts : [createEmptyDraft()],
              }
            : q
        )
      )
    }
  }

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    setGlobalError(null)
    const added: QueuedScan[] = []

    for (const file of Array.from(fileList)) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setGlobalError(`Unsupported file "${file.name}". Upload JPEG, PNG, WEBP, or HEIC images.`)
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        setGlobalError(`"${file.name}" exceeds 8 MB. Please upload a smaller image.`)
        continue
      }
      const id = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      added.push({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'ready',
        provider: null,
        error: null,
        receiptRecordId: null,
        drafts: [],
      })
    }

    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added])
      setActiveScanId(added[0]!.id)
      setTab('scan')
      for (const item of added) {
        void scanOneItem(item.id, item.file)
      }
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    handleFilesSelected(e.dataTransfer.files)
  }

  const updateDraft = (
    scanId: string,
    draftId: string,
    patch: Partial<QueuedScan['drafts'][number]>
  ) => {
    setQueue((prev) =>
      prev.map((q) =>
        q.id === scanId
          ? {
              ...q,
              drafts: q.drafts.map((d) => (d.draftId === draftId ? { ...d, ...patch } : d)),
            }
          : q
      )
    )
  }

  const handleConfirmSaveDraft = async (scan: QueuedScan, draft: QueuedScan['drafts'][number]) => {
    setGlobalError(null)
    const amt = Number(draft.amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      setGlobalError('Enter a valid amount greater than 0 before saving.')
      return
    }
    if (!draft.date) {
      setGlobalError('Enter a valid transaction date.')
      return
    }

    const dupes = findPossibleDuplicateExpenses(
      {
        merchant: draft.merchant || draft.title,
        amountMinor: toMinorUnits(amt),
        expenseDate: draft.date,
        transactionRef: draft.referenceId,
      },
      expenses
    )
    if (dupes.length > 0 && !draft.ignoreDuplicate) {
      setGlobalError(
        `Possible duplicate detected (${dupes[0]?.title} on ${dupes[0]?.expenseDate}). Tick "Confirm not a duplicate" to save.`
      )
      return
    }

    setSavingDraftId(draft.draftId)
    try {
      const cat = expenseCategories.find((c) => c.name === draft.category)
      const noteParts = [draft.notes]
      if (draft.taxAmount && draft.taxAmount > 0) {
        noteParts.push(`Tax/GST: ${draft.taxAmount}`)
      }
      if (draft.items.length > 0) {
        noteParts.push(`Items: ${draft.items.map((i) => i.name).slice(0, 6).join(', ')}`)
      }

      const created = await addExpense({
        title: (draft.title || draft.merchant || 'Scanned Receipt').trim(),
        merchant: (draft.merchant || draft.title || '').trim(),
        amount: amt,
        currency: draft.currency || preferences.defaultCurrency,
        expenseDate: draft.date,
        expenseTime: draft.time,
        categoryId: cat?.id ?? null,
        categoryName: draft.category || 'Other',
        paymentMethod: draft.paymentMethod ?? 'UPI',
        notes: noteParts.filter(Boolean).join(' · ') || null,
        transactionRef: draft.referenceId,
        receiptAttachmentId: scan.receiptRecordId,
        source: 'receipt_scan',
      })

      if (scan.receiptRecordId) {
        await linkReceiptToExpense(userId, scan.receiptRecordId, created.id)
      }

      updateDraft(scan.id, draft.draftId, { saved: true })
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save scanned expense.')
    } finally {
      setSavingDraftId(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Receipt & Screenshot Scanner"
      subtitle="Upload bills, invoices, or UPI screenshots. Review and confirm extracted details before saving."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              onClick={() => setTab('scan')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'scan'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              Scan Receipts ({queue.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'history'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              Scan History ({receipts.length})
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] text-[var(--ink-muted)]">
            Screenshots are treated as user-provided data until verified.
          </span>
        </div>

        {tab === 'scan' ? (
          <>
            {/* Upload Dropzone + Mobile Camera */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                dragOver
                  ? 'border-[var(--emerald)] bg-[var(--emerald-soft)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]'
              }`}
            >
              <UploadCloud className="mx-auto h-8 w-8 text-[var(--emerald)]" />
              <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                Drop receipt photos or UPI screenshots here
              </p>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Supports multiple JPEG, PNG, WEBP, or HEIC images (max 8 MB each)
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <label className="sw-btn-primary text-xs cursor-pointer">
                  <FileImage className="h-4 w-4" />
                  Choose Images
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/heic"
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                </label>
                <label className="sw-btn-secondary text-xs cursor-pointer">
                  <Camera className="h-4 w-4 text-[var(--emerald)]" />
                  Take Photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                </label>
              </div>
            </div>

            {/* Multi-Image Queue Thumbnails */}
            {queue.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {queue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveScanId(item.id)}
                    className={`relative shrink-0 flex items-center gap-2 rounded-xl border p-1.5 pr-3 text-left transition-colors ${
                      activeScan?.id === item.id
                        ? 'border-[var(--emerald)] bg-[var(--emerald-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-10 w-10 rounded-lg object-cover"
                    />
                    <div className="max-w-[130px]">
                      <div className="text-[11px] font-semibold text-[var(--ink)] truncate">
                        {item.file.name}
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)] capitalize">
                        {item.status === 'scanning' ? 'Scanning...' : item.status}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {globalError && (
              <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
                {globalError}
              </div>
            )}

            {/* Active Receipt Review */}
            {activeScan && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
                {/* Preview Column */}
                <div className="lg:col-span-5 space-y-2">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-2">
                    <img
                      src={activeScan.previewUrl}
                      alt={activeScan.file.name}
                      className="w-full max-h-80 object-contain rounded-lg"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-muted)] truncate">{activeScan.file.name}</span>
                    <button
                      type="button"
                      onClick={() => void scanOneItem(activeScan.id, activeScan.file)}
                      disabled={activeScan.status === 'scanning'}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--emerald)] hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Re-scan
                    </button>
                  </div>
                </div>

                {/* Extracted Verification Column */}
                <div className="lg:col-span-7 space-y-3">
                  {activeScan.status === 'scanning' && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-8 text-center space-y-2">
                      <Loader2 className="mx-auto h-7 w-7 animate-spin text-[var(--emerald)]" />
                      <div className="text-sm font-semibold text-[var(--ink)]">
                        Reading receipt with AI Vision...
                      </div>
                      <p className="text-xs text-[var(--ink-muted)]">
                        Extracting merchant, amount, date, category, tax, and line items.
                      </p>
                    </div>
                  )}

                  {activeScan.status === 'error' && activeScan.error && (
                    <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-[var(--warning)]">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        {activeScan.aiNotConfigured
                          ? 'Server AI Key Needed for Auto-Extraction'
                          : 'Extraction Needs Manual Review'}
                      </div>
                      <p className="text-[var(--ink-secondary)] leading-relaxed">
                        {activeScan.error}
                      </p>
                      <p className="text-[var(--ink-muted)]">
                        You can still verify and save the expense manually below using your receipt
                        preview.
                      </p>
                    </div>
                  )}

                  {activeScan.status !== 'scanning' &&
                    activeScan.drafts.map((draft, idx) => {
                      const dupes =
                        draft.amount && draft.date
                          ? findPossibleDuplicateExpenses(
                              {
                                merchant: draft.merchant || draft.title,
                                amountMinor: toMinorUnits(Number(draft.amount) || 0),
                                expenseDate: draft.date,
                                transactionRef: draft.referenceId,
                              },
                              expenses
                            )
                          : []

                      return (
                        <div
                          key={draft.draftId}
                          className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ScanLine className="h-4 w-4 text-[var(--emerald)]" />
                              <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink)]">
                                {activeScan.drafts.length > 1
                                  ? `Transaction ${idx + 1} of ${activeScan.drafts.length}`
                                  : 'Verify Extracted Expense'}
                              </span>
                            </div>
                            {draft.confidence > 0 && (
                              <span className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-mono-num text-[var(--ink-muted)]">
                                Confidence {Math.round(draft.confidence * 100)}%
                              </span>
                            )}
                          </div>

                          {draft.uncertainFields.length > 0 && (
                            <div className="text-[11px] text-[var(--warning)]">
                              Please verify uncertain fields:{' '}
                              <strong>{draft.uncertainFields.join(', ')}</strong>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Merchant / Shop
                              </label>
                              <input
                                type="text"
                                value={draft.merchant}
                                disabled={draft.saved}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    merchant: e.target.value,
                                    title: e.target.value || draft.title,
                                  })
                                }
                                placeholder="e.g. Reliance Smart"
                                className="sw-input py-1.5 text-xs bg-[var(--bg-elevated)]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Total Amount ({draft.currency})
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                disabled={draft.saved}
                                value={draft.amount ?? ''}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    amount: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                placeholder="0.00"
                                className="sw-input py-1.5 text-xs font-mono-num bg-[var(--bg-elevated)]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Date
                              </label>
                              <input
                                type="date"
                                disabled={draft.saved}
                                value={draft.date ?? ''}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    date: e.target.value,
                                  })
                                }
                                className="sw-input py-1.5 text-xs font-mono-num bg-[var(--bg-elevated)]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Category
                              </label>
                              <select
                                disabled={draft.saved}
                                value={draft.category}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    category: e.target.value,
                                  })
                                }
                                className="sw-input py-1.5 text-xs bg-[var(--bg-elevated)]"
                              >
                                {expenseCategories.map((c) => (
                                  <option key={c.id} value={c.name}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Payment Method
                              </label>
                              <select
                                disabled={draft.saved}
                                value={draft.paymentMethod ?? 'UPI'}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    paymentMethod: e.target.value as PaymentMethod,
                                  })
                                }
                                className="sw-input py-1.5 text-xs bg-[var(--bg-elevated)]"
                              >
                                {PAYMENT_METHODS.map((pm) => (
                                  <option key={pm} value={pm}>
                                    {pm}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                                Reference / Invoice ID
                              </label>
                              <input
                                type="text"
                                disabled={draft.saved}
                                value={draft.referenceId ?? ''}
                                onChange={(e) =>
                                  updateDraft(activeScan.id, draft.draftId, {
                                    referenceId: e.target.value || null,
                                  })
                                }
                                placeholder="UTR / Bill #"
                                className="sw-input py-1.5 text-xs font-mono-num bg-[var(--bg-elevated)]"
                              />
                            </div>
                          </div>

                          {draft.items.length > 0 && (
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-2.5 text-[11px]">
                              <div className="font-semibold text-[var(--ink-muted)] mb-1">
                                Extracted Items ({draft.items.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {draft.items.slice(0, 8).map((it, i) => (
                                  <span
                                    key={i}
                                    className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--ink-secondary)]"
                                  >
                                    {it.name}
                                    {it.price ? ` (${it.price})` : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {dupes.length > 0 && !draft.saved && (
                            <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-2.5 text-xs space-y-1">
                              <div className="flex items-center gap-1.5 font-semibold text-[var(--warning)]">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Possible duplicate of {dupes[0]?.title} (
                                {formatCurrencyFromMinor(dupes[0]!.amountMinor, dupes[0]!.currency)})
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer text-[var(--ink)]">
                                <input
                                  type="checkbox"
                                  checked={draft.ignoreDuplicate}
                                  onChange={(e) =>
                                    updateDraft(activeScan.id, draft.draftId, {
                                      ignoreDuplicate: e.target.checked,
                                    })
                                  }
                                  className="accent-emerald-500 h-3.5 w-3.5"
                                />
                                Confirm not a duplicate
                              </label>
                            </div>
                          )}

                          <div className="flex justify-end">
                            {draft.saved ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--emerald)]">
                                <CheckCircle2 className="h-4 w-4" />
                                Saved to Expenses
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={savingDraftId === draft.draftId}
                                onClick={() => void handleConfirmSaveDraft(activeScan, draft)}
                                className="sw-btn-primary py-2 text-xs"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {savingDraftId === draft.draftId
                                  ? 'Saving...'
                                  : 'Confirm & Save Expense'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Scan History Tab */
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {receipts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--ink-muted)]">
                No scanned receipts yet. Upload a receipt or UPI screenshot to get started.
              </div>
            ) : (
              receipts.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--ink)] truncate">{rec.fileName}</div>
                    <div className="mt-0.5 text-[var(--ink-muted)]">
                      {formatReadableDate(rec.createdAt.slice(0, 10))} ·{' '}
                      <span className="capitalize">{rec.ocrStatus}</span>
                      {rec.ocrProvider ? ` · ${rec.ocrProvider}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeReceipt(rec.id, rec.storagePath)}
                    aria-label="Delete receipt"
                    className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
