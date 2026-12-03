import { Subscribe, type Column_ColumnSizing, type columnResizingState, type Header_ColumnResizing, type SubscribeSource, type Table_ColumnSizing } from "@tanstack/react-table"
import { cn } from "@/lib/utils"

/** 職員が変えられる列の幅の下限と上限（px）。下限は見出しの名前と ▼ がまだ読める幅、上限は横に2画面ぶんにならない幅 */
export const MIN_WIDTH = 48
export const MAX_WIDTH = 640
/** 列の幅のつまみで矢印キーを1回押したときに変える幅（px。Shift を押しながらは大きく） */
const KEY_STEP = 16
const KEY_STEP_LARGE = 64

/**
 * 見出しの右端の境目（列の幅のつまみ。Excel と同じ）。ドラッグで幅を変え、ダブルクリック・Home で元の幅（WIDTH）に戻す。
 * フォーカスして ←→ でも変えられる（Shift を押しながらは大きく）。タッチでも引ける（指で押しやすいように幅を広げ、引く間は表をスクロールさせない）。
 * ドラッグの間は TanStack Table の columnResizing だけを読み、このつまみだけを描き直して、表の高さの線を動かす（幅は離したときに決める）
 */
/** つまみが使う見出しの形（列の幅と、引いて変える機能を入れた表の見出し。表ごとに機能の組み合わせが違うので、使うところだけで受ける） */
export type ResizableHeader = Pick<Header_ColumnResizing, "getResizeHandler"> & {
  column: Pick<Column_ColumnSizing, "getSize" | "resetSize"> & {
    id: string
    columnDef: { minSize?: number }
    table: Pick<Table_ColumnSizing, "setColumnSizing"> & { atoms: { columnResizing: SubscribeSource<columnResizingState> } }
  }
}

export function ResizeHandle({
  header,
  label,
  scrollRef,
}: {
  header: ResizableHeader
  label: string
  scrollRef: React.RefObject<HTMLDivElement | null>
}) {
  const column = header.column
  const size = column.getSize()
  const min = column.columnDef.minSize ?? MIN_WIDTH
  const clamp = (w: number) => Math.min(MAX_WIDTH, Math.max(min, w))
  const resize = header.getResizeHandler()
  /** ドラッグの間に線を動かす量（離したときの幅と同じく下限・上限で止める） */
  const shift = (delta: number) => clamp(size + delta) - size
  const setSize = (next: number) => column.table.setColumnSizing((old) => ({ ...old, [column.id]: clamp(next) }))
  return (
    <Subscribe source={column.table.atoms.columnResizing} selector={(r) => (r.isResizingColumn === column.id ? (r.deltaOffset ?? 0) : null)}>
      {(delta) => (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`${label}の列の幅`}
          aria-valuenow={size}
          aria-valuemin={min}
          aria-valuemax={MAX_WIDTH}
          tabIndex={0}
          title="ドラッグで列の幅を変える（ダブルクリックで元の幅）"
          data-testid="column-resizer"
          data-column={column.id}
          data-resizing={delta !== null ? "1" : undefined}
          className="group/resize absolute inset-y-0 right-0 z-10 flex w-2.5 cursor-col-resize touch-none justify-end outline-none select-none pointer-coarse:w-5"
          // 左ボタンだけで引く。押した直後に文字を選び始めない（ドラッグの間にセルの文字が選ばれない）。
          // 選び始めを止めるとフォーカスも移らないので、自分で移す（押したあと ←→ で続けて変えられる）
          onMouseDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.currentTarget.focus({ preventScroll: true })
            resize(e)
          }}
          onTouchStart={resize}
          onDoubleClick={() => column.resetSize()}
          onKeyDown={(e) => {
            // Alt・Cmd・Ctrl と一緒の矢印はブラウザの操作（戻る・行頭など）に渡す
            if (e.altKey || e.metaKey || e.ctrlKey) return
            const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP
            if (e.key === "ArrowLeft") setSize(size - step)
            else if (e.key === "ArrowRight") setSize(size + step)
            else if (e.key === "Home") column.resetSize()
            else return
            e.preventDefault()
          }}
          style={delta !== null ? { transform: `translateX(${shift(delta)}px)` } : undefined}
        >
          {/* 見える線: ふだんは細い灰色、マウスを乗せる・フォーカス・ドラッグの間は色を付け、ドラッグの間は表の見えている高さまで伸ばす */}
          <span
            aria-hidden
            className={cn(
              "w-px bg-border group-hover/resize:w-0.5 group-hover/resize:bg-primary group-focus-visible/resize:w-0.5 group-focus-visible/resize:bg-primary",
              delta !== null ? "w-0.5 bg-primary" : "h-full",
            )}
            style={delta !== null ? { height: scrollRef.current?.clientHeight } : undefined}
          />
        </div>
      )}
    </Subscribe>
  )
}
