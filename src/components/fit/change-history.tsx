import { useState } from "react"
import { History } from "lucide-react"
import { Button } from "@/components/ui/button"
import { describeChange } from "@/lib/fit/history"
import type { ChangeTarget } from "@/lib/fit/types"

export type ChangeView = {
  id: string
  procedureId: string | null
  target: ChangeTarget
  field: string
  before: string | null
  after: string | null
  userName: string
  createdAt: number
}

const FIRST = 10

const timeText = (ms: number) => new Date(ms).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })

/** 案件の変更の履歴（新しい順。最初は10件、残りは「すべて見る」で） */
export function ChangeHistory({ changes, numbers }: { changes: ChangeView[]; numbers: ReadonlyMap<string, string> }) {
  const [all, setAll] = useState(false)
  const shown = all ? changes : changes.slice(0, FIRST)
  return (
    <section className="grid content-start gap-3 rounded-2xl border bg-card p-5 text-sm" data-testid="fit-history">
      <h2 className="flex items-center gap-1.5 font-semibold">
        <History className="size-4" />
        変更の履歴
      </h2>
      {changes.length === 0 ? (
        <p className="text-muted-foreground">まだありません。</p>
      ) : (
        <ol className="grid gap-2.5">
          {shown.map((c) => {
            const line = describeChange(c)
            const number = c.procedureId ? numbers.get(c.procedureId) : undefined
            return (
              <li key={c.id} className="grid gap-0.5" data-testid="fit-history-item">
                <span className="text-xs text-muted-foreground num">
                  {timeText(c.createdAt)}・{c.userName}
                  {number && `・${number}`}
                </span>
                <span>
                  <span className="font-medium">{line.what}</span>
                  {line.before !== null && line.after !== null ? (
                    <span className="break-words">
                      ：<span className="text-muted-foreground line-through decoration-muted-foreground/50">{line.before}</span> → {line.after}
                    </span>
                  ) : (
                    <span className="break-words">：{line.after ?? line.before}</span>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
      )}
      {changes.length > FIRST && (
        <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setAll((v) => !v)}>
          {all ? "最初の10件だけ" : `すべて見る（${changes.length}件）`}
        </Button>
      )}
    </section>
  )
}
