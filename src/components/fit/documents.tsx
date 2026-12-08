import { useRef, useState } from "react"
import { CheckCircle2, Download, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { errorMessage } from "@/lib/errors"
import { DOC_TYPES, DOC_TYPE_LABELS, MAX_DOC_BYTES, TRASH_DAYS, fileUrl, requiredDocs, trashExpiresAt, type DocType } from "@/lib/fit/documents"
import { formatDate } from "@/lib/fit/procedure"
import type { ProcedureKind } from "@/lib/fit/types"
import { todayIso } from "@/lib/period"
import { cn } from "@/lib/utils"
import { restoreFileFn, trashFileFn } from "@/server/fit-fns"
import type { FileView } from "@/server/fit-store"

/** 手続に書類を置く（/api/fit/procedures/<id>/files。種類と名前はヘッダーで送る） */
async function uploadDoc(procedureId: string, docType: DocType, file: File) {
  if (file.size > MAX_DOC_BYTES) throw new Error("ファイルは 100MB までです")
  const res = await fetch(`/api/fit/procedures/${procedureId}/files`, {
    method: "POST",
    headers: { "x-doc-type": docType, "x-file-name": encodeURIComponent(file.name) },
    body: file,
  })
  if (!res.ok) throw new Error((await res.text()) || "書類を置けませんでした")
}

const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)
const dateOf = (ms: number) => formatDate(todayIso(new Date(ms)))

/**
 * 手続の書類：申請に要る書類が届いたか（置くと「届いた」）と、置いた書類の版・ダウンロードの記録。
 * 書類は種類の印を押して置く（申請に要る書類と、ほかの書類の2列）。同じ種類を置き直すと新しい版になり、前の版も残る
 */
export function Documents({
  procedureId,
  kind,
  sharedOwnership,
  files,
  onChanged,
  want,
}: {
  procedureId: string
  kind: ProcedureKind
  sharedOwnership: boolean
  files: FileView[]
  onChanged: () => void
  /** 注意の「書類を置く」から来たときに目立たせる種類 */
  want?: DocType
}) {
  const input = useRef<HTMLInputElement>(null)
  // 押した印の種類（ファイルを選ぶ画面から戻ったときに使う）
  const docType = useRef<DocType>("other")
  const [uploading, setUploading] = useState(false)
  // 押したダウンロードを、読み直さずに回数と最後の日へ足す（記録はサーバーがダウンロードのときに残す）
  const [clicked, setClicked] = useState<Record<string, { n: number; at: number }>>({})
  const required = requiredDocs(kind, sharedOwnership)
  // ゴミ箱に入れたものは「届いた」にも一覧にも数えない（ゴミ箱の欄に出す）
  const live = files.filter((f) => !f.deletedAt && !f.purgedAt)
  const trashed = files.filter((f) => f.deletedAt && !f.purgedAt)
  const has = new Set(live.map((f) => f.docType))
  const byType = DOC_TYPES.map((t) => [t, files.filter((f) => f.docType === t && !f.deletedAt)] as const).filter(([, fs]) => fs.length > 0)

  async function trash(f: FileView) {
    try {
      await trashFileFn({ data: { id: f.id } })
      toast.success(`${f.name} をゴミ箱に入れました（${TRASH_DAYS}日のうちは戻せます）`, { action: { label: "戻す", onClick: () => void restore(f) } })
      onChanged()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function restore(f: FileView) {
    try {
      await restoreFileFn({ data: { id: f.id } })
      toast.success(`${f.name} を戻しました`)
      onChanged()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  function pick(t: DocType) {
    docType.current = t
    input.current?.click()
  }

  async function onFiles(list: FileList | null) {
    const chosen = [...(list ?? [])]
    if (input.current) input.current.value = ""
    if (chosen.length === 0) return
    setUploading(true)
    try {
      const t = docType.current
      for (const f of chosen) await uploadDoc(procedureId, t, f)
      toast.success(`${DOC_TYPE_LABELS[t]}を置きました`)
      onChanged()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid gap-3" data-testid="fit-documents">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        書類
        {uploading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="置いています" />}
        <span className="text-xs font-normal text-muted-foreground">種類を押してファイルを選ぶ</span>
      </h4>
      <input ref={input} type="file" multiple hidden onChange={(e) => void onFiles(e.target.files)} data-testid="doc-input" />
      <DocChips label="申請に要る書類" types={required} has={has} want={want} disabled={uploading} onPick={pick} testId="doc-checklist" />
      <DocChips label="ほかの書類" types={DOC_TYPES.filter((t) => !required.includes(t))} has={has} want={want} disabled={uploading} onPick={pick} testId="doc-others" />

      {byType.length > 0 && (
        <ul className="grid gap-1 text-sm" data-testid="doc-files">
          {byType.flatMap(([t, fs]) =>
            fs.map((f, i) => (
              <li key={f.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg px-2 py-1.5", i === 0 ? "bg-muted/40" : "text-muted-foreground")} data-testid="doc-file">
                <span className="w-36 text-xs">
                  {DOC_TYPE_LABELS[t]}
                  {fs.length > 1 && <span className="ml-1 num">第{f.version}版</span>}
                </span>
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-xs num">
                  {sizeText(f.size)}・{dateOf(f.createdAt)}
                </span>
                <DownloadCount downloads={f.downloads + (clicked[f.id]?.n ?? 0)} last={clicked[f.id]?.at ?? f.lastDownloadAt} />
                {f.purgedAt ? (
                  <span className="text-xs">保存期間が過ぎて消した</span>
                ) : (
                  <>
                    <Button render={<a href={fileUrl(f.id)} download />} nativeButton={false} variant="ghost" size="icon-sm" aria-label={`${f.name} をダウンロード`} onClick={() => setClicked((c) => ({ ...c, [f.id]: { n: (c[f.id]?.n ?? 0) + 1, at: Date.now() } }))}>
                      <Download />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`${f.name} をゴミ箱に入れる`} onClick={() => void trash(f)} data-testid="doc-trash">
                      <Trash2 />
                    </Button>
                  </>
                )}
              </li>
            )),
          )}
        </ul>
      )}

      {trashed.length > 0 && (
        <div className="grid gap-1 rounded-lg border border-dashed p-2" data-testid="doc-trashed">
          <p className="text-xs font-medium text-muted-foreground">ゴミ箱（{TRASH_DAYS}日たつと消えます）</p>
          <ul className="grid gap-1 text-sm">
            {trashed.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-3 text-muted-foreground" data-testid="doc-trashed-file">
                <span className="w-36 text-xs">{DOC_TYPE_LABELS[f.docType]}</span>
                <span className="min-w-0 flex-1 truncate line-through">{f.name}</span>
                <span className="text-xs num">{dateOf(trashExpiresAt(f.deletedAt!))} に消える</span>
                <Button variant="outline" size="sm" onClick={() => void restore(f)} data-testid="doc-restore">
                  <RotateCcw />
                  戻す
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** 書類の種類の印。届いた種類は緑と印、まだの種類は「＋」（押すとその種類でファイルを選ぶ） */
function DocChips({
  label,
  types,
  has,
  want,
  disabled,
  onPick,
  testId,
}: {
  label: string
  types: readonly DocType[]
  has: ReadonlySet<DocType>
  want?: DocType
  disabled: boolean
  onPick: (t: DocType) => void
  testId: string
}) {
  return (
    <div className="grid gap-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="flex flex-wrap gap-1.5" aria-label={label} data-testid={testId}>
        {types.map((t) => (
          <li key={t}>
            <button
              type="button"
              onClick={() => onPick(t)}
              disabled={disabled}
              className={cn(
                "flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-50",
                has.has(t) ? "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : "border-dashed text-foreground hover:border-solid hover:bg-muted",
                want === t && !has.has(t) && "ring-2 ring-ring",
              )}
              title={has.has(t) ? `${DOC_TYPE_LABELS[t]}：届いた（押すと新しい版を置く）` : `${DOC_TYPE_LABELS[t]}を置く`}
              data-testid="doc-check"
              data-type={t}
              data-done={has.has(t) ? "1" : "0"}
            >
              {has.has(t) ? <CheckCircle2 className="size-3.5" /> : <Plus className="size-3.5" />}
              {DOC_TYPE_LABELS[t]}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DownloadCount({ downloads, last }: { downloads: number; last: number | null }) {
  return (
    <span className="text-xs num" data-testid="doc-downloads">
      {downloads > 0 && last != null ? `${downloads}回ダウンロード（最後 ${dateOf(last)}）` : "未ダウンロード"}
    </span>
  )
}
