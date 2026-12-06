import { useEffect, useState } from "react"
import { Link, useLocation } from "@tanstack/react-router"
import { Archive, BookOpen, CircleAlert, CircleCheck, ExternalLink, Eye, FileUp, Layers, MapPin, PanelLeftClose, PanelLeftOpen, Plus, ReceiptText, Settings, Timer, Wallet, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useStoredState } from "@/lib/use-stored-state"
import { DEFAULT_FIT_VIEW, FIT_VIEWS, FIT_VIEW_HINTS, FIT_VIEW_LABELS, type FitView } from "@/lib/fit/views"
import { cn } from "@/lib/utils"

/**
 * 事務所の FIT の画面の左のメニュー。いちばん上に「申込を受け付ける」、次に案件の表の見方（件数つき）、
 * その下に週や月に一度出すもの（週次の案件表・請求・事件簿）と SHARP 様の画面（別のタブで開く）、いちばん下に設定。狭い画面では上に横並び（FitMobileNav）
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
/** SHARP 様の案件表（/sharp）。見え方を FIT の画面と見比べられるよう別のタブで開く（/sharp からは FIT に戻るリンクが無いため） */
const SHARP_VIEW = { href: "/sharp", label: "SHARP 様の画面", title: "SHARP 様からの見え方を、別のタブで開きます" }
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

/** この幅より狭い画面で案件の枠を開いたら、メニューを自動でアイコンだけにする（表の幅を残すため） */
const AUTO_COLLAPSE_QUERY = "(max-width: 1599px)"

/** 画面がメディアクエリに合うか（サーバーで描くときと、描いたすぐあとは false） */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(query)
    setMatches(mq.matches)
    const onChange = () => setMatches(mq.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [query])
  return matches
}

/**
 * メニューをたたむか。たたむ・広げるは端末ごとに覚える。覚えたのが「広げる」でも、狭い画面で案件の枠を開いている間は自動でたたむ
 * （そのときに広げるボタンを押したら、枠を閉じるまで広げたまま）
 */
function useSidebarCollapsed() {
  const [stored, setStored] = useStoredState<boolean>("fit-sidebar-collapsed", false)
  const caseOpen = !!(useLocation().search as { case?: string }).case
  const narrow = useMediaQuery(AUTO_COLLAPSE_QUERY)
  const auto = caseOpen && narrow
  const [keepOpen, setKeepOpen] = useState(false)
  useEffect(() => {
    if (!auto) setKeepOpen(false)
  }, [auto])
  const collapsed = stored || (auto && !keepOpen)
  const toggle = () => {
    if (collapsed) {
      setStored(false)
      if (auto) setKeepOpen(true)
    } else {
      setStored(true)
      setKeepOpen(false)
    }
  }
  return { collapsed, toggle }
}

export function FitSidebar({ counts }: { counts: Record<FitView, number> }) {
  const current = useCurrentView()
  const { collapsed, toggle } = useSidebarCollapsed()
  // 覚えた形は描いたあとに読むので、はじめの1回は動かさない（開いてからたたむ動きを見せない）
  const [animate, setAnimate] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)))
    return () => cancelAnimationFrame(id)
  }, [])
  // たたんだときはアイコンだけ（名前は title と読み上げで）
  const label = (text: string) => (collapsed ? <span className="sr-only">{text}</span> : text)
  const heading = (text: string) => (collapsed ? <span className="mx-2 mb-1 block border-t" aria-hidden /> : <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{text}</p>)
  const itemClass = cn(item, collapsed && "relative justify-center px-0")
  return (
    <nav
      className={cn("no-print hidden shrink-0 flex-col gap-6 overflow-x-hidden overflow-y-auto border-r bg-muted/30 py-4 md:flex", animate && "transition-[width] duration-200", collapsed ? "w-14 px-2" : "w-56 px-3")}
      aria-label="FIT 申請のメニュー"
      data-collapsed={collapsed || undefined}
      data-testid="fit-sidebar"
    >
      <Button
        render={<Link to="/fit/new" />}
        nativeButton={false}
        size={collapsed ? "icon" : "default"}
        className={cn(collapsed ? "mx-auto" : "w-full justify-start")}
        title="申込を受け付ける"
        data-testid="fit-new"
      >
        <Plus />
        {label("申込を受け付ける")}
      </Button>

      <div className="grid gap-0.5">
        {heading("案件")}
        {FIT_VIEWS.map((v) => {
          const Icon = VIEW_ICONS[v]
          const urgent = v === "todo" && counts.todo > 0
          return (
            <Link
              key={v}
              to="/fit"
              search={viewSearch(v)}
              title={`${FIT_VIEW_LABELS[v]}（${counts[v]}）：${FIT_VIEW_HINTS[v]}`}
              className={cn(itemClass, current === v && active)}
              data-testid={`fit-view-${v}`}
            >
              <Icon className={cn("size-4 shrink-0", urgent && "text-amber-600 dark:text-amber-400")} />
              {collapsed ? (
                <>
                  <span className="sr-only">
                    {FIT_VIEW_LABELS[v]} {counts[v]}件
                  </span>
                  {/* たたんだときの件数は、対応が要るだけ小さな印で（ほかは title で） */}
                  {urgent && (
                    <span className="absolute top-0 right-0.5 rounded-full bg-amber-500 px-1 text-[10px] leading-4 font-medium text-white num" aria-hidden data-testid={`fit-view-count-${v}`}>
                      {counts[v]}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="flex-1 truncate">{FIT_VIEW_LABELS[v]}</span>
                  <span className={cn("text-xs num", urgent ? "rounded-full bg-amber-100 px-1.5 font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "text-muted-foreground")} data-testid={`fit-view-count-${v}`}>
                    {counts[v]}
                  </span>
                </>
              )}
            </Link>
          )
        })}
      </div>

      <div className="grid gap-0.5">
        {heading("出すもの")}
        {OUTPUTS.map(({ to, label: text, icon: Icon }) => (
          <Link key={to} to={to} title={text} className={itemClass} activeProps={{ className: active }}>
            <Icon className="size-4 shrink-0" />
            {label(text)}
          </Link>
        ))}
        <a href={SHARP_VIEW.href} target="_blank" rel="noopener" title={SHARP_VIEW.title} className={itemClass} data-testid="fit-sharp-view">
          <Eye className="size-4 shrink-0" />
          {collapsed ? (
            <span className="sr-only">{SHARP_VIEW.label}（別のタブ）</span>
          ) : (
            <>
              <span className="flex-1 truncate">{SHARP_VIEW.label}</span>
              <ExternalLink className="size-3.5 shrink-0" aria-label="別のタブ" />
            </>
          )}
        </a>
      </div>

      <div className="mt-auto grid gap-0.5 border-t pt-3">
        {SETTINGS.map(({ to, label: text, icon: Icon, testId }) => (
          <Link key={to} to={to} title={text} className={itemClass} activeProps={{ className: active }} data-testid={testId}>
            <Icon className="size-4 shrink-0" />
            {label(text)}
          </Link>
        ))}
        <button type="button" onClick={toggle} className={cn(itemClass, "w-full")} title={collapsed ? "メニューを広げる" : "メニューをたたむ"} aria-expanded={!collapsed} data-testid="fit-sidebar-toggle">
          {collapsed ? <PanelLeftOpen className="size-4 shrink-0" /> : <PanelLeftClose className="size-4 shrink-0" />}
          {label(collapsed ? "メニューを広げる" : "メニューをたたむ")}
        </button>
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
      {OUTPUTS.map(({ to, label }) => (
        <Link key={to} to={to} className={chip} activeProps={{ className: "border-foreground font-medium text-foreground" }}>
          {label}
        </Link>
      ))}
      <a href={SHARP_VIEW.href} target="_blank" rel="noopener" title={SHARP_VIEW.title} className={chip}>
        {SHARP_VIEW.label}
        <ExternalLink className="size-3.5" aria-label="別のタブ" />
      </a>
      {SETTINGS.map(({ to, label }) => (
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
