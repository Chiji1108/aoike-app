import { useRef, useState } from "react"
import { Loader2, Pencil, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { CaseFields, caseInput, caseValues, type CaseValues } from "@/components/fit/case-fields"
import { AlertText } from "@/components/fit/alert-text"
import { ChangeHistory } from "@/components/fit/change-history"
import { Defects } from "@/components/fit/defects"
import { Checks } from "@/components/fit/checks"
import { Documents } from "@/components/fit/documents"
import { EquipmentEditor } from "@/components/fit/equipment"
import { DateField, SelectField, optionsOf } from "@/components/fit/fields"
import { NextStepButton, Progress } from "@/components/fit/next-step"
import { ProcedureDialog } from "@/components/fit/procedure-dialog"
import { StatusBadge } from "@/components/fit/status-badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { FitCase, FitDefect, FitProcedure } from "@/db/fit-schema"
import { errorMessage } from "@/lib/errors"
import type { Alert } from "@/lib/fit/alerts"
import { alertFix, nextStep, progressSteps } from "@/lib/fit/next-step"
import { bookNumber, formatDate, formatYen, statusOf } from "@/lib/fit/procedure"
import type { Equipment } from "@/lib/fit/checks"
import { todayIso } from "@/lib/period"
import { APPROVAL_KINDS, CLOSE_REASON_LABELS, PROCEDURE_KIND_LABELS, SITE_ADDRESS_KIND_LABELS, type ProcedureKind } from "@/lib/fit/types"
import { cn } from "@/lib/utils"
import { addProcedureFn, updateCaseFn, type getCasePageFn } from "@/server/fit-fns"
import type { FileView } from "@/server/fit-store"

export type CasePage = NonNullable<Awaited<ReturnType<typeof getCasePageFn>>>

/** 案件を読み込んでいる間の枠（押したらすぐ出す。形は案件の枠と同じ） */
export function CasePanelLoading({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <aside className={cn("flex min-h-0 flex-col bg-background", className)} aria-label="案件" aria-busy="true" data-testid="fit-case-panel-loading">
      <header className="flex items-start gap-3 border-b px-5 pt-4 pb-3">
        <div className="grid min-w-0 flex-1 gap-2 py-1">
          <div className="h-6 w-48 animate-pulse rounded bg-muted" />
          <div className="h-4 w-64 animate-pulse rounded bg-muted" />
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="閉じる" title="閉じる" data-testid="fit-case-close">
          <X />
        </Button>
      </header>
      <div className="grid gap-4 p-4">
        <span className="sr-only">読み込んでいます</span>
        <div className="h-40 animate-pulse rounded-2xl bg-muted/60" />
        <div className="h-24 animate-pulse rounded-2xl bg-muted/60" />
      </div>
    </aside>
  )
}

/**
 * 案件の枠（表の右に出す。狭い画面では画面いっぱい）。上に顧客名と操作、下はタブで手続・案件と設備・変更の履歴。
 * 表を出したまま、何件も順に見て直せるように
 */
export function CasePanel({
  page,
  alertsOf,
  onClose,
  onChanged,
  className,
}: {
  page: CasePage | null
  /** 手続ごとの期限と注意（表と同じもの） */
  alertsOf: (procedureId: string) => readonly Alert[]
  onClose: () => void
  onChanged: () => void
  className?: string
}) {
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)

  return (
    <aside
      className={cn("flex min-h-0 flex-col bg-background", className)}
      aria-label="案件"
      data-testid="fit-case-panel"
      // 枠の中で Escape を押したら閉じる（入力中・ダイアログの Escape はそちらが先に使う。
      // ダイアログは開いても入力の位置を動かさないものがあるので、開いている間は枠を閉じない）
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return
        const t = e.target as HTMLElement
        if (t.closest("input, textarea, select, [role=dialog]") || document.querySelector("[role=dialog], [role=alertdialog]")) return
        onClose()
      }}
    >
      {!page ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground">
          この案件は見つかりません（消されたか、お試し用と本物のデータを切り替えたかもしれません）
          <Button variant="outline" size="sm" onClick={onClose}>
            閉じる
          </Button>
        </div>
      ) : (
        <>
          <header className="flex items-start gap-3 border-b px-5 pt-4 pb-3">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-semibold tracking-tight" data-testid="fit-case-name">
                {page.fitCase.name}
              </h2>
              <p className="mt-0.5 truncate text-sm text-muted-foreground num">
                {page.fitCase.commonId ? `共通ID ${page.fitCase.commonId}` : "共通ID まだ無し"}
                {page.fitCase.builder && `・${page.fitCase.builder}`}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="fit-case-edit">
              <Pencil />
              案件を直す
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="閉じる" title="閉じる（Esc）" data-testid="fit-case-close">
              <X />
            </Button>
          </header>
          <Tabs defaultValue="procedures" className="min-h-0 flex-1 gap-0">
            <TabsList variant="line" className="w-full shrink-0 justify-start border-b px-4">
              <TabsTrigger className="flex-none px-3" value="procedures">手続（{page.procedures.length}）</TabsTrigger>
              <TabsTrigger className="flex-none px-3" value="case" data-testid="fit-case-tab">
                案件・設備
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3" value="history" data-testid="fit-history-tab">
                変更の履歴
              </TabsTrigger>
            </TabsList>
            <TabsContent value="procedures" className="grid min-h-0 content-start gap-4 overflow-y-auto p-5">
              {page.procedures.map((p) => (
                <ProcedureCard
                  key={p.id}
                  procedure={p}
                  alerts={alertsOf(p.id)}
                  defects={page.defects.filter((d) => d.procedureId === p.id)}
                  files={page.files.filter((f) => f.procedureId === p.id)}
                  fitCase={page.fitCase}
                  equipment={page.equipment}
                  feeTables={page.feeTables}
                  onChanged={onChanged}
                />
              ))}
              <Button variant="outline" className="justify-self-start" onClick={() => setAdding(true)} data-testid="fit-add-procedure">
                <Plus />
                手続を足す
              </Button>
            </TabsContent>
            <TabsContent value="case" className="grid min-h-0 content-start gap-6 overflow-y-auto p-5">
              <CaseSummary fitCase={page.fitCase} />
              <EquipmentEditor key={JSON.stringify(page.equipment)} fitCase={page.fitCase} equipment={page.equipment} onChanged={onChanged} />
            </TabsContent>
            <TabsContent value="history" className="min-h-0 overflow-y-auto p-5">
              <ChangeHistory changes={page.changes} numbers={new Map(page.procedures.map((p) => [p.id, bookNumber(p.bookYear, p.seq)]))} />
            </TabsContent>
          </Tabs>
          {editing && <CaseDialog fitCase={page.fitCase} onClose={() => setEditing(false)} onSaved={onChanged} />}
          {adding && <AddProcedureDialog caseId={page.fitCase.id} onClose={() => setAdding(false)} onSaved={onChanged} />}
        </>
      )}
    </aside>
  )
}

function ProcedureCard({
  procedure: p,
  alerts,
  defects,
  files,
  fitCase,
  equipment,
  feeTables,
  onChanged,
}: {
  procedure: FitProcedure
  alerts: readonly Alert[]
  defects: FitDefect[]
  files: FileView[]
  fitCase: FitCase
  equipment: Equipment[]
  feeTables: CasePage["feeTables"]
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const status = statusOf(p, defects.filter((d) => !d.resolvedOn))
  const step = nextStep(p.kind, status)
  // 注意から、カードの中の書類・不備の欄へ動く
  const documentsRef = useRef<HTMLDivElement>(null)
  const defectsRef = useRef<HTMLDivElement>(null)
  const [wantDoc, setWantDoc] = useState<{ type: "approval_notice"; n: number }>()
  const scrollTo = (target: "documents" | "defects") => {
    // 書類へ動くのは認定通知書が無いときだけなので、種類も選んでおく
    if (target === "documents") setWantDoc((w) => ({ type: "approval_notice", n: (w?.n ?? 0) + 1 }))
    ;(target === "documents" ? documentsRef : defectsRef).current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }
  const today = todayIso()
  // 進み具合の印に出ない欄は、入っているものだけ並べる（認定通知書は認定のある手続なら、まだでも出す）
  const items = (
    [
      ["報酬額", formatYen(p.fee)],
      ["申請ID", p.applicationId],
      ["設備ID", p.facilityId],
      ["事業者ID", p.businessId],
      ["請求書番号", p.invoiceNumber],
      ["印鑑証明の発行日", formatDate(p.sealCertIssuedOn)],
      ...(APPROVAL_KINDS.has(p.kind) ? [["認定通知書", p.noticeSaved ? "保存済み" : "未保存"]] : []),
    ] as [string, string][]
  ).filter(([, value]) => value)
  return (
    <article className="grid gap-4 rounded-2xl border bg-card p-5" data-testid="fit-procedure">
      <header className="flex flex-wrap items-center gap-3">
        <span className="text-lg font-semibold num" data-testid="fit-procedure-number">
          {bookNumber(p.bookYear, p.seq)}
        </span>
        <span className="font-medium">{PROCEDURE_KIND_LABELS[p.kind]}</span>
        <StatusBadge status={status} />
        {p.closeReason && <span className="text-xs text-muted-foreground">{CLOSE_REASON_LABELS[p.closeReason]}</span>}
        {p.onHold && p.holdReason && <span className="text-xs text-amber-700 dark:text-amber-400">保留：{p.holdReason}</span>}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="fit-procedure-edit">
            <Pencil />
            直す
          </Button>
          {step && <NextStepButton key={status} procedure={p} step={step} onSaved={onChanged} />}
        </div>
      </header>
      {alerts.length > 0 && (
        <div className="grid gap-1.5 rounded-lg bg-amber-50 px-3 py-2 dark:bg-amber-950/40" data-testid="fit-procedure-alerts">
          {alerts.map((a, i) => {
            const fix = alertFix(a, today)
            return (
              <div key={i} className="flex items-start gap-2">
                <AlertText alert={a} className="flex-1" />
                {fix?.kind === "fields" && <NextStepButton procedure={p} step={fix.step} onSaved={onChanged} quiet testId="fit-alert-fix" />}
                {fix?.kind === "scroll" && (
                  <Button size="xs" variant="outline" onClick={() => scrollTo(fix.target)} data-testid="fit-alert-fix">
                    {fix.label}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      )}
      <Progress steps={progressSteps(p)} ended={!!p.closeReason} />
      {items.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          {items.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words num">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.note && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{p.note}</p>}
      <div ref={documentsRef} className="scroll-mt-4">
        <Documents procedureId={p.id} kind={p.kind} sharedOwnership={fitCase.sharedOwnership} files={files} onChanged={onChanged} want={wantDoc} />
      </div>
      {APPROVAL_KINDS.has(p.kind) && <Checks key={JSON.stringify(p.checks)} procedure={p} source={{ ...p, case: fitCase, equipment, docTypes: new Set(files.filter((f) => !f.deletedAt && !f.purgedAt).map((f) => f.docType)) }} onChanged={onChanged} />}
      <div ref={defectsRef} className="scroll-mt-4">
        <Defects procedureId={p.id} defects={defects} applied={!!p.appliedOn} onChanged={onChanged} />
      </div>
      {open && <ProcedureDialog procedure={p} feeTables={feeTables} open={open} onOpenChange={setOpen} onSaved={onChanged} />}
    </article>
  )
}

function CaseSummary({ fitCase: c }: { fitCase: FitCase }) {
  const items: [string, string][] = [
    ["フリガナ", c.kana],
    ["電話", c.phone],
    ["メール", c.email],
    ["現住所", [c.postalCode && `〒${c.postalCode}`, c.address].filter(Boolean).join(" ")],
    ["設置場所", [c.sitePostalCode && `〒${c.sitePostalCode}`, c.siteAddress, c.siteAddressKind && `（${SITE_ADDRESS_KIND_LABELS[c.siteAddressKind]}）`].filter(Boolean).join(" ")],
    ["発電出力", c.outputKw == null ? "" : `${c.outputKw} kW`],
    ["蓄電池など", c.hasBattery ? "あり" : "なし"],
    ["共有名義", c.sharedOwnership ? "共有（同意書が要る）" : "単独"],
  ]
  return (
    <section className="grid content-start gap-3 rounded-2xl border bg-card p-5 text-sm">
      <h3 className="font-semibold">顧客と設置場所</h3>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {c.note && <p className="whitespace-pre-wrap text-muted-foreground">{c.note}</p>}
    </section>
  )
}

function CaseDialog({ fitCase, onClose, onSaved }: { fitCase: FitCase; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<CaseValues>(() => caseValues(fitCase))
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof CaseValues>(key: K, value: CaseValues[K]) => setValues((v) => ({ ...v, [key]: value }))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await updateCaseFn({ data: { id: fitCase.id, fitCase: caseInput(values) } })
      toast.success("保存しました")
      onSaved()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-3xl" initialFocus={false}>
        <form onSubmit={save}>
          <DialogHeader className="border-b px-5 pt-5 pb-4">
            <DialogTitle className="text-lg">案件を直す</DialogTitle>
          </DialogHeader>
          <div className="px-5 py-5">
            <CaseFields values={values} set={set} />
          </div>
          <DialogFooter className="sticky bottom-0 z-10 m-0 rounded-none border-t bg-popover px-5 py-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              やめる
            </Button>
            <Button type="submit" disabled={saving} data-testid="fit-case-save">
              {saving && <Loader2 className="animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 同じ案件に手続を足す（変更届・取下げのあとの申請し直しなど）。番号は受付日の年で付く */
function AddProcedureDialog({ caseId, onClose, onSaved }: { caseId: string; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<ProcedureKind>("pre_change")
  const [receivedOn, setReceivedOn] = useState(todayIso)
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await addProcedureFn({ data: { caseId, kind, receivedOn } })
      toast.success("手続を足しました")
      onSaved()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>手続を足す</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">取下げになって申請し直すときも、新しい手続を足します（元の手続は「取下げ」で残す）。</p>
          <SelectField label="申請区分" value={kind} onChange={(v) => v && setKind(v)} options={optionsOf(PROCEDURE_KIND_LABELS)} testId="fit-add-kind" />
          <DateField label="申込書の受付日" value={receivedOn} onChange={(v) => v && setReceivedOn(v)} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              やめる
            </Button>
            <Button type="submit" disabled={saving} data-testid="fit-add-save">
              {saving && <Loader2 className="animate-spin" />}
              足す
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
