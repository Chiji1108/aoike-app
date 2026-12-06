import { Link, useLocation } from "@tanstack/react-router"
import { Archive, BookOpen, CircleAlert, CircleCheck, FileUp, Layers, MapPin, Plus, ReceiptText, Settings, Timer, Wallet, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DEFAULT_FIT_VIEW, FIT_VIEWS, FIT_VIEW_HINTS, FIT_VIEW_LABELS, type FitView } from "@/lib/fit/views"
import { cn } from "@/lib/utils"

/**
 * 事務所の FIT の画面の左のメニュー。いちばん上に「申込を受け付ける」、次に案件の表の見方（件数つき）、
 * その下に週や月に一度出すもの（週次の案件表・請求・事件簿）、いちばん下に設定。狭い画面では上に横並び（FitMobileNav）
 */

const VIEW_ICONS: Record<FitView, LucideIcon> = {
  todo: CircleAlert,
  open: Timer,
  billing: Wallet,
  address: MapPin,
  done: CircleCheck,
  all: Layers,
}

type PagePath = "/fit/weekly" | "/fit/billing" | "/fit/book" | "/fit/settings" | "/fit/retention"
const OUTPUTS: { to: PagePath; label: string; icon: LucideIcon }[] = [
  { to: "/fit/weekly", label: "週次の案件表", icon: FileUp },
  { to: "/fit/billing", label: "請求", icon: ReceiptText },
  { to: "/fit/book", label: "事件簿", icon: BookOpen },
]
const SETTINGS: { to: PagePath; label: string; icon: LucideIcon; testId: string }[] = [
  { to: "/fit/settings", label: "設定", icon: Settings, testId: "menu-fit-settings" },
  { to: "/fit/retention", label: "書類の保存期間", icon: Archive, testId: "menu-fit-retention" },
]

const item = "flex h-8 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
const active = "bg-secondary font-medium text-foreground"

/** いま開いている見方（案件の表のページでなければ null） */
function useCurrentView(): FitView | null {
  const location = useLocation()
  if (location.pathname !== "/fit" && location.pathname !== "/fit/") return null
  const view = (location.search as { view?: string }).view
  return (FIT_VIEWS as readonly string[]).includes(view ?? "") ? (view as FitView) : DEFAULT_FIT_VIEW
}

const viewSearch = (view: FitView) => ({ view: view === DEFAULT_FIT_VIEW ? undefined : view })

export function FitSidebar({ counts }: { counts: Record<FitView, number> }) {
  const current = useCurrentView()
  return (
    <nav className="no-print hidden w-56 shrink-0 flex-col gap-6 overflow-y-auto border-r bg-muted/30 px-3 py-4 md:flex" aria-label="FIT 申請のメニュー" data-testid="fit-sidebar">
      <Button render={<Link to="/fit/new" />} nativeButton={false} className="w-full justify-start" data-testid="fit-new">
        <Plus />
        申込を受け付ける
      </Button>

      <div className="grid gap-0.5">
        <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">案件</p>
        {FIT_VIEWS.map((v) => {
          const Icon = VIEW_ICONS[v]
          return (
            <Link key={v} to="/fit" search={viewSearch(v)} title={FIT_VIEW_HINTS[v]} className={cn(item, current === v && active)} data-testid={`fit-view-${v}`}>
              <Icon className={cn("size-4", v === "todo" && counts.todo > 0 && "text-amber-600 dark:text-amber-400")} />
              <span className="flex-1 truncate">{FIT_VIEW_LABELS[v]}</span>
              <span className={cn("text-xs num", v === "todo" && counts.todo > 0 ? "rounded-full bg-amber-100 px-1.5 font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "text-muted-foreground")} data-testid={`fit-view-count-${v}`}>
                {counts[v]}
              </span>
            </Link>
          )
        })}
      </div>

      <div className="grid gap-0.5">
        <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">出すもの</p>
        {OUTPUTS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={item} activeProps={{ className: active }}>
            <Icon className="size-4" />
            {label}
          </Link>
        ))}
      </div>

      <div className="mt-auto grid gap-0.5 border-t pt-3">
        {SETTINGS.map(({ to, label, icon: Icon, testId }) => (
          <Link key={to} to={to} className={item} activeProps={{ className: active }} data-testid={testId}>
            <Icon className="size-4" />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  )
}

/** 狭い画面のメニュー（見方と出すものを横に並べ、横にスクロール） */
export function FitMobileNav({ counts }: { counts: Record<FitView, number> }) {
  const current = useCurrentView()
  const chip = "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap text-muted-foreground"
  return (
    <nav className="no-print flex shrink-0 gap-2 overflow-x-auto border-b px-4 py-2 md:hidden" aria-label="FIT 申請のメニュー">
      <Link to="/fit/new" className={cn(chip, "border-primary bg-primary text-primary-foreground")}>
        <Plus className="size-4" />
        受付
      </Link>
      {FIT_VIEWS.map((v) => (
        <Link key={v} to="/fit" search={viewSearch(v)} className={cn(chip, current === v && "border-foreground font-medium text-foreground")}>
          {FIT_VIEW_LABELS[v]}
          <span className="text-xs num">{counts[v]}</span>
        </Link>
      ))}
      {[...OUTPUTS, ...SETTINGS].map(({ to, label }) => (
        <Link key={to} to={to} className={chip} activeProps={{ className: "border-foreground font-medium text-foreground" }}>
          {label}
        </Link>
      ))}
    </nav>
  )
}

/** 表でないページ（週次・請求・事件簿・設定など）の本文。右側の中でスクロールする */
export function FitPage({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
      <div className={cn("mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6 sm:pt-8", className)}>{children}</div>
    </div>
  )
}
