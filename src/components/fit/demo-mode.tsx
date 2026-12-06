import { useState } from "react"
import { useNavigate, useRouteContext, useRouter } from "@tanstack/react-router"
import { FlaskConical, RotateCcw, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { errorMessage } from "@/lib/errors"
import { resetFitDemoFn, setFitDemoFn } from "@/server/fit-db"

/**
 * 事務所の FIT の画面の「お試し」。右上のメニューで、お試し用のデータ（架空のサンプル。SHARP 様の画面のお試しと同じ）に切り替える。
 * お試し中は画面の上に帯を出す。ログインし直すと本物に戻る（server/fit-db.ts）
 */

function useDemoSwitch() {
  const router = useRouter()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await work()
      // 開いていた案件はもう一方のデータには無いので、トップへ
      await navigate({ to: "/fit" })
      await router.invalidate()
      toast.success(done)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    turnOn: () => run(() => setFitDemoFn({ data: { on: true } }), "お試し用のデータに切り替えました"),
    turnOff: () => run(() => setFitDemoFn({ data: { on: false } }), "本物のデータに戻りました"),
    reset: () => {
      if (!window.confirm("お試し用のデータを消して、サンプルを入れ直します。SHARP 様の画面のお試しも同じデータです。よろしいですか？")) return
      void run(() => resetFitDemoFn(), "サンプルを入れ直しました")
    },
  }
}

/** お試し中の帯（本物の事件簿ではないと、はっきり出す） */
export function FitDemoBanner() {
  const { fitDemo } = useRouteContext({ from: "/_authed/fit" })
  const { busy, turnOff } = useDemoSwitch()
  if (!fitDemo) return null
  return (
    <div className="no-print sticky top-[calc(3.5rem+1px)] z-20 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-amber-400 px-4 py-1.5 text-sm font-medium text-amber-950 sm:px-6" role="status" data-testid="fit-demo-banner">
      <FlaskConical className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">お試し用のデータを見ています（架空のサンプル。本物の事件簿ではありません。ここで入れたものは本物に入りません）</span>
      <Button size="sm" variant="outline" className="h-7 border-amber-900/30 bg-amber-50 text-amber-950 hover:bg-white" onClick={() => void turnOff()} disabled={busy} data-testid="fit-demo-off">
        <Undo2 />
        本物に戻る
      </Button>
    </div>
  )
}

/** 右上のメニューの項目 */
export function FitDemoMenuItems() {
  const { fitDemo } = useRouteContext({ from: "/_authed/fit" })
  const { busy, turnOn, turnOff, reset } = useDemoSwitch()
  return (
    <>
      <DropdownMenuSeparator />
      {fitDemo ? (
        <>
          <DropdownMenuItem onClick={() => void turnOff()} disabled={busy} data-testid="menu-fit-demo-off">
            <Undo2 />
            本物のデータに戻る
          </DropdownMenuItem>
          <DropdownMenuItem onClick={reset} disabled={busy} data-testid="menu-fit-demo-reset">
            <RotateCcw />
            サンプルを入れ直す
          </DropdownMenuItem>
        </>
      ) : (
        <DropdownMenuItem onClick={() => void turnOn()} disabled={busy} data-testid="menu-fit-demo-on">
          <FlaskConical />
          お試し用のデータで見る
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
    </>
  )
}
