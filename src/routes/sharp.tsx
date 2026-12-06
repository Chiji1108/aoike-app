import { useMemo, useState } from "react"
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router"
import { createColumnHelper, useTable, type ColumnSizingState, type SortingState } from "@tanstack/react-table"
import { FlaskConical, RotateCcw, Search, Sun } from "lucide-react"
import { toast } from "sonner"
import { AppShell, PageHeader, SHARP } from "@/components/app-shell"
import { EditableGrid, gridFeatures as features } from "@/components/table/editable-grid"
import { MAX_WIDTH, MIN_WIDTH } from "@/components/table/resize-handle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { FIT_NAME } from "@/lib/constants"
import { formatDate } from "@/lib/fit/procedure"
import { SHARP_CELLS, SHARP_COLUMN_IDS, isSharpWritable, sharpCanWrite, type SharpColumnId } from "@/lib/fit/sharp"
import { WEEKLY_COLUMNS, WEEKLY_DATE_COLUMNS } from "@/lib/fit/weekly"
import { useStoredState } from "@/lib/use-stored-state"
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
    col.accessor((r) => r.values[i] ?? undefined, {
      id,
      header: WEEKLY_COLUMNS[i],
      size: WIDTH[id],
      minSize: Math.min(MIN_WIDTH, WIDTH[id]),
      maxSize: MAX_WIDTH,
      enableHiding: false,
      sortFn: "alphanumeric",
      sortUndefined: "last",
      cell: (c) => {
        const value = c.getValue()
        if (value === undefined) return sharpCanWrite(c.row.original.values, id) ? <span className="text-sky-700/60 dark:text-sky-300/60">入力できます</span> : null
        return WEEKLY_DATE_COLUMNS.has(i) ? <span className="num">{formatDate(value)}</span> : <span className={id === "defects" ? "text-red-700 dark:text-red-400" : undefined}>{value}</span>
      },
    }),
  ),
)

const WRITABLE_COLUMNS: ReadonlySet<string> = new Set(Object.keys(SHARP_CELLS))

function SharpPage() {
  const { rows, demo } = Route.useLoaderData()
  const { role } = Route.useRouteContext()
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<"open" | "all">("open")
  const [sorting, setSorting] = useState<SortingState>([{ id: "number", desc: true }])
  const [columnSizing, setColumnSizing] = useStoredState<ColumnSizingState>("sharp-widths", {})

  const openCount = useMemo(() => rows.filter((r) => !r.finished).length, [rows])
  const needle = query.trim().toLowerCase()
  const data = useMemo(
    () => rows.filter((r) => (scope === "all" || !r.finished) && (!needle || r.values.some((v) => v?.toLowerCase().includes(needle)))),
    [rows, scope, needle],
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
    <AppShell tool={SHARP}>
      {role === "office" && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200" data-testid="sharp-office-note">
          SHARP 様の画面の見え方です（事務所のアカウントでログインしています。ここで入れた値は「青池事務所」として残ります）。
        </p>
      )}
      {demo && <DemoNote office={role === "office"} />}
      <PageHeader
        title="FIT 申請の案件表"
        description="青池事務所でお受けした手続です（1行＝1手続）。色の付いた空のセル（共通ID・ビルダー名・事業者ID・設備ID）は、貴社で入れられます。選んで Enter かダブルクリックで入力し、Enter で決まります。入っている値を直すときは、青池事務所へご連絡ください。"
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-8" placeholder="顧客名・管理番号・共通ID・申請ID など" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="sharp-search" />
        </div>
        <NativeSelect aria-label="表示する手続" value={scope} onChange={(e) => setScope(e.target.value === "all" ? "all" : "open")} className="w-48 [&_select]:h-9" data-testid="sharp-scope">
          <option value="open">進行中（{openCount}）</option>
          <option value="all">終わったものも（{rows.length}）</option>
        </NativeSelect>
        <span className="ml-auto text-sm text-muted-foreground num" data-testid="sharp-count">
          {data.length}件
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Sun className="size-6" />
          </span>
          <p className="mt-4 font-medium">まだ手続がありません</p>
          <p className="mt-1 text-sm text-muted-foreground">申込書をお受けすると、ここに載ります。</p>
        </div>
      ) : (
        <>
          {/* スマホではカード（表は横に長いので。入力は広い画面で） */}
          <ul className="grid gap-2 sm:hidden" data-testid="sharp-cards">
            {shown.map(({ original: r }) => (
              <li key={r.id} className="grid gap-1 rounded-xl border bg-card p-3 text-sm">
                <span className="flex items-center gap-2">
                  <span className="font-medium num">{r.values[2]}</span>
                  <span className="text-xs text-muted-foreground">{r.values[0]}</span>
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
            cellClassName={(r, c) => sharpCanWrite(r.values, c) && "bg-sky-50/70 dark:bg-sky-950/30"}
            testIds={{ table: "sharp-table", row: "sharp-row", cell: "sharp-cell" }}
          />
        </>
      )}
    </AppShell>
  )
}

/** お試し用の D1 を見ているときの知らせ。事務所にはサンプルを入れ直すボタンも出す */
function DemoNote({ office }: { office: boolean }) {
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
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200" data-testid="sharp-demo-note">
      <FlaskConical className="size-4 shrink-0" />
      <p className="min-w-0 flex-1">お試し用の画面です。載っている案件はすべて架空のサンプルで、ここで入れた値は本物の案件には入りません。自由にお試しください。</p>
      {office && (
        <Button variant="outline" size="sm" onClick={reset} disabled={busy} data-testid="sharp-demo-reset">
          <RotateCcw />
          サンプルを入れ直す
        </Button>
      )}
    </div>
  )
}
