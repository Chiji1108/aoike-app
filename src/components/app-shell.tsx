import { useState } from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { Archive, BookOpen, Table2, CalendarDays, FileUp, House, KeyRound, List, LogOut, Menu, ReceiptText, ScrollText, Settings, Users, type LucideIcon } from "lucide-react"
import { BrandMark } from "@/components/brand"
import { FitDemoBanner, FitDemoMenuItems } from "@/components/fit/demo-mode"
import { ChangePasswordDialog } from "@/components/change-password-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { authClient } from "@/lib/auth-client"
import { ACCOUNTS, OFFICE_NAME, type UserRole } from "@/lib/constants"
import { cn } from "@/lib/utils"

type ToolPath = "/kintai" | "/kintai/employees" | "/csv" | "/csv/rules" | "/fit" | "/fit/procedures" | "/fit/weekly" | "/fit/settings" | "/fit/retention" | "/fit/billing" | "/fit/book" | "/sharp"
type NavItem = { to: ToolPath; label: string; icon: LucideIcon }
/** 右上のメニューに足す項目（パスワード変更・ログアウトの上に出る） */
type MenuItem = NavItem & { testId?: string }
/** account はそのページを使うアカウント（左上の事務所名とログアウトの行き先。ふだんは事務所） */
/** Banner は見出しのすぐ下に出す帯、MenuItems は右上のメニューに足す項目（どちらもそのツールのページだけ） */
type Tool = { nav: NavItem[]; menu?: MenuItem[]; wide?: boolean; account?: UserRole; Banner?: React.ComponentType; MenuItems?: React.ComponentType }

/** 勤怠のページの切り替え */
export const KINTAI: Tool = {
  nav: [
    { to: "/kintai", label: "勤怠", icon: CalendarDays },
    { to: "/kintai/employees", label: "従業員", icon: Users },
  ],
}

/** 工事経歴書 CSV のページの切り替え。表が広いので本文の幅を広くとる */
export const CSV: Tool = {
  nav: [
    { to: "/csv", label: "顧客", icon: Users },
    { to: "/csv/rules", label: "全体ルール", icon: ScrollText },
  ],
  wide: true,
}

/** FIT 申請のページの切り替え。手続の表が広いので本文の幅を広くとる */
export const FIT: Tool = {
  nav: [
    { to: "/fit", label: "トップ", icon: House },
    { to: "/fit/procedures", label: "手続", icon: List },
    { to: "/fit/weekly", label: "週次の案件表", icon: FileUp },
    { to: "/fit/billing", label: "請求", icon: ReceiptText },
    { to: "/fit/book", label: "事件簿", icon: BookOpen },
  ],
  menu: [
    { to: "/fit/settings", label: "設定", icon: Settings, testId: "menu-fit-settings" },
    { to: "/fit/retention", label: "書類の保存期間", icon: Archive, testId: "menu-fit-retention" },
  ],
  wide: true,
  Banner: FitDemoBanner,
  MenuItems: FitDemoMenuItems,
}

/** SHARP 様用の画面（FIT の案件表だけ） */
export const SHARP: Tool = {
  nav: [{ to: "/sharp", label: "案件表", icon: Table2 }],
  wide: true,
  account: "sharp",
}

/**
 * ヘッダーつきの画面。左上の事務所名はポータル（ツールの一覧）に戻る。
 * fill は本文を見出しの下の画面いっぱい（幅も高さも）にし、本文の中でスクロールさせる（工事経歴書の案件の画面のチャットと作業の画面）
 */
export function AppShell({
  tool,
  fill = false,
  children,
}: {
  tool?: Tool
  fill?: boolean
  children: React.ReactNode
}) {
  const nav = tool?.nav ?? []
  const width = tool?.wide ? "max-w-7xl" : "max-w-5xl"
  const router = useRouter()
  const [pwOpen, setPwOpen] = useState(false)

  async function logout() {
    await authClient.signOut()
    await router.invalidate()
    await router.navigate({ to: "/login", search: tool?.account === "sharp" ? { for: "sharp" } : {} })
  }

  return (
    <div className={fill ? "flex h-dvh flex-col" : "min-h-dvh"}>
      <header className="no-print sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        {/* 本文が画面いっぱいなら、見出しも端から端まで（表と左右をそろえる） */}
        <div className={cn("mx-auto flex h-14 items-center gap-2 px-4 sm:gap-6 sm:px-6", fill ? "max-w-none" : width)}>
          <Link to={ACCOUNTS[tool?.account ?? "office"].home} className="flex items-center gap-2.5">
            <BrandMark className="size-7" />
            <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">{OFFICE_NAME}</span>
          </Link>

          <nav className="flex items-center gap-1">
            {nav.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                title={label}
                activeOptions={{ exact: true, includeSearch: false }}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  "data-[status=active]:bg-secondary data-[status=active]:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {/* 狭い画面ではアイコンだけ（ツールのページが多いと折り返すため） */}
                <span className="sr-only whitespace-nowrap sm:not-sr-only">{label}</span>
              </Link>
            ))}
          </nav>

          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label="メニュー" />}>
                <Menu />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {tool?.menu?.map(({ to, label, icon: Icon, testId }) => (
                  <DropdownMenuItem key={to} onClick={() => void router.navigate({ to })} data-testid={testId}>
                    <Icon />
                    {label}
                  </DropdownMenuItem>
                ))}
                {tool?.MenuItems && <tool.MenuItems />}
                <DropdownMenuItem onClick={() => setPwOpen(true)}>
                  <KeyRound />
                  パスワード変更
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout}>
                  <LogOut />
                  ログアウト
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {tool?.Banner && <tool.Banner />}

      <main className={cn(fill ? "relative flex min-h-0 flex-1 flex-col" : ["mx-auto px-4 pt-6 pb-16 sm:px-6 sm:pt-8", width])}>
        {children}
      </main>

      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </div>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  )
}
