import { useMemo } from "react"
import { Outlet, createFileRoute } from "@tanstack/react-router"
import { AppShell, FIT } from "@/components/app-shell"
import { FitMobileNav, FitSidebar } from "@/components/fit/fit-nav"
import { FIT_NAME } from "@/lib/constants"
import { countByView, fitRows } from "@/lib/fit/views"
import { todayIso } from "@/lib/period"
import { getFitModeFn } from "@/server/fit-db"
import { listProceduresFn } from "@/server/fit-fns"

/**
 * FIT 申請のページ（/fit の下）。左のメニュー（見方ごとの件数つき）と本文の枠をここで描く。
 * 手続の一覧はここで1回だけ読み、案件の表（/fit）とメニューの件数で使う。お試し用のデータを見ているか（fitDemo）も下のページに渡す
 */
export const Route = createFileRoute("/_authed/fit")({
  beforeLoad: async () => ({ fitDemo: (await getFitModeFn()).demo }),
  loader: () => listProceduresFn(),
  // 案件を開くたび（URL の case が変わるたび）に一覧を読み直さない。直したときは router.invalidate() ですぐ読み直す
  staleTime: 10_000,
  head: () => ({ meta: [{ title: FIT_NAME }] }),
  component: FitLayout,
})

function FitLayout() {
  const { rows, settings } = Route.useLoaderData()
  const today = todayIso()
  const counts = useMemo(() => countByView(fitRows(rows, settings, today)), [rows, settings, today])
  return (
    <AppShell tool={FIT} fill>
      <div className="flex min-h-0 flex-1 print:block">
        <FitSidebar counts={counts} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col print:block">
          <FitMobileNav counts={counts} />
          <Outlet />
        </div>
      </div>
    </AppShell>
  )
}
