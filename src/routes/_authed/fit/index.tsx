import { memo, useEffect, useMemo, useRef, useState } from "react"
import { Link, createFileRoute, getRouteApi, useNavigate, useRouter, useRouterState } from "@tanstack/react-router"
import { createColumnHelper, useTable, type ColumnVisibilityState, type SortingState } from "@tanstack/react-table"
import { CheckCircle2, Columns3, PanelRightOpen, Search, Sun } from "lucide-react"
import { z } from "zod"
import { AlertText } from "@/components/fit/alert-text"
import { CasePanel, CasePanelLoading } from "@/components/fit/case-panel"
import { StatusBadge } from "@/components/fit/status-badge"
import { EditableGrid, gridFeatures as features } from "@/components/table/editable-grid"
import { GridEmpty, GridHelp, GridTitle, GridToolbar } from "@/components/table/grid-page"
import { MAX_WIDTH, MIN_WIDTH } from "@/components/table/resize-handle"
import { useStoredColumnSizing } from "@/components/table/use-column-sizing"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { FIT_NAME } from "@/lib/constants"
import { EDITABLE_CELLS } from "@/lib/fit/grid"
import { PROCEDURE_STATUSES, PROCEDURE_STATUS_LABELS, countByStatus, formatDate, type ProcedureStatus } from "@/lib/fit/procedure"
import { PROCEDURE_KINDS, PROCEDURE_KIND_LABELS, type ProcedureKind } from "@/lib/fit/types"
import { DEFAULT_FIT_VIEW, FIT_VIEWS, FIT_VIEW_HINTS, FIT_VIEW_LABELS, byUrgency, fitRows, inFitView, type FitRow, type FitView } from "@/lib/fit/views"
import { todayIso } from "@/lib/period"
import { PANEL_WIDTH, clampPanelWidth } from "@/lib/panel-width"
import { useStoredState } from "@/lib/use-stored-state"
import { cn } from "@/lib/utils"
import { getCasePageFn, updateCaseFn, updateProcedureFn, type listProceduresFn } from "@/server/fit-fns"

/** 見方・絞り込み・開いている案件は URL に持つ（戻る・開き直す・人に渡すで同じ画面になる） */
const searchSchema = z.object({
  view: z.enum(FIT_VIEWS).optional(),
  status: z.enum(PROCEDURE_STATUSES).optional(),
  kind: z.enum(PROCEDURE_KINDS).optional(),
  case: z.string().min(1).max(64).optional(),
})

export const Route = createFileRoute("/_authed/fit/")({
  validateSearch: searchSchema,
  // 開いている案件だけ、ここで読む（手続の一覧は FIT のページ全体で読んだものを使う）
  loaderDeps: ({ search }) => ({ caseId: search.case }),
  loader: ({ deps }) => (deps.caseId ? getCasePageFn({ data: { id: deps.caseId } }) : null),
  head: () => ({ meta: [{ title: `案件 | ${FIT_NAME}` }] }),
  component: CasesPage,
})

const layout = getRouteApi("/_authed/fit")

type Row = FitRow<Awaited<ReturnType<typeof listProceduresFn>>["rows"][number]>

const col = createColumnHelper<typeof features, Row>()

/** 列の幅（px） */
const WIDTH: Record<string, number> = {
  number: 96,
  kind: 104,
  status: 104,
  alerts: 180,
  commonId: 112,
  name: 150,
  builder: 130,
  receivedOn: 92,
  acceptedOn: 92,
  poaReceivedOn: 92,
  defects: 180,
  appliedOn: 92,
  applicationId: 120,
  approvedOn: 92,
  facilityId: 120,
  businessId: 120,
  completedOn: 96,
  invoicedOn: 104,
}

/** 列の幅（既定は WIDTH。見出しの右端の境目を引いて変えられる） */
const sized = (id: keyof typeof WIDTH) => ({ size: WIDTH[id], minSize: Math.min(MIN_WIDTH, WIDTH[id]), maxSize: MAX_WIDTH })

/** 日付の列（空はどちら向きに並べ替えても後ろ） */
const dateColumn = (id: keyof Row & keyof typeof WIDTH, header: string) =>
  col.accessor((r) => (r[id] as string | null) || undefined, { id, header, ...sized(id), sortFn: "alphanumeric", sortUndefined: "last", cell: (c) => <span className="num">{formatDate(c.getValue())}</span> })

const LEVEL_RANK = { danger: 0, warn: 1, info: 2 } as const

const columns = col.columns([
  col.accessor((r) => r.bookYear * 100_000 + r.seq, {
    id: "number",
    header: "事件簿番号",
    ...sized("number"),
    enableHiding: false,
    cell: (c) => (
      // 表の中は矢印で動く（セルの Enter で直す）ので、リンクは Tab では回らない
      // 右に案件が開くことが分かるよう、番号の横に印を付け、行にカーソルを乗せると濃くする。
      // 押せるのは文字だけでなくセル全体（リンクの ::after をセルいっぱいに広げる）
      <>
        <OpenMark caseId={c.row.original.caseId} />
        <Link
          from={Route.fullPath}
          to="/fit"
          search={(s) => ({ ...s, case: c.row.original.caseId })}
          tabIndex={-1}
          title="押すと右に案件が開きます"
          className="inline-flex items-center gap-1 font-medium text-brand num hover:underline after:absolute after:inset-0"
          data-testid="fit-number"
        >
          {c.row.original.number}
          <PanelRightOpen aria-hidden className="size-3.5 shrink-0 opacity-40 group-hover/row:opacity-100" />
        </Link>
      </>
    ),
  }),
  col.accessor((r) => r.case.kana || r.case.name, {
    id: "name",
    header: "顧客名",
    ...sized("name"),
    sortFn: "alphanumeric",
    cell: (c) => (
      <span className="block">
        <span className="block font-medium">{c.row.original.case.name}</span>
        {c.row.original.case.kana && <span className="block text-[11px] text-muted-foreground">{c.row.original.case.kana}</span>}
      </span>
    ),
  }),
  col.accessor((r) => PROCEDURE_KIND_LABELS[r.kind], { id: "kind", header: "申請区分", ...sized("kind"), sortFn: "alphanumeric" }),
  col.accessor((r) => PROCEDURE_STATUSES.indexOf(r.status), { id: "status", header: "状況", ...sized("status"), cell: (c) => <StatusBadge status={c.row.original.status} /> }),
  // 急ぐものほど前（注意の無いものは後ろ）
  col.accessor((r) => (r.alerts[0] ? LEVEL_RANK[r.alerts[0].level] : undefined), {
    id: "alerts",
    header: "期限と注意",
    ...sized("alerts"),
    sortUndefined: "last",
    cell: (c) => (
      <span className="grid gap-0.5">
        {c.row.original.alerts.map((a, i) => (
          <AlertText key={i} alert={a} short />
        ))}
      </span>
    ),
  }),
  col.accessor((r) => r.case.commonId ?? "", { id: "commonId", header: "共通ID", ...sized("commonId"), sortFn: "alphanumeric", cell: (c) => <span className="num">{c.getValue()}</span> }),
  col.accessor((r) => r.case.builder, { id: "builder", header: "ビルダー", ...sized("builder"), sortFn: "alphanumeric" }),
  dateColumn("receivedOn", "受付日"),
  dateColumn("poaReceivedOn", "委任状の受付日"),
  dateColumn("acceptedOn", "受任日"),
  col.accessor((r) => r.defects, { id: "defects", header: "不備内容", ...sized("defects"), sortFn: "alphanumeric", cell: (c) => <span className="text-red-700 dark:text-red-400">{c.getValue()}</span> }),
  dateColumn("appliedOn", "申請日"),
  col.accessor((r) => r.applicationId, { id: "applicationId", header: "申請ID", ...sized("applicationId"), sortFn: "alphanumeric", cell: (c) => <span className="num">{c.getValue()}</span> }),
  col.accessor((r) => r.businessId, { id: "businessId", header: "事業者ID", ...sized("businessId"), sortFn: "alphanumeric", cell: (c) => <span className="num">{c.getValue()}</span> }),
  col.accessor((r) => r.facilityId, { id: "facilityId", header: "設備ID", ...sized("facilityId"), sortFn: "alphanumeric", cell: (c) => <span className="num">{c.getValue()}</span> }),
  dateColumn("approvedOn", "認定日"),
  dateColumn("completedOn", "完了通知日"),
  dateColumn("invoicedOn", "請求書発行日"),
])

/** 見方ごとのはじめの並び（対応が要るは急ぐ順に並べて渡すので、表では並べ替えない） */
const defaultSorting = (view: FitView): SortingState => (view === "todo" ? [] : [{ id: "number", desc: true }])

/** いま開いている（開こうとしている）案件。読み込みを待たずに URL の変わり目で変わる（router の state.location は読み込み中の行き先） */
const useOpeningCase = () =>
  useRouterState({ select: (s) => (s.location.pathname === "/fit" || s.location.pathname === "/fit/" ? (s.location.search as { case?: string }).case : undefined) })

/** 開いている案件の行の、番号の左の線（行ごとに自分の案件かだけを見るので、開き閉めで表全体を描き直さない） */
function OpenMark({ caseId }: { caseId: string }) {
  const open = useOpeningCase() === caseId
  return open ? <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-brand" data-testid="fit-open-mark" /> : null
}

/**
 * 案件の表と、右の案件の枠。表は案件の開き閉めでは描き直さない（URL の case は見ない）。
 * 枠は押したらすぐ出し、中身は読み込めたら入れる（閉じるのも待たない）
 */
function CasesPage() {
  const rowRef = useRef<HTMLDivElement>(null)
  return (
    <div ref={rowRef} className="flex min-h-0 flex-1">
      <CaseTable />
      <CaseSlot containerRef={rowRef} />
    </div>
  )
}

const CaseTable = memo(function CaseTable() {
  const { rows: sources, settings } = layout.useLoaderData()
  // 見方と絞り込みだけを見る（開いている案件が変わっても描き直さない）
  const search = {
    view: Route.useSearch({ select: (s) => s.view }),
    status: Route.useSearch({ select: (s) => s.status }),
    kind: Route.useSearch({ select: (s) => s.kind }),
  }
  const navigate = useNavigate({ from: Route.fullPath })
  const view = search.view ?? DEFAULT_FIT_VIEW
  const today = todayIso()
  const rows = useMemo<Row[]>(() => fitRows(sources, settings, today), [sources, settings, today])
  const [query, setQuery] = useState("")
  const [builder, setBuilder] = useState("")
  const [sorting, setSorting] = useState<SortingState>(() => defaultSorting(view))
  useEffect(() => setSorting(defaultSorting(view)), [view])
  const [columnVisibility, setColumnVisibility] = useStoredState<ColumnVisibilityState>("fit-procedure-columns", {})
  const [columnSizing, onColumnSizingChange] = useStoredColumnSizing("fit-procedure-widths")

  const inView = useMemo(() => {
    const filtered = rows.filter((r) => inFitView(view, r))
    return view === "todo" ? filtered.sort(byUrgency) : filtered
  }, [rows, view])
  const builders = useMemo(() => [...new Set(rows.map((r) => r.case.builder).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")), [rows])
  const statusCounts = useMemo(() => countByStatus(inView.map((r) => r.status)), [inView])

  const needle = query.trim().toLowerCase()
  const data = useMemo(
    () =>
      inView.filter((r) => {
        if (search.status && r.status !== search.status) return false
        if (search.kind && r.kind !== search.kind) return false
        if (builder && r.case.builder !== builder) return false
        if (!needle) return true
        // 共通ID・氏名・フリガナ・申請ID・設備ID・事件簿番号で探す
        return [r.case.commonId ?? "", r.case.name, r.case.kana, r.applicationId, r.facilityId, r.number].some((v) => v.toLowerCase().includes(needle))
      }),
    [inView, search.status, search.kind, builder, needle],
  )

  const table = useTable({
    features,
    data,
    columns,
    getRowId: (r) => r.id,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    // 列の幅は離したときに決める（引いている間は境目の線だけが動く）。幅は整数の px で覚える
    enableColumnResizing: true,
    columnResizeMode: "onEnd",
    onColumnSizingChange,
    state: { sorting, columnVisibility, columnSizing },
  })
  const shown = table.getRowModel().rows
  const filtered = !!(search.status || search.kind || builder || needle)

  return (
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <GridToolbar>
          <GridTitle>{FIT_VIEW_LABELS[view]}</GridTitle>
          <GridHelp testId="fit-help">
            <p>{FIT_VIEW_HINTS[view]}。</p>
            <p>1行が1つの手続（SHARP の案件表の1行）です。状況は日付と印から決まります。左のメニューで見方を変えられます。</p>
            <p>事件簿番号を押すと、右に案件が開きます（書類・不備・設備・変更の履歴もそこで）。表を出したまま、何件も順に見られます。</p>
            <p>セルを選んで Enter かダブルクリックで直せます（Enter で決めて下へ、Tab で右へ、Escape でやめる）。文字のセルは、そのまま打ち始めても直せます。Delete で空にします。</p>
          </GridHelp>
          <div className="relative order-last w-full sm:order-none sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-8 pl-8" placeholder="共通ID・氏名・フリガナ・申請ID・設備ID" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="fit-search" />
          </div>
          <NativeSelect
            aria-label="状況"
            value={search.status ?? ""}
            onChange={(e) => void navigate({ search: (s) => ({ ...s, status: (e.target.value || undefined) as ProcedureStatus | undefined }), replace: true })}
            className="w-36 [&_select]:h-8"
            data-testid="fit-status-filter"
          >
            <option value="">状況すべて</option>
            {PROCEDURE_STATUSES.filter((s) => statusCounts.has(s) || s === search.status).map((s) => (
              <option key={s} value={s}>
                {PROCEDURE_STATUS_LABELS[s]}（{statusCounts.get(s) ?? 0}）
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="申請区分"
            value={search.kind ?? ""}
            onChange={(e) => void navigate({ search: (s) => ({ ...s, kind: (e.target.value || undefined) as ProcedureKind | undefined }), replace: true })}
            className="w-36 [&_select]:h-8"
          >
            <option value="">申請区分すべて</option>
            {PROCEDURE_KINDS.map((k) => (
              <option key={k} value={k}>
                {PROCEDURE_KIND_LABELS[k]}
              </option>
            ))}
          </NativeSelect>
          {builders.length > 0 && (
            <NativeSelect aria-label="ビルダー" value={builder} onChange={(e) => setBuilder(e.target.value)} className="w-40 [&_select]:h-8">
              <option value="">ビルダーすべて</option>
              {builders.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </NativeSelect>
          )}
          <span className="ml-auto text-sm text-muted-foreground num" data-testid="fit-count">
            {data.length}件
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="hidden sm:inline-flex" aria-label="表示する列" title="表示する列" data-testid="columns-menu" />}>
              <Columns3 />列
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>表示する列</DropdownMenuLabel>
                {table
                  .getAllLeafColumns()
                  .filter((c) => c.getCanHide())
                  .map((c) => (
                    <DropdownMenuCheckboxItem key={c.id} checked={c.getIsVisible()} onCheckedChange={(v) => c.toggleVisibility(v)}>
                      {typeof c.columnDef.header === "string" ? c.columnDef.header : c.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </GridToolbar>

        {rows.length === 0 ? (
          <GridEmpty icon={<Sun />} title="まだ手続がありません">
            申込書が届いたら、左の「申込を受け付ける」から登録します。事件簿の番号はそのときに付きます。
          </GridEmpty>
        ) : inView.length === 0 ? (
          <GridEmpty icon={<CheckCircle2 />} title={view === "todo" ? "いま対応が要るものはありません" : `${FIT_VIEW_LABELS[view]}の手続はありません`}>
            {FIT_VIEW_HINTS[view]}。
          </GridEmpty>
        ) : (
          <>
            {/* スマホではカード（表は横に長いので） */}
            <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-auto p-4 sm:hidden" data-testid="fit-cards">
              {shown.map(({ original: r }) => (
                <li key={r.id}>
                  <Link from={Route.fullPath} to="/fit" search={(s) => ({ ...s, case: r.caseId })} className="grid gap-1.5 rounded-xl border bg-card p-3">
                    <span className="flex items-center gap-2">
                      <span className="font-medium text-brand num">{r.number}</span>
                      <span className="text-xs text-muted-foreground">{PROCEDURE_KIND_LABELS[r.kind]}</span>
                      <StatusBadge status={r.status} className="ml-auto" />
                    </span>
                    <span className="font-medium">{r.case.name}</span>
                    <span className="text-xs text-muted-foreground num">
                      {r.case.commonId ?? "共通ID まだ無し"}
                      {r.case.builder && `・${r.case.builder}`}
                    </span>
                    {r.alerts.map((a, i) => (
                      <AlertText key={i} alert={a} />
                    ))}
                  </Link>
                </li>
              ))}
            </ul>
            <EditableGrid
              table={table}
              rows={shown}
              label={FIT_VIEW_LABELS[view]}
              specOf={(_, c) => EDITABLE_CELLS[c]}
              editableColumns={EDITABLE_COLUMNS}
              rawOf={rawOf}
              save={saveCell}
              rowLabel={(r) => r.number}
              stickyColumns={STICKY_COLUMNS}
              // 注意のセルは急ぐ度合いで色を付ける（開いている案件の線は番号のセルの中の OpenMark）
              cellClassName={(r, c) => (c === "alerts" ? ALERT_CELL[r.alerts[0]?.level ?? "info"] : undefined)}
              testIds={{ table: "fit-table", row: "fit-row", cell: "fit-cell" }}
            />
            {data.length === 0 && (
              <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground" data-testid="fit-none">
                {filtered ? "探す言葉・絞り込みに合う手続はありません" : "該当する手続はありません"}
              </p>
            )}
          </>
        )}
      </div>
  )
})

/** 右の案件の枠。開こうとしている案件と、読み込めた案件が違う間は、読み込み中の枠を出す */
function CaseSlot({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const openCase = useOpeningCase()
  const loadedCase = Route.useSearch({ select: (s) => s.case })
  const casePage = Route.useLoaderData()
  const { rows: sources, settings } = layout.useLoaderData()
  const today = todayIso()
  const alertsById = useMemo(() => new Map(fitRows(sources, settings, today).map((r) => [r.id, r.alerts])), [sources, settings, today])
  const navigate = useNavigate({ from: Route.fullPath })
  const router = useRouter()
  const [panelWidth, setPanelWidth] = useStoredState<number>("fit-case-panel-width", PANEL_WIDTH.default)
  if (!openCase) return null
  const closeCase = () => void navigate({ search: (s) => ({ ...s, case: undefined }) })
  const className = "fixed inset-0 top-14 z-40 border-l md:static md:z-auto md:min-h-0 md:flex-1 md:shadow-[-8px_0_24px_-16px_rgb(0_0_0/0.25)]"
  return (
    // 広い画面では表の右に並べ、左の縁を引いて幅を変えられる。狭い画面では画面いっぱい
    <div className="relative md:flex md:w-(--panel-w) md:max-w-[70%] md:shrink-0 md:flex-col" style={{ "--panel-w": `${panelWidth}px` } as React.CSSProperties}>
      <PanelResizeEdge width={panelWidth} onChange={setPanelWidth} containerRef={containerRef} />
      {loadedCase === openCase ? (
        <CasePanel key={openCase} page={casePage} alertsOf={(id) => alertsById.get(id) ?? []} onClose={closeCase} onChanged={() => void router.invalidate()} className={className} />
      ) : (
        <CasePanelLoading onClose={closeCase} className={className} />
      )}
    </div>
  )
}

/**
 * 案件の枠の左の縁。引くと枠の幅が変わる（離したときに覚える）。矢印キーでも変えられ、ダブルクリックで元の幅に戻す
 */
function PanelResizeEdge({ width, onChange, containerRef }: { width: number; onChange: (w: number) => void; containerRef: React.RefObject<HTMLDivElement | null> }) {
  const [dragging, setDragging] = useState(false)
  const clamp = (w: number) => clampPanelWidth(w, containerRef.current?.clientWidth ?? window.innerWidth)
  const panelOf = (el: HTMLElement) => el.parentElement as HTMLElement

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    const edge = e.currentTarget
    const panel = panelOf(edge)
    const right = panel.getBoundingClientRect().right
    edge.setPointerCapture(e.pointerId)
    setDragging(true)
    let next = width
    // 引いている間は、枠の幅だけを直接変える（表を描き直さない）
    const move = (ev: PointerEvent) => {
      next = clamp(right - ev.clientX)
      panel.style.setProperty("--panel-w", `${next}px`)
    }
    const up = () => {
      edge.removeEventListener("pointermove", move)
      edge.removeEventListener("pointerup", up)
      edge.removeEventListener("pointercancel", up)
      setDragging(false)
      onChange(next)
    }
    edge.addEventListener("pointermove", move)
    edge.addEventListener("pointerup", up)
    edge.addEventListener("pointercancel", up)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="案件の枠の幅"
      aria-valuenow={width}
      aria-valuemin={PANEL_WIDTH.min}
      tabIndex={0}
      title="引くと幅を変えられます（ダブルクリックで元の幅）"
      onPointerDown={onPointerDown}
      onDoubleClick={() => onChange(PANEL_WIDTH.default)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault()
          onChange(clamp(width + (e.key === "ArrowLeft" ? PANEL_WIDTH.step : -PANEL_WIDTH.step)))
        }
      }}
      className={cn(
        "group absolute inset-y-0 -left-1.5 z-30 hidden w-3 cursor-col-resize touch-none outline-none md:block",
        "after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-transparent after:transition-colors hover:after:bg-brand/50 focus-visible:after:bg-brand",
        dragging && "after:bg-brand",
      )}
      data-testid="fit-case-panel-resize"
    />
  )
}

const EDITABLE_COLUMNS: ReadonlySet<string> = new Set(Object.keys(EDITABLE_CELLS))
/** 横にスクロールしても見える列（どの手続か分かるように） */
const STICKY_COLUMNS = ["number", "name"] as const
const ALERT_CELL = { danger: "bg-red-50 dark:bg-red-950/40", warn: "bg-amber-50 dark:bg-amber-950/40", info: undefined } as const

/** セルの今の値（直すときの下書きのもと） */
function rawOf(r: Row, col: string): string | null {
  const cell = EDITABLE_CELLS[col]
  if (!cell) return null
  const value = cell.target === "case" ? r.case[cell.field as keyof Row["case"]] : r[cell.field as keyof Row]
  return typeof value === "string" ? value : null
}

/** 直したセルを保存する。案件の枠と同じサーバー関数なので、変更の履歴に残り、サーバーの確かめもそのまま効く */
function saveCell(r: Row, col: string, value: string | null) {
  const cell = EDITABLE_CELLS[col]
  if (cell.target === "case") return updateCaseFn({ data: { id: r.caseId, fitCase: { [cell.field]: value } } })
  return updateProcedureFn({ data: { id: r.id, patch: { [cell.field]: value } } })
}
