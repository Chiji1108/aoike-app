import { useEffect, useMemo, useRef, useState } from "react"
import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router"
import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
  type ReactTable,
  type ColumnSizingState,
  type ColumnVisibilityState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Plus, Search, Sun } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"
import { AppShell, FIT, PageHeader } from "@/components/app-shell"
import { AlertText } from "@/components/fit/alert-text"
import { StatusBadge } from "@/components/fit/status-badge"
import { MAX_WIDTH, MIN_WIDTH, ResizeHandle } from "@/components/table/resize-handle"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FIT_NAME } from "@/lib/constants"
import { errorMessage } from "@/lib/errors"
import { alertsOf, sortAlerts, type Alert } from "@/lib/fit/alerts"
import { EDITABLE_CELLS, moveCell, parseCell, sameCell, type EditableCell } from "@/lib/fit/grid"
import { PROCEDURE_STATUSES, PROCEDURE_STATUS_LABELS, acceptedOnOf, bookNumber, countByStatus, formatDate, statusOf, type ProcedureStatus } from "@/lib/fit/procedure"
import { PROCEDURE_KINDS, PROCEDURE_KIND_LABELS, type ProcedureKind } from "@/lib/fit/types"
import { todayIso } from "@/lib/period"
import { cn } from "@/lib/utils"
import { listProceduresFn, updateCaseFn, updateProcedureFn } from "@/server/fit-fns"

/** 絞り込みは URL に持つ（トップの件数から開ける・開き直しても同じ）。open は終了以外、all はすべて */
const searchSchema = z.object({
  status: z.enum([...PROCEDURE_STATUSES, "open", "all"]).optional(),
  kind: z.enum(PROCEDURE_KINDS).optional(),
  alert: z.literal(true).optional(),
})

export const Route = createFileRoute("/_authed/fit/procedures")({
  validateSearch: searchSchema,
  loader: () => listProceduresFn(),
  head: () => ({ meta: [{ title: `手続 | ${FIT_NAME}` }] }),
  component: ProceduresPage,
})

type Source = Awaited<ReturnType<typeof listProceduresFn>>["rows"][number]
type Row = Source & { number: string; status: ProcedureStatus; acceptedOn: string | null; defects: string; alerts: Alert[] }

const features = tableFeatures({ columnVisibilityFeature, columnSizingFeature, columnResizingFeature, rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns: { alphanumeric: sortFn_alphanumeric } })
const col = createColumnHelper<typeof features, Row>()

/** 列の幅（px） */
const WIDTH: Record<string, number> = {
  number: 96,
  kind: 104,
  status: 104,
  alerts: 220,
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
      // 表の中は矢印で動く（セルの Enter で開く）ので、リンクは Tab では回らない
      <Link to="/fit/cases/$caseId" params={{ caseId: c.row.original.caseId }} tabIndex={-1} className="font-medium text-brand num hover:underline" data-testid="fit-number">
        {c.row.original.number}
      </Link>
    ),
  }),
  col.accessor((r) => PROCEDURE_KIND_LABELS[r.kind], { id: "kind", header: "申請区分", ...sized("kind"), sortFn: "alphanumeric" }),
  col.accessor((r) => PROCEDURE_STATUSES.indexOf(r.status), { id: "status", header: "状況", ...sized("status"), cell: (c) => <StatusBadge status={c.row.original.status} /> }),
  // 急ぐものほど前（注意の無いものは後ろ）
  col.accessor((r) => (r.alerts[0] ? LEVEL_RANK[r.alerts[0].level] : undefined), {
    id: "alerts",
    header: "注意",
    ...sized("alerts"),
    sortUndefined: "last",
    cell: (c) => (
      <span className="grid gap-0.5">
        {c.row.original.alerts.map((a, i) => (
          <AlertText key={i} alert={a} />
        ))}
      </span>
    ),
  }),
  col.accessor((r) => r.case.commonId ?? "", { id: "commonId", header: "共通ID", ...sized("commonId"), sortFn: "alphanumeric", cell: (c) => <span className="num">{c.getValue()}</span> }),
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

/**
 * 表示する列・列の幅は端末ごとに覚える（localStorage が使えなければ毎回はじめから）。
 * 読むのは描いたあと（サーバーで描いた画面と食い違わないように）
 */
function useStoredState<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(initial)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved) setState(JSON.parse(saved) as T)
    } catch {
      /* 使えない環境では覚えない */
    }
  }, [key])
  const update = (updater: Updater<T>) =>
    setState((old) => {
      const next = typeof updater === "function" ? (updater as (old: T) => T)(old) : updater
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* 使えない環境では覚えない */
      }
      return next
    })
  return [state, update] as const
}

function ProceduresPage() {
  const { rows: sources, settings } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const status = search.status ?? "open"
  const kind = search.kind ?? ""
  const today = todayIso()
  const rows = useMemo<Row[]>(
    () =>
      sources.map((s) => ({
        ...s,
        number: bookNumber(s.bookYear, s.seq),
        status: statusOf(s, s.openDefects),
        acceptedOn: acceptedOnOf(s),
        defects: s.openDefects.map((d) => d.content).join("、"),
        alerts: sortAlerts(alertsOf(s, settings, today)),
      })),
    [sources, settings, today],
  )
  const [query, setQuery] = useState("")
  const [builder, setBuilder] = useState("")
  const [sorting, setSorting] = useState<SortingState>([{ id: "number", desc: true }])
  const [columnVisibility, setColumnVisibility] = useStoredState<ColumnVisibilityState>("fit-procedure-columns", {})
  const [columnSizing, setColumnSizing] = useStoredState<ColumnSizingState>("fit-procedure-widths", {})

  const builders = useMemo(() => [...new Set(rows.map((r) => r.case.builder).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")), [rows])
  const counts = useMemo(() => countByStatus(rows.map((r) => r.status)), [rows])

  const needle = query.trim().toLowerCase()
  const data = useMemo(
    () =>
      rows.filter((r) => {
        if (status === "open" ? r.status === "closed" : status !== "all" && r.status !== status) return false
        if (kind && r.kind !== kind) return false
        if (builder && r.case.builder !== builder) return false
        if (search.alert && r.alerts.length === 0) return false
        if (!needle) return true
        // 共通ID・氏名・フリガナ・申請ID・設備ID・事件簿番号で探す
        return [r.case.commonId ?? "", r.case.name, r.case.kana, r.applicationId, r.facilityId, r.number].some((v) => v.toLowerCase().includes(needle))
      }),
    [rows, status, kind, builder, needle, search.alert],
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
    onColumnSizingChange: (u) => setColumnSizing((old) => Object.fromEntries(Object.entries(typeof u === "function" ? u(old) : u).map(([id, w]) => [id, Math.round(w)]))),
    state: { sorting, columnVisibility, columnSizing },
  })
  const shown = table.getRowModel().rows

  return (
    <AppShell tool={FIT}>
      <PageHeader
        title="手続"
        description="1行が1つの手続（SHARP の案件表の1行）。セルを選んで Enter かダブルクリックで直せます（Enter で決めて下へ、Escape でやめる）。状況は日付と印から決まります。"
        actions={
          <Button render={<Link to="/fit/new" />} nativeButton={false} size="lg" className="h-10 px-4" data-testid="fit-new">
            <Plus />
            申込を受け付ける
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-8" placeholder="共通ID・氏名・フリガナ・申請ID・設備ID" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="fit-search" />
        </div>
        <NativeSelect
          aria-label="状況"
          value={status}
          onChange={(e) => void navigate({ search: (s) => ({ ...s, status: e.target.value === "open" ? undefined : (e.target.value as ProcedureStatus | "all") }), replace: true })}
          className="w-40 [&_select]:h-9"
          data-testid="fit-status-filter"
        >
          <option value="open">終了以外（{rows.length - (counts.get("closed") ?? 0)}）</option>
          <option value="all">すべて（{rows.length}）</option>
          {PROCEDURE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PROCEDURE_STATUS_LABELS[s]}（{counts.get(s) ?? 0}）
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="申請区分"
          value={kind}
          onChange={(e) => void navigate({ search: (s) => ({ ...s, kind: (e.target.value || undefined) as ProcedureKind | undefined }), replace: true })}
          className="w-36 [&_select]:h-9"
        >
          <option value="">申請区分すべて</option>
          {PROCEDURE_KINDS.map((k) => (
            <option key={k} value={k}>
              {PROCEDURE_KIND_LABELS[k]}
            </option>
          ))}
        </NativeSelect>
        {builders.length > 0 && (
          <NativeSelect aria-label="ビルダー" value={builder} onChange={(e) => setBuilder(e.target.value)} className="w-40 [&_select]:h-9">
            <option value="">ビルダーすべて</option>
            {builders.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </NativeSelect>
        )}
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={!!search.alert} onChange={(e) => void navigate({ search: (s) => ({ ...s, alert: e.target.checked || undefined }), replace: true })} data-testid="fit-alert-filter" />
          注意があるものだけ
        </label>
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
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Sun className="size-6" />
          </span>
          <p className="mt-4 font-medium">まだ手続がありません</p>
          <p className="mt-1 text-sm text-muted-foreground">申込書が届いたら「申込を受け付ける」から登録します。事件簿の番号はそのときに付きます。</p>
        </div>
      ) : (
        <>
          {/* スマホではカード（表は横に長いので） */}
          <ul className="grid gap-2 sm:hidden" data-testid="fit-cards">
            {shown.map(({ original: r }) => (
              <li key={r.id}>
                <Link to="/fit/cases/$caseId" params={{ caseId: r.caseId }} className="grid gap-1.5 rounded-xl border bg-card p-3">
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
          <ProcedureGrid table={table} rows={shown} />
        </>
      )}
    </AppShell>
  )
}

type ProcedureTable = ReactTable<typeof features, Row>
type GridRow = ReturnType<ProcedureTable["getRowModel"]>["rows"][number]
type At = { row: string; col: string }
type Editing = At & { draft: string }
/** 直し終えたあとに選ぶ向き（key が無ければ同じセル） */
type CellMove = { key?: string; shift: boolean }

/** セルの今の値（直すときの下書きのもと） */
function rawOf(r: Row, cell: EditableCell): string | null {
  const value = cell.target === "case" ? r.case[cell.field as keyof Row["case"]] : r[cell.field as keyof Row]
  return typeof value === "string" ? value : null
}

const headerText = (c: { columnDef: { header?: unknown }; id: string }) => (typeof c.columnDef.header === "string" ? c.columnDef.header : c.id)

/**
 * 手続の表（Kintone・Airtable のように、その場で直せる）。セルを押す・矢印で選び、Enter・F2・ダブルクリックで直す（文字のセルはそのまま打ち始めてもよい）。
 * Enter で決めて下へ、Tab で決めて右へ、Escape でやめる。Delete で空にする。番号・状況・注意・受任日・不備内容は、ほかの値から決まるので直せない
 */
function ProcedureGrid({ table, rows }: { table: ProcedureTable; rows: GridRow[] }) {
  const router = useRouter()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<At | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  /** 保存している間に見せる値（セル → 入れた値） */
  const [pending, setPending] = useState<ReadonlyMap<string, string | null>>(new Map())
  const visible = table.getVisibleLeafColumns()
  const tableWidth = visible.reduce((a, c) => a + c.getSize(), 0)
  const cellKey = (at: At) => `${at.row}:${at.col}`

  function focusCell(at: At) {
    setActive(at)
    scrollRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(at.row)}"][data-col="${CSS.escape(at.col)}"]`)?.focus()
  }

  /** 選ぶセルを動かす。動けたら true（表の端の Tab は表の外へ出す） */
  function move(at: At, key: string, shift: boolean) {
    const row = rows.findIndex((r) => r.id === at.row)
    const col = visible.findIndex((c) => c.id === at.col)
    if (row < 0 || col < 0) return false
    const next = moveCell({ row, col }, key, shift, { rows: rows.length, cols: visible.length })
    if (!next || (next.row === row && next.col === col)) return false
    focusCell({ row: rows[next.row].id, col: visible[next.col].id })
    return true
  }

  function startEdit(at: At, draft?: string) {
    const spec = EDITABLE_CELLS[at.col]
    const r = rows.find((x) => x.id === at.row)?.original
    if (!spec || !r) return
    setActive(at)
    setEditing({ ...at, draft: draft ?? rawOf(r, spec) ?? "" })
  }

  /** 入れた値を保存する（今と同じなら何もしない）。保存は案件の画面と同じサーバー関数で、変更の履歴にも残る */
  async function save(at: At, input: string) {
    const spec = EDITABLE_CELLS[at.col]
    const r = rows.find((x) => x.id === at.row)?.original
    if (!spec || !r) return
    const column = visible.find((c) => c.id === at.col)
    const label = column ? headerText(column) : at.col
    const parsed = parseCell(spec, input)
    if (!parsed.ok) {
      toast.error(`${r.number} の${label}：${parsed.message}`)
      return
    }
    if (sameCell(parsed.value, rawOf(r, spec))) return
    const key = cellKey(at)
    setPending((m) => new Map(m).set(key, parsed.value))
    try {
      if (spec.target === "case") await updateCaseFn({ data: { id: r.caseId, fitCase: { [spec.field]: parsed.value } } })
      else await updateProcedureFn({ data: { id: r.id, patch: { [spec.field]: parsed.value } } })
      await router.invalidate()
    } catch (e) {
      toast.error(`${r.number} の${label}：${errorMessage(e)}`)
    } finally {
      setPending((m) => {
        const next = new Map(m)
        next.delete(key)
        return next
      })
    }
  }

  /**
   * 直すのを終える。commit なら保存する。then はキーで終えたとき（Enter・Tab・Escape）に、そのあと選ぶ向き（向きが無ければ同じセル）。
   * ほかのセルを押して終えたとき（then が null）は、押した先にフォーカスを任せる
   */
  function finishEdit(commit: boolean, then: CellMove | null) {
    if (!editing) return
    const at = { row: editing.row, col: editing.col }
    setEditing(null)
    if (commit) void save(at, editing.draft)
    if (then === null) return
    // 入力欄が消えるとフォーカスが外れるので、セルに戻す（続けてキーボードで動ける）
    requestAnimationFrame(() => {
      if (!then.key || !move(at, then.key, then.shift)) focusCell(at)
    })
  }

  function onCellKeyDown(e: React.KeyboardEvent, at: At) {
    if (editing) return
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const spec = EDITABLE_CELLS[at.col]
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault()
      // 番号のセルの Enter は案件の画面を開く（リンクは Tab で1つずつ回らないように、表の外からは選ばせない）
      if (at.col === "number" && e.key === "Enter") e.currentTarget.querySelector("a")?.click()
      else if (spec) startEdit(at)
    } else if ((e.key === "Delete" || e.key === "Backspace") && spec) {
      e.preventDefault()
      void save(at, "")
    } else if (spec?.kind === "text" && e.key.length === 1) {
      // 文字のセルは、打ち始めるとそのまま直す（Excel と同じく、今の値を置き換える）
      e.preventDefault()
      startEdit(at, e.key)
    } else if (move(at, e.key, e.shiftKey)) {
      e.preventDefault()
    }
  }

  // 選んでいるセルが絞り込みで消えたら、選びなおす
  const activeShown = active && rows.some((r) => r.id === active.row) && visible.some((c) => c.id === active.col) ? active : null
  const entry: At | null = activeShown ?? (rows[0] && visible[0] ? { row: rows[0].id, col: visible[0].id } : null)

  return (
    <div ref={scrollRef} className="hidden max-h-[calc(100dvh-14rem)] overflow-auto rounded-xl border bg-card sm:block">
      <table role="grid" aria-label="手続" className="w-full table-fixed border-separate border-spacing-0 text-xs" style={{ minWidth: tableWidth }} data-testid="fit-table">
        <colgroup>
          {visible.map((c) => (
            <col key={c.id} style={{ width: c.getSize() }} />
          ))}
        </colgroup>
        <TableHeader className="sticky top-0 z-20 bg-muted">
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id} className="hover:bg-transparent">
              {hg.headers.map((h) => {
                const sorted = h.column.getIsSorted()
                return (
                  <TableHead
                    key={h.id}
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                    className={cn(
                      "relative h-auto border-b bg-muted py-2 pr-2.5 pl-2 align-bottom text-xs whitespace-normal text-muted-foreground pointer-coarse:pr-5",
                      h.column.id === "number" && "sticky left-0 z-30",
                    )}
                  >
                    <button type="button" className="inline-flex items-end gap-1 text-left font-medium hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                      <span>
                        <table.FlexRender header={h} />
                        {EDITABLE_CELLS[h.column.id] && <span className="sr-only">（直せる）</span>}
                      </span>
                      {sorted === "asc" ? <ArrowUp className="size-3 shrink-0" /> : sorted === "desc" ? <ArrowDown className="size-3 shrink-0" /> : <ArrowUpDown className="size-3 shrink-0 opacity-40" />}
                    </button>
                    <ResizeHandle header={h} label={headerText(h.column)} scrollRef={scrollRef} />
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className="border-0 hover:bg-transparent" data-testid="fit-row">
              {row.getVisibleCells().map((cell) => {
                const at = { row: row.id, col: cell.column.id }
                const spec = EDITABLE_CELLS[at.col]
                const isActive = activeShown?.row === at.row && activeShown.col === at.col
                const isEditing = editing?.row === at.row && editing.col === at.col
                const key = cellKey(at)
                return (
                  <TableCell
                    key={cell.id}
                    role="gridcell"
                    aria-selected={isActive}
                    aria-readonly={spec ? undefined : true}
                    tabIndex={entry?.row === at.row && entry.col === at.col ? 0 : -1}
                    data-row={at.row}
                    data-col={at.col}
                    data-testid={spec ? "fit-cell" : undefined}
                    onFocus={(e) => {
                      if (e.target === e.currentTarget) setActive(at)
                    }}
                    onDoubleClick={() => spec && startEdit(at)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget) onCellKeyDown(e, at)
                    }}
                    className={cn(
                      "border-b px-2 py-1.5 align-top text-xs whitespace-normal break-words outline-none",
                      spec && "cursor-cell",
                      isActive && "shadow-[inset_0_0_0_2px_var(--color-ring)]",
                      isEditing && "p-0",
                      cell.column.id === "number" && "sticky left-0 z-10 bg-card",
                      cell.column.id === "alerts" && row.original.alerts[0]?.level === "danger" && "bg-red-50 dark:bg-red-950/40",
                      cell.column.id === "alerts" && row.original.alerts[0]?.level === "warn" && "bg-amber-50 dark:bg-amber-950/40",
                    )}
                  >
                    {isEditing && spec ? (
                      <CellInput spec={spec} value={editing.draft} onChange={(draft) => setEditing({ ...editing, draft })} onDone={finishEdit} />
                    ) : pending.has(key) ? (
                      <span className="text-muted-foreground" aria-busy>
                        {spec?.kind === "date" ? formatDate(pending.get(key) ?? undefined) : spec?.options ? spec.options[pending.get(key) ?? ""] : pending.get(key)}
                      </span>
                    ) : (
                      <table.FlexRender cell={cell} />
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  )
}

/** セルの入力欄。日付は日付の欄、申請区分は選ぶ欄。onDone(true) で決める、onDone(false) でやめる（then はそのあとに動く向き。外を押して終えたら null） */
function CellInput({ spec, value, onChange, onDone }: { spec: EditableCell; value: string; onChange: (v: string) => void; onDone: (commit: boolean, then: CellMove | null) => void }) {
  const finished = useRef(false)
  const finish = (commit: boolean, then: CellMove | null) => {
    if (finished.current) return
    finished.current = true
    onDone(commit, then)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      finish(true, { key: e.shiftKey ? "ArrowUp" : "ArrowDown", shift: false })
    } else if (e.key === "Tab") {
      e.preventDefault()
      finish(true, { key: "Tab", shift: e.shiftKey })
    } else if (e.key === "Escape") {
      e.preventDefault()
      finish(false, { shift: false })
    }
  }
  const className = "h-8 w-full min-w-0 bg-background px-2 text-xs outline-none ring-2 ring-ring ring-inset"
  if (spec.kind === "select")
    return (
      <select
        autoFocus
        aria-label="セルの値"
        className={className}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => finish(true, null)}
        onKeyDown={onKeyDown}
      >
        {Object.entries(spec.options ?? {}).map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    )
  return (
    <input
      autoFocus
      aria-label="セルの値"
      type={spec.kind === "date" ? "date" : "text"}
      maxLength={spec.max}
      className={cn(className, spec.kind === "date" && "num")}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => finish(true, null)}
      onKeyDown={onKeyDown}
    />
  )
}
