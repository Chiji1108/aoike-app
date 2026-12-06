import { CircleHelp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/**
 * 表が主役の画面の部品。AppShell の fill と使い、上に1行のツールバー（と絞り込みのタブ）、その下を表（EditableGrid）にする
 */

/** 表の上の1行（題・探す・絞り込み・件数・メニュー）。狭い画面では折り返す */
export function GridToolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex shrink-0 flex-wrap items-center gap-2 border-b bg-background px-4 py-2 sm:px-6", className)}>{children}</div>
}

/** ツールバーの題 */
export function GridTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mr-2 text-base font-semibold tracking-tight whitespace-nowrap">{children}</h1>
}

/** 使い方（「？」を押したときだけ出す） */
export function GridHelp({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label="使い方" title="使い方" data-testid={testId} />}>
        <CircleHelp />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 text-xs leading-relaxed">
        {children}
      </PopoverContent>
    </Popover>
  )
}

/** 絞り込みのタブ（件数つき）。押すとその絞り込みにする */
export function ViewTabs<V extends string>({
  views,
  labels,
  counts,
  value,
  onChange,
  testId,
}: {
  views: readonly V[]
  labels: Record<V, string>
  counts: Record<V, number>
  value: V
  onChange: (view: V) => void
  testId?: string
}) {
  return (
    <div className="flex shrink-0 gap-1 overflow-x-auto border-b bg-background px-4 sm:px-6" role="group" aria-label="絞り込み" data-testid={testId}>
      {views.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={cn(
            "-mb-px flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-sm whitespace-nowrap transition-colors",
            v === value ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
          data-view={v}
        >
          {labels[v]}
          <span className={cn("rounded-full px-1.5 text-xs num", v === value ? "bg-foreground text-background" : "bg-muted")}>{counts[v]}</span>
        </button>
      ))}
    </div>
  )
}

/** 表の代わりに出す、空のときの知らせ（表と同じく残りの高さいっぱい） */
export function GridEmpty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand [&_svg]:size-6">{icon}</span>
      <p className="mt-4 font-medium">{title}</p>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}
