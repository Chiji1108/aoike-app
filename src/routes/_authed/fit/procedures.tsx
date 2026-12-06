import { useMemo, useState } from "react"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { createColumnHelper, useTable, type ColumnSizingState, type ColumnVisibilityState, type SortingState } from "@tanstack/react-table"
import { Columns3, Plus, Search, Sun } from "lucide-react"
import { z } from "zod"
import { AppShell, FIT } from "@/components/app-shell"
import { AlertText } from "@/components/fit/alert-text"
import { StatusBadge } from "@/components/fit/status-badge"
import { EditableGrid, gridFeatures as features } from "@/components/table/editable-grid"
import { GridEmpty, GridHelp, GridTitle, GridToolbar } from "@/components/table/grid-page"
import { MAX_WIDTH, MIN_WIDTH } from "@/components/table/resize-handle"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { FIT_NAME } from "@/lib/constants"
import { alertsOf, sortAlerts, type Alert } from "@/lib/fit/alerts"
import { EDITABLE_CELLS } from "@/lib/fit/grid"
import { PROCEDURE_STATUSES, PROCEDURE_STATUS_LABELS, acceptedOnOf, bookNumber, countByStatus, formatDate, statusOf, type ProcedureStatus } from "@/lib/fit/procedure"
import { PROCEDURE_KINDS, PROCEDURE_KIND_LABELS, type ProcedureKind } from "@/lib/fit/types"
import { todayIso } from "@/lib/period"
import { useStoredState } from "@/lib/use-stored-state"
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
    <AppShell tool={FIT} fill>
      <GridToolbar>
        <GridTitle>手続</GridTitle>
        <GridHelp testId="fit-help">
          <p>1行が1つの手続（SHARP の案件表の1行）です。状況は日付と印から決まります。</p>
          <p>セルを選んで Enter かダブルクリックで直せます（Enter で決めて下へ、Tab で右へ、Escape でやめる）。文字のセルは、そのまま打ち始めても直せます。Delete で空にします。</p>
          <p>事件簿番号を押すと、案件の画面を開きます。見出しを押すと並べ替え、見出しの右端を引くと列の幅を変えられます。</p>
        </GridHelp>
        <div className="relative order-last w-full sm:order-none sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 pl-8" placeholder="共通ID・氏名・フリガナ・申請ID・設備ID" aria-label="探す" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="fit-search" />
        </div>
        <NativeSelect
          aria-label="状況"
          value={status}
          onChange={(e) => void navigate({ search: (s) => ({ ...s, status: e.target.value === "open" ? undefined : (e.target.value as ProcedureStatus | "all") }), replace: true })}
          className="w-40 [&_select]:h-8"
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
        <label className="flex items-center gap-1.5 text-sm whitespace-nowrap">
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
        <Button render={<Link to="/fit/new" />} nativeButton={false} size="sm" data-testid="fit-new">
          <Plus />
          申込を受け付ける
        </Button>
      </GridToolbar>

      {rows.length === 0 ? (
        <GridEmpty icon={<Sun />} title="まだ手続がありません">
          申込書が届いたら「申込を受け付ける」から登録します。事件簿の番号はそのときに付きます。
        </GridEmpty>
      ) : (
        <>
          {/* スマホではカード（表は横に長いので） */}
          <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-auto p-4 sm:hidden" data-testid="fit-cards">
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
          <EditableGrid
            table={table}
            rows={shown}
            label="手続"
            specOf={(_, c) => EDITABLE_CELLS[c]}
            editableColumns={EDITABLE_COLUMNS}
            rawOf={rawOf}
            save={saveCell}
            rowLabel={(r) => r.number}
            stickyColumns={STICKY_COLUMNS}
            cellClassName={(r, c) => c === "alerts" && ALERT_CELL[r.alerts[0]?.level ?? "info"]}
            testIds={{ table: "fit-table", row: "fit-row", cell: "fit-cell" }}
          />
        </>
      )}
    </AppShell>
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

/** 直したセルを保存する。案件の画面と同じサーバー関数なので、変更の履歴に残り、サーバーの確かめもそのまま効く */
function saveCell(r: Row, col: string, value: string | null) {
  const cell = EDITABLE_CELLS[col]
  if (cell.target === "case") return updateCaseFn({ data: { id: r.caseId, fitCase: { [cell.field]: value } } })
  return updateProcedureFn({ data: { id: r.id, patch: { [cell.field]: value } } })
}
