import { useMemo, useState } from "react"
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { createColumnHelper, useTable, type ColumnSizingState, type SortingState } from "@tanstack/react-table"
import { Building2, Ellipsis, FlaskConical, RotateCcw, Search, Sun } from "lucide-react"
import { toast } from "sonner"
import { AppShell, SHARP } from "@/components/app-shell"
import { EditableGrid, gridFeatures as features } from "@/components/table/editable-grid"
import { GridEmpty, GridHelp, GridTitle, GridToolbar, ViewTabs } from "@/components/table/grid-page"
import { MAX_WIDTH, MIN_WIDTH } from "@/components/table/resize-handle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FIT_NAME } from "@/lib/constants"
import { formatDate } from "@/lib/fit/procedure"
import {
  SHARP_CELLS,
  SHARP_COLUMN_IDS,
  SHARP_VIEWS,
  SHARP_VIEW_LABELS,
  inSharpView,
  isSharpWritable,
  sharpCanWrite,
  sharpStage,
  type SharpColumnId,
  type SharpView,
  type StageTone,
} from "@/lib/fit/sharp"
import { WEEKLY_COLUMNS, WEEKLY_DATE_COLUMNS } from "@/lib/fit/weekly"
import { useStoredState } from "@/lib/use-stored-state"
import { cn } from "@/lib/utils"
import { getSessionFn } from "@/server/session"
import { listSharpRowsFn, resetSharpDemoFn, saveSharpCellFn } from "@/server/sharp-fns"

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
      header: WEEKLY_COLUMNS[i],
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
  const [columnSizing, setColumnSizing] = useStoredState<ColumnSizingState>("sharp-widths", {})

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
    onColumnSizingChange: (u) => setColumnSizing((old) => Object.fromEntries(Object.entries(typeof u === "function" ? u(old) : u).map(([id, w]) => [id, Math.round(w)]))),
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
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="事務所のアカウントで、SHARP 様からの見え方を表示しています。ここで入れた値は「青池事務所」として残ります" data-testid="sharp-office-note">
            <Building2 className="size-3.5" />
            事務所で表示中
          </span>
        )}
        <GridHelp testId="sharp-help">
          <p>青池事務所でお受けした FIT 申請の手続です（1行＝1手続）。</p>
          <p>
            <span className="font-medium">共通ID・ビルダー名・事業者ID・設備ID</span> の空のセル（色の付いたセル）は、貴社で入れられます。セルを選んで Enter かダブルクリックで入力し、Enter で決まります。入っている値を直すときは、青池事務所へご連絡ください。
          </p>
          <p>「状況」は、止まっているとき（不備・保留など）はその内容、そうでなければ日付から決まる進み具合です。</p>
          {demo && <p className="text-sky-800 dark:text-sky-300">いまはお試し用です。載っている案件はすべて架空で、入れた値は本物の案件には入りません。自由にお試しください。</p>}
        </GridHelp>
        <div className="relative order-last w-full sm:order-none sm:ml-2 sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" placeholder="顧客名・管理番号・共通ID・申請ID など" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="sharp-search" />
        </div>
        <span className="ml-auto text-sm text-muted-foreground num" data-testid="sharp-count">
          {data.length}件
        </span>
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
            {shown.map(({ original: r }) => (
              <li key={r.id} className="grid gap-1 rounded-xl border bg-card p-3 text-sm">
                <span className="flex items-center gap-2">
                  <span className="font-medium num">{r.values[2]}</span>
                  <span className="text-xs text-muted-foreground">{r.values[0]}</span>
                  <span className="ml-auto">
                    <StageBadge values={r.values} />
                  </span>
                </span>
                <span className="font-medium">{r.values[1]}</span>
                <span className="text-xs text-muted-foreground num">{r.values[3] ?? "共通ID まだ無し"}</span>
                {r.values[13] && <span className="text-xs text-red-700 dark:text-red-400">{r.values[13]}</span>}
              </li>
            ))}
          </ul>
          <EditableGrid
            table={table}
            rows={shown}
            label="FIT 申請の案件表"
            specOf={(r, c) => (sharpCanWrite(r.values, c) && isSharpWritable(c) ? SHARP_CELLS[c] : undefined)}
            editableColumns={WRITABLE_COLUMNS}
            rawOf={() => null}
            save={(r, c, value) => (isSharpWritable(c) && value ? saveSharpCellFn({ data: { id: r.id, column: c, value } }) : Promise.resolve())}
            rowLabel={(r) => r.values[2] ?? ""}
            stickyColumns={STICKY_COLUMNS}
            cellClassName={(r, c) => sharpCanWrite(r.values, c) && "bg-sky-50 dark:bg-sky-950/30"}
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

/** お試し用のメニュー（事務所だけ）。サンプルを入れ直す */
function DemoMenu() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const reset = async () => {
    if (!window.confirm("お試し用のデータを消して、サンプルを入れ直します。SHARP 様が入れた値も消えます。よろしいですか？")) return
    setBusy(true)
    try {
      await resetSharpDemoFn()
      await router.invalidate()
      toast.success("サンプルを入れ直しました")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "入れ直せませんでした")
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
