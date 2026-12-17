import { useMemo, useState } from "react"
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { createColumnHelper, useTable, type SortingState } from "@tanstack/react-table"
import { Building2, Download, Ellipsis, FlaskConical, Monitor, Pencil, RotateCcw, Search, Sun } from "lucide-react"
import { toast } from "sonner"
import { AppShell, SHARP } from "@/components/app-shell"
import { EditableGrid, gridFeatures as features } from "@/components/table/editable-grid"
import { GridEmpty, GridHelp, GridTitle, GridToolbar, ViewTabs } from "@/components/table/grid-page"
import { useStoredColumnSizing } from "@/components/table/use-column-sizing"
import { MAX_WIDTH, MIN_WIDTH } from "@/components/table/resize-handle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FIT_NAME } from "@/lib/constants"
import { formatDate } from "@/lib/fit/procedure"
import {
  SHARP_CELLS,
  SHARP_COLUMN_IDS,
  SHARP_HEADERS,
  SHARP_VIEWS,
  SHARP_VIEW_LABELS,
  inSharpView,
  isSharpWritable,
  sharpNeedsInput,
  sharpValue,
  sharpStage,
  type SharpColumnId,
  type SharpView,
  type StageTone,
} from "@/lib/fit/sharp"
import { WEEKLY_DATE_COLUMNS } from "@/lib/fit/weekly"
import { todayIso } from "@/lib/period"
import { XLSX_TYPE, saveFile } from "@/lib/save-file"
import { cn } from "@/lib/utils"
import { getSessionFn } from "@/server/session"
import { resetFitDemoFn } from "@/server/fit-db"
import { listSharpRowsFn, saveSharpCellFn } from "@/server/sharp-fns"

/** SHARP 様用の案件表（週次の案件表と同じ15列）。SHARP 用アカウントと、見え方を確かめる事務所アカウントが開ける */
export const Route = createFileRoute("/sharp")({
  beforeLoad: async ({ location }) => {
    const { role } = await getSessionFn()
    if (role !== "sharp" && role !== "office") throw redirect({ to: "/login", search: { for: "sharp", redirect: location.href } })
    return { role }
  },
  loader: () => listSharpRowsFn(),
  head: () => ({ meta: [{ title: `案件表 | ${FIT_NAME}` }] }),
  component: SharpPage,
})

type Row = Awaited<ReturnType<typeof listSharpRowsFn>>["rows"][number]

const col = createColumnHelper<typeof features, Row>()

/** 列の幅（px。案件表の Excel と同じくらい） */
const WIDTH: Record<SharpColumnId, number> = {
  kind: 100,
  name: 130,
  number: 90,
  commonId: 120,
  builder: 130,
  receivedOn: 92,
  acceptedOn: 92,
  appliedOn: 92,
  applicationId: 120,
  businessId: 110,
  facilityId: 120,
  approvedOn: 92,
  completedOn: 96,
  defects: 200,
  status: 170,
}

const columns = col.columns(
  SHARP_COLUMN_IDS.map((id, i) =>
    // 状況は札と同じ言葉で並べ替える
    col.accessor((r) => (id === "status" ? sharpStage(r.values).label : (r.values[i] ?? undefined)), {
      id,
      header: SHARP_HEADERS[i],
      size: WIDTH[id],
      minSize: Math.min(MIN_WIDTH, WIDTH[id]),
      maxSize: MAX_WIDTH,
      enableHiding: false,
      sortFn: "alphanumeric",
      sortUndefined: "last",
      cell: (c) => {
        if (id === "status") return <StageBadge values={c.row.original.values} />
        const value = c.getValue()
        if (value === undefined) return null
        return WEEKLY_DATE_COLUMNS.has(i) ? <span className="num">{formatDate(value)}</span> : <span className={id === "defects" ? "text-red-700 dark:text-red-400" : undefined}>{value}</span>
      },
    }),
  ),
)

const WRITABLE_COLUMNS: ReadonlySet<string> = new Set(Object.keys(SHARP_CELLS))
/** 横にスクロールしても見える列（どの行か分かるように） */
const STICKY_COLUMNS = ["kind", "name", "number"] as const

const STAGE_TONE: Record<StageTone, string> = {
  muted: "bg-muted text-muted-foreground",
  brand: "bg-brand-soft text-brand",
  sky: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  emerald: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  done: "bg-transparent text-muted-foreground ring-1 ring-border",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  red: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
}

/** 状況の札（止まっているときは現在状況、そうでなければ日付から決まる進み具合） */
function StageBadge({ values }: { values: Row["values"] }) {
  const { label, tone } = sharpStage(values)
  return (
    <span className={cn("inline-flex rounded-md px-1.5 py-0.5 text-xs font-medium", STAGE_TONE[tone])} data-testid="sharp-stage">
      {label}
    </span>
  )
}

function SharpPage() {
  const { rows, demo } = Route.useLoaderData()
  const { role } = Route.useRouteContext()
  const office = role === "office"
  const [query, setQuery] = useState("")
  const [view, setView] = useState<SharpView>("open")
  const [sorting, setSorting] = useState<SortingState>([{ id: "number", desc: true }])
  const [columnSizing, onColumnSizingChange] = useStoredColumnSizing("sharp-widths")

  const counts = useMemo(() => Object.fromEntries(SHARP_VIEWS.map((v) => [v, rows.filter((r) => inSharpView(v, r)).length])) as Record<SharpView, number>, [rows])
  const needle = query.trim().toLowerCase()
  // 探すのは15列の値と、状況の札の言葉
  const data = useMemo(
    () => rows.filter((r) => inSharpView(view, r) && (!needle || [...r.values, sharpStage(r.values).label].some((v) => v?.toLowerCase().includes(needle)))),
    [rows, view, needle],
  )

  const table = useTable({
    features,
    data,
    columns,
    getRowId: (r) => r.id,
    onSortingChange: setSorting,
    enableColumnResizing: true,
    columnResizeMode: "onEnd",
    onColumnSizingChange,
    state: { sorting, columnSizing },
  })
  const shown = table.getRowModel().rows

  return (
    <AppShell tool={SHARP} fill>
      <GridToolbar>
        <GridTitle>FIT 申請の案件表</GridTitle>
        {demo && (
          <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-950 dark:text-sky-200" title="載っている案件はすべて架空のサンプルです。ここで入れた値は本物の案件には入りません" data-testid="sharp-demo-note">
            <FlaskConical className="size-3.5" />
            お試し用（架空のサンプル）
          </span>
        )}
        {office && (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="青池のアカウントで、SHARP 様からの見え方を表示しています。ここで入れた値は「青池事務所」として残ります" data-testid="sharp-office-note">
            <Building2 className="size-3.5" />
            青池アカウントで表示中
          </span>
        )}
        <GridHelp testId="sharp-help">
          <p>青池事務所でお受けした FIT 申請の手続です（1行＝1手続）。</p>
          <p>
            <span className="font-medium">共通ID・ビルダー名・事業者ID・設備ID</span>（見出しに鉛筆の印がある、色の付いた列）は、貴社で入れたり直したりできます。濃い色のセルは、まだ空の欄です。
          </p>
          <p>セルを押して選び、もう一度押すか Enter で入力します。Enter で保存され、「保存しました」の知らせから元に戻せます。Delete で空にします。直した記録は青池事務所にも残ります。</p>
          <p>「青池 管理番号」「青池 受付日」「青池 受任日」は、青池事務所の番号と日付です。</p>
          <p>「状況」は、止まっているとき（不備・保留など）はその内容、そうでなければ日付から決まる進み具合です。</p>
          <p>「Excel でダウンロード」で、いま表に出ている手続（タブ・検索のとおり）を Excel のファイルにできます。Excel の「現在状況」は、止まっているときだけ入ります。</p>
          {demo && <p className="text-sky-800 dark:text-sky-300">いまはお試し用です。載っている案件はすべて架空で、入れた値は本物の案件には入りません。自由にお試しください。</p>}
        </GridHelp>
        <div className="relative order-last w-full sm:order-none sm:ml-2 sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" placeholder="顧客名・管理番号・共通ID・申請ID など" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="sharp-search" />
        </div>
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex sm:ml-2" data-testid="sharp-legend">
          <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-sky-900 ring-1 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:ring-sky-800">
            <Pencil className="size-3" />
            貴社で入力・修正できる列
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-sky-900 ring-1 ring-sky-300 dark:bg-sky-900/60 dark:text-sky-100 dark:ring-sky-700">まだ空の欄</span>
        </span>
        <span className="ml-auto text-sm text-muted-foreground num" data-testid="sharp-count">
          {data.length}件
        </span>
        <ExportButton rows={shown.map((r) => r.original.values)} demo={demo} />
        {demo && office && <DemoMenu />}
      </GridToolbar>
      <ViewTabs views={SHARP_VIEWS} labels={SHARP_VIEW_LABELS} counts={counts} value={view} onChange={setView} testId="sharp-views" />

      {rows.length === 0 ? (
        <GridEmpty icon={<Sun />} title="まだ手続がありません">
          {demo && office ? "右上の「…」から「サンプルを入れ直す」で、架空のサンプルが入ります。" : "申込書をお受けすると、ここに載ります。"}
        </GridEmpty>
      ) : (
        <>
          {/* スマホではカード（表は横に長いので。入力は広い画面で） */}
          <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-auto p-4 sm:hidden" data-testid="sharp-cards">
            <li className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground" data-testid="sharp-mobile-note">
              <Monitor className="size-4 shrink-0" />
              共通ID などの入力・修正は、パソコンの画面からできます。
            </li>
            {shown.map(({ original: r }) => (
              <li key={r.id} className="grid gap-1 rounded-xl border bg-card p-3 text-sm">
                <span className="flex items-center gap-2">
                  <span className="font-medium num">{sharpValue(r.values, "number")}</span>
                  <span className="text-xs text-muted-foreground">{sharpValue(r.values, "kind")}</span>
                  <span className="ml-auto">
                    <StageBadge values={r.values} />
                  </span>
                </span>
                <span className="font-medium">{sharpValue(r.values, "name")}</span>
                <span className="text-xs text-muted-foreground num">{sharpValue(r.values, "commonId") ?? "共通ID まだ無し"}</span>
                {sharpValue(r.values, "defects") && <span className="text-xs text-red-700 dark:text-red-400">{sharpValue(r.values, "defects")}</span>}
              </li>
            ))}
          </ul>
          <EditableGrid
            table={table}
            rows={shown}
            label="FIT 申請の案件表"
            specOf={(_, c) => (isSharpWritable(c) ? SHARP_CELLS[c] : undefined)}
            editableColumns={WRITABLE_COLUMNS}
            rawOf={(r, c) => (isSharpWritable(c) ? sharpValue(r.values, c) : null)}
            save={(r, c, value) => (isSharpWritable(c) ? saveSharpCellFn({ data: { id: r.id, column: c, value: value ?? "" } }) : Promise.resolve())}
            rowLabel={(r) => sharpValue(r.values, "number") ?? ""}
            stickyColumns={STICKY_COLUMNS}
            // 書ける列はいつも色を付け、まだ空の欄は濃く（入力待ち）
            cellClassName={(r, c) => isSharpWritable(c) && (sharpNeedsInput(r.values, c) ? "bg-sky-100 dark:bg-sky-900/60" : "bg-sky-50 dark:bg-sky-950/30")}
            testIds={{ table: "sharp-table", row: "sharp-row", cell: "sharp-cell" }}
          />
          {data.length === 0 && (
            <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground" data-testid="sharp-none">
              該当する手続はありません
            </p>
          )}
        </>
      )}
    </AppShell>
  )
}

/** 画面に出ている行（いまのタブ・検索・並び順のとおり）を、週次の案件表と同じ形の Excel にする。事務所の「出した記録」には残さない */
function ExportButton({ rows, demo }: { rows: Row["values"][]; demo: boolean }) {
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    try {
      const { sharpXlsx, sharpFileName } = await import("@/lib/fit/weekly-xlsx")
      saveFile(await sharpXlsx(rows), sharpFileName(todayIso(), demo), XLSX_TYPE)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Excel を作れませんでした")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={busy || rows.length === 0}
      onClick={() => void download()}
      title="いま表に出ている手続を、Excel のファイルにします"
      data-testid="sharp-export"
    >
      <Download />
      Excel でダウンロード
    </Button>
  )
}

/** お試し用のメニュー（事務所だけ）。サンプルを入れ直す */
function DemoMenu() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const reset = async () => {
    if (!window.confirm("お試し用のデータを消して、サンプルを入れ直します。SHARP 様が入れた値も消えます。よろしいですか？")) return
    setBusy(true)
    const id = toast.loading("サンプルを入れ直しています…")
    try {
      await resetFitDemoFn()
      await router.invalidate()
      toast.success("サンプルを入れ直しました", { id })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "入れ直せませんでした", { id })
    } finally {
      setBusy(false)
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="お試し用のメニュー" title="お試し用のメニュー" disabled={busy} data-testid="sharp-demo-menu" />}>
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => void reset()} data-testid="sharp-demo-reset">
          <RotateCcw />
          サンプルを入れ直す
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
