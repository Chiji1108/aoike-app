import { useRef, useState } from "react"
import { useRouter } from "@tanstack/react-router"
import {
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  type ReactTable,
  type RowData,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil } from "lucide-react"
import { toast } from "sonner"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorMessage } from "@/lib/errors"
import { moveCell, parseCell, sameCell, showCell, type CellSpec } from "@/lib/grid"
import { cn } from "@/lib/utils"
import { ResizeHandle } from "./resize-handle"

/** その場で直せる表の機能（表示する列・列の幅・並べ替え）。この表を使う画面は、この機能で useTable する */
export const gridFeatures = tableFeatures({
  columnVisibilityFeature,
  columnSizingFeature,
  columnResizingFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})

export type GridTable<T extends RowData> = ReactTable<typeof gridFeatures, T>
type GridRow<T extends RowData> = ReturnType<GridTable<T>["getRowModel"]>["rows"][number]
type At = { row: string; col: string }
type Editing = At & { draft: string }
/** 直し終えたあとに選ぶ向き（key が無ければ同じセル） */
type CellMove = { key?: string; shift: boolean }

/** 見出しの言葉（知らせ・読み上げ用。見出しの改行は空白に） */
export const headerText = (c: { columnDef: { header?: unknown }; id: string }) => (typeof c.columnDef.header === "string" ? c.columnDef.header.replaceAll("\n", " ") : c.id)

export type EditableGridProps<T extends RowData> = {
  table: GridTable<T>
  rows: GridRow<T>[]
  /** 表の名前（読み上げ） */
  label: string
  /** このセルの直し方（直せないセルは undefined。行によって変えてよい） */
  specOf: (row: T, col: string) => CellSpec | undefined
  /** 見出しに「直せる」と添える列 */
  editableColumns: ReadonlySet<string>
  /** セルの今の値（直すときの下書きのもと） */
  rawOf: (row: T, col: string) => string | null
  /** 保存する（確かめた値。今と同じなら呼ばない）。済んだら表を読み直す */
  save: (row: T, col: string, value: string | null) => Promise<unknown>
  /** 知らせの頭に付ける、行の名前（事件簿番号など） */
  rowLabel: (row: T) => string
  /** 左に貼り付ける列（Excel のウィンドウ枠の固定。表の頭から続く列だけ。横にスクロールしても見える） */
  stickyColumns?: readonly string[]
  cellClassName?: (row: T, col: string) => string | false | undefined
  testIds?: { table?: string; row?: string; cell?: string }
}

/**
 * その場で直せる表（Kintone・Airtable のように）。セルを押す・矢印で選び、Enter・F2・ダブルクリックで直す（文字のセルはそのまま打ち始めてもよい）。
 * Enter で決めて下へ、Tab で決めて右へ、Escape でやめる。Delete で空にする。直せないセルの Enter は、中のリンクを開く。
 * 表は1つの Tab の止まり場所（中は矢印で動く）。見出しで並べ替え、見出しの右端で列の幅を変える。
 * 表は親の残りの高さいっぱいに広がり（親は縦に並べる flex）、中でスクロールする。見出しの行は上に、stickyColumns は左に貼り付く。
 * 直せる列は見出しに鉛筆の印、直せるセルはマウスを乗せる・選ぶと鉛筆の印が出る。選んでいるセルをもう一度押しても直せる。
 * 保存したら「保存しました」と出し、そこから元に戻せる。保存できなかったセルは赤く縁取り、マウスを乗せると理由が出る
 */
export function EditableGrid<T extends RowData>({ table, rows, label, specOf, editableColumns, rawOf, save: saveValue, rowLabel, stickyColumns = [], cellClassName, testIds = {} }: EditableGridProps<T>) {
  const router = useRouter()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<At | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  /** 保存できなかったセル → 理由（直して保存できたら消す） */
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(new Map())
  /** 保存している間に見せる値（セル → 入れた値） */
  const [pending, setPending] = useState<ReadonlyMap<string, string | null>>(new Map())
  const visible = table.getVisibleLeafColumns()
  const tableWidth = visible.reduce((a, c) => a + c.getSize(), 0)
  const cellKey = (at: At) => `${at.row}:${at.col}`
  // 貼り付ける列の左からの位置（頭から続くものだけ）
  const stickyLeft = new Map<string, number>()
  for (let i = 0, left = 0; i < visible.length && stickyColumns.includes(visible[i].id); left += visible[i].getSize(), i++) stickyLeft.set(visible[i].id, left)
  const lastSticky = [...stickyLeft.keys()].at(-1)
  const stickyStyle = (id: string) => (stickyLeft.has(id) ? { left: stickyLeft.get(id) } : undefined)
  /** 貼り付けた列の右端に、境目の線（横にスクロールしたとき、下を流れる列と分ける） */
  const stickyClass = (id: string) => stickyLeft.has(id) && cn("sticky", id === lastSticky && "border-r")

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

  const rowOf = (id: string) => rows.find((x) => x.id === id)?.original
  const specAt = (at: At) => {
    const r = rowOf(at.row)
    return r === undefined ? undefined : specOf(r, at.col)
  }

  function clearError(key: string) {
    setErrors((m) => {
      if (!m.has(key)) return m
      const next = new Map(m)
      next.delete(key)
      return next
    })
  }

  function startEdit(at: At, draft?: string) {
    const r = rowOf(at.row)
    if (r === undefined || !specOf(r, at.col)) return
    setActive(at)
    setEditing({ ...at, draft: draft ?? rawOf(r, at.col) ?? "" })
  }

  /** 入れた値を保存する（今と同じなら何もしない） */
  async function save(at: At, input: string) {
    const r = rowOf(at.row)
    const spec = r === undefined ? undefined : specOf(r, at.col)
    if (r === undefined || !spec) return
    const column = visible.find((c) => c.id === at.col)
    const name = `${rowLabel(r)} の${column ? headerText(column) : at.col}`
    const key = cellKey(at)
    const fail = (message: string) => {
      setErrors((m) => new Map(m).set(key, message))
      toast.error(`${name}：${message}`)
    }
    const parsed = parseCell(spec, input)
    if (!parsed.ok) return fail(parsed.message)
    const before = rawOf(r, at.col)
    if (sameCell(parsed.value, before)) return clearError(key)
    setPending((m) => new Map(m).set(key, parsed.value))
    try {
      await saveValue(r, at.col, parsed.value)
      await router.invalidate()
      clearError(key)
      // 知らせはセルごとに1つ（同じセルをまた直したら置き換える。古い「元に戻す」で新しい値を消さないように）
      const toastId = `grid-save:${key}`
      toast.success(`${name}を保存しました`, {
        id: toastId,
        action: {
          label: "元に戻す",
          onClick: () =>
            void saveValue(r, at.col, before)
              .then(() => router.invalidate())
              .then(() => toast.success(`${name}を元に戻しました`))
              .catch((e: unknown) => toast.error(`${name}：${errorMessage(e)}`)),
        },
      })
    } catch (e) {
      fail(errorMessage(e))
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
    const spec = specAt(at)
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault()
      // 直せないセルの Enter は、中のリンクを開く（リンクは Tab で1つずつ回らないように、表の外からは選ばせない）
      if (spec) startEdit(at)
      else if (e.key === "Enter") e.currentTarget.querySelector("a")?.click()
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
    <div ref={scrollRef} className="hidden min-h-0 flex-1 overflow-auto bg-card sm:block">
      <table role="grid" aria-label={label} className="w-full table-fixed border-separate border-spacing-0 text-xs" style={{ minWidth: tableWidth }} data-testid={testIds.table}>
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
                    style={stickyStyle(h.column.id)}
                    className={cn(
                      "h-auto border-b bg-muted py-2 pr-2.5 pl-2 align-bottom text-xs whitespace-normal text-muted-foreground pointer-coarse:pr-5",
                      stickyClass(h.column.id) ? [stickyClass(h.column.id), "z-30"] : "relative",
                    )}
                  >
                    <button type="button" className="inline-flex items-end gap-1 text-left font-medium hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                      <span className="whitespace-pre-line">
                        <table.FlexRender header={h} />
                        {editableColumns.has(h.column.id) && (
                          <>
                            <Pencil aria-hidden className="ml-1 inline size-3 align-[-1px] text-brand" />
                            <span className="sr-only">（直せる）</span>
                          </>
                        )}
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
            <TableRow key={row.id} className="group/row border-0 hover:bg-transparent" data-testid={testIds.row}>
              {row.getVisibleCells().map((cell) => {
                const at = { row: row.id, col: cell.column.id }
                const spec = specOf(row.original, at.col)
                const isActive = activeShown?.row === at.row && activeShown.col === at.col
                const isEditing = editing?.row === at.row && editing.col === at.col
                const key = cellKey(at)
                const error = errors.get(key)
                return (
                  <TableCell
                    key={cell.id}
                    role="gridcell"
                    aria-selected={isActive}
                    aria-readonly={spec ? undefined : true}
                    tabIndex={entry?.row === at.row && entry.col === at.col ? 0 : -1}
                    data-row={at.row}
                    data-col={at.col}
                    data-testid={spec ? testIds.cell : undefined}
                    style={stickyStyle(at.col)}
                    onFocus={(e) => {
                      if (e.target === e.currentTarget) setActive(at)
                    }}
                    title={error}
                    aria-invalid={error ? true : undefined}
                    // 選んでいるセルをもう一度押したら直す（Excel・Airtable と同じ手の動き）
                    onMouseDown={(e) => {
                      if (document.activeElement === e.currentTarget && spec && !isEditing && e.button === 0 && !(e.target instanceof HTMLElement && e.target.closest("a"))) {
                        e.preventDefault()
                        startEdit(at)
                      }
                    }}
                    onDoubleClick={() => spec && startEdit(at)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget) onCellKeyDown(e, at)
                    }}
                    className={cn(
                      "group/cell border-b px-2 py-1.5 align-top text-xs whitespace-normal break-words outline-none",
                      spec && "cursor-cell",
                      stickyClass(at.col) ? [stickyClass(at.col), "z-10 bg-card"] : "relative",
                      // マウスを乗せた行に色を重ねる（セルの色の上に重ねるので、直せるセルの色も見える）
                      "group-hover/row:bg-[image:linear-gradient(color-mix(in_oklab,var(--color-foreground)_5%,transparent),color-mix(in_oklab,var(--color-foreground)_5%,transparent))]",
                      isActive && "shadow-[inset_0_0_0_2px_var(--color-ring)]",
                      error && "shadow-[inset_0_0_0_2px_var(--color-destructive)]",
                      isEditing && "p-0",
                      cellClassName?.(row.original, at.col),
                    )}
                  >
                    {isEditing && spec ? (
                      <CellInput spec={spec} value={editing.draft} onChange={(draft) => setEditing({ ...editing, draft })} onDone={finishEdit} />
                    ) : pending.has(key) && spec ? (
                      <span className="text-muted-foreground" aria-busy>
                        {showCell(spec, pending.get(key) ?? null)}
                      </span>
                    ) : (
                      <>
                        <table.FlexRender cell={cell} />
                        {spec && (
                          <Pencil aria-hidden className="pointer-events-none absolute top-2 right-1.5 size-3 text-muted-foreground opacity-0 group-hover/cell:opacity-100 group-aria-selected/cell:opacity-100" />
                        )}
                      </>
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
function CellInput({ spec, value, onChange, onDone }: { spec: CellSpec; value: string; onChange: (v: string) => void; onDone: (commit: boolean, then: CellMove | null) => void }) {
  const finished = useRef(false)
  const finish = (commit: boolean, then: CellMove | null) => {
    if (finished.current) return
    finished.current = true
    onDone(commit, then)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    // 日本語入力の変換中のキー（確定の Enter・取り消しの Escape など）は、変換のためのもの。保存ややめるには使わない
    // （Safari は確定の Enter で isComposing が false になるので、keyCode 229 も見る）
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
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
