import { useState } from "react"
import { ArrowRight, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { FitProcedure } from "@/db/fit-schema"
import { errorMessage } from "@/lib/errors"
import type { NextStep, ProgressStep, StepField, StepFieldKey } from "@/lib/fit/next-step"
import { bookNumber, formatDate } from "@/lib/fit/procedure"
import { todayIso } from "@/lib/period"
import { cn } from "@/lib/utils"
import { updateProcedureFn } from "@/server/fit-fns"
import { DateField, TextField } from "./fields"

/** 手続の進み具合を横一列に（済んだ段階に印と日付、次の段階を強める。取下げ・中止で終わったものは次を出さない） */
export function Progress({ steps, ended }: { steps: readonly ProgressStep[]; ended: boolean }) {
  const next = ended ? -1 : steps.findIndex((s) => !s.on)
  return (
    <ol className="grid grid-cols-7 gap-1 text-center text-[11px] leading-tight" aria-label="進み具合" data-testid="fit-procedure-progress">
      {steps.map((s, i) => (
        <li key={s.label} className="grid justify-items-center gap-1" aria-current={i === next ? "step" : undefined} data-done={s.on ? "1" : undefined}>
          <span className={cn("h-1.5 w-full rounded-full", s.on ? "bg-primary" : i === next ? "bg-primary/30" : "bg-muted")} aria-hidden />
          <span className={cn(s.on ? "font-medium text-foreground" : i === next ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
          <span className="text-muted-foreground num" title={s.on ? formatDate(s.on) : undefined}>
            {s.on ? formatDate(s.on).slice(5) : i === next ? "次" : ""}
          </span>
          <span className="sr-only">{s.on ? `済み ${formatDate(s.on)}` : "まだ"}</span>
        </li>
      ))}
    </ol>
  )
}

type Values = Partial<Record<StepFieldKey, string>>

/** 次にやることのボタンと、その段階の欄だけの画面 */
export function NextStepButton({
  procedure,
  step,
  onSaved,
  quiet,
  testId = "fit-next-step",
}: {
  procedure: FitProcedure
  step: NextStep
  onSaved: () => void
  /** 注意の横に出す小さなボタン */
  quiet?: boolean
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size={quiet ? "xs" : "sm"} variant={quiet ? "outline" : "default"} onClick={() => setOpen(true)} data-testid={testId}>
        {step.action}
        {!quiet && <ArrowRight />}
      </Button>
      {open && <NextStepDialog procedure={procedure} step={step} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  )
}

function NextStepDialog({ procedure, step, onClose, onSaved }: { procedure: FitProcedure; step: NextStep; onClose: () => void; onSaved: () => void }) {
  const fields: StepField[] = [step.main, ...step.more]
  const [values, setValues] = useState<Values>(() => Object.fromEntries(fields.map((f) => [f.key, f === step.main && (step.fresh || !procedure[f.key]) ? todayIso() : (procedure[f.key] ?? "")])))
  const [saving, setSaving] = useState(false)
  const set = (key: StepFieldKey, value: string) => setValues((v) => ({ ...v, [key]: value }))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    // 日付の空は「まだ」、文字の欄は空のまま送る（どちらも変わっていなければ送らない）
    const patch = Object.fromEntries(
      fields.flatMap((f) => {
        const raw = (values[f.key] ?? "").trim()
        const value = f.type === "date" ? raw || null : raw
        return value === (procedure[f.key] ?? (f.type === "date" ? null : "")) ? [] : [[f.key, value]]
      }),
    )
    if (Object.keys(patch).length === 0) return onClose()
    setSaving(true)
    try {
      await updateProcedureFn({ data: { id: procedure.id, patch } })
      toast.success(`「${step.action}」を入れました`)
      onSaved()
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <form onSubmit={save}>
          <DialogHeader className="border-b px-5 pt-5 pb-4">
            <DialogTitle className="text-lg">{step.action}</DialogTitle>
            <DialogDescription>
              <span className="num">{bookNumber(procedure.bookYear, procedure.seq)}</span>。ほかの欄は「直す」で入れられます。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 px-5 py-5">
            {fields.map((f) =>
              f.type === "date" ? (
                <DateField key={f.key} label={f.label} value={values[f.key] ?? ""} onChange={(v) => set(f.key, v)} required={f === step.main} hint={f.hint} testId={`next-${f.key}`} />
              ) : (
                <TextField key={f.key} label={f.label} value={values[f.key] ?? ""} onChange={(v) => set(f.key, v)} hint={f.hint} testId={`next-${f.key}`} />
              ),
            )}
          </div>
          <DialogFooter className="m-0 rounded-none border-t px-5 py-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              やめる
            </Button>
            <Button type="submit" disabled={saving} data-testid="next-save">
              {saving && <Loader2 className="animate-spin" />}
              入れる
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
