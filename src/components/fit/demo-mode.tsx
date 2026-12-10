import { useState } from "react"
import { useNavigate, useRouteContext, useRouter } from "@tanstack/react-router"
import { FlaskConical, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { errorMessage } from "@/lib/errors"
import { resetFitDemoFn } from "@/server/fit-db"

/** 本番で使い始めるまで（FIT_DATA が "demo" のあいだ）、事務所の FIT の画面に出す帯とメニュー。SHARP 様の画面と同じお試し用のデータを見ている */

/** お試し中の帯（本物の事件簿ではないと、はっきり出す） */
export function FitDemoBanner() {
  const { fitDemo } = useRouteContext({ from: "/_authed/fit" })
  if (!fitDemo) return null
  return (
    <div className="no-print sticky top-[calc(3.5rem+1px)] z-20 flex shrink-0 items-center gap-x-3 bg-amber-400 px-4 py-1.5 text-sm font-medium text-amber-950 sm:px-6" role="status" data-testid="fit-demo-banner">
      <FlaskConical className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">いまはお試し用です。載っている案件はすべて架空で、SHARP 様の画面と同じデータです。本物の申込や書類は入れないでください</span>
    </div>
  )
}

/** 右上のメニューの項目（お試し中だけ） */
export function FitDemoMenuItems() {
  const { fitDemo } = useRouteContext({ from: "/_authed/fit" })
  const router = useRouter()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  if (!fitDemo) return null
  const reset = async () => {
    if (!window.confirm("お試し用のデータを消して、サンプルを入れ直します。SHARP 様が入れた値も消えます。よろしいですか？")) return
    setBusy(true)
    // 押すとメニューが閉じるので、入れ直している間は画面の隅に出しておく
    const id = toast.loading("サンプルを入れ直しています…")
    try {
      await resetFitDemoFn()
      // 開いていた案件は消えたので、トップへ
      await navigate({ to: "/fit" })
      await router.invalidate()
      toast.success("サンプルを入れ直しました", { id })
    } catch (e) {
      toast.error(errorMessage(e), { id })
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <DropdownMenuItem onClick={() => void reset()} disabled={busy} data-testid="menu-fit-demo-reset">
        <RotateCcw />
        サンプルを入れ直す
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}
