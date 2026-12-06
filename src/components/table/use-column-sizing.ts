import type { ColumnSizingState, Updater } from "@tanstack/react-table"
import { useStoredState } from "@/lib/use-stored-state"

/** 列の幅を整数の px にそろえる（ドラッグで出る端数を覚えない） */
export const roundSizing = (sizing: ColumnSizingState): ColumnSizingState => Object.fromEntries(Object.entries(sizing).map(([id, w]) => [id, Math.round(w)]))

/** 表の列の幅を端末ごとに覚える。useTable の state.columnSizing と onColumnSizingChange に渡す */
export function useStoredColumnSizing(key: string) {
  const [columnSizing, setColumnSizing] = useStoredState<ColumnSizingState>(key, {})
  const onColumnSizingChange = (u: Updater<ColumnSizingState>) => setColumnSizing((old) => roundSizing(typeof u === "function" ? u(old) : u))
  return [columnSizing, onColumnSizingChange] as const
}
