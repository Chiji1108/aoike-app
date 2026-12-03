import { formatDate } from "./fit/procedure"

/**
 * その場で直せる表（components/table/editable-grid.tsx）のセルの決まり。
 * 画面で先に分かる間違い（空にできない・長すぎる・日付の形・選択肢）だけを見る。保存のときの確かめはサーバーで
 */

export type CellKind = "text" | "date" | "select"

export type CellSpec = {
  kind: CellKind
  /** 空にできない */
  required?: boolean
  /** 文字の上限（サーバーと同じ） */
  max?: number
  /** 選ぶ欄の選択肢（値 → 画面の言葉） */
  options?: Readonly<Record<string, string>>
}

export type ParsedCell = { ok: true; value: string | null } | { ok: false; message: string }

/**
 * 入れた文字を保存する値にする。日付の空は null、文字の空は ""。
 * 選ぶ欄は選択肢の値だけ
 */
export function parseCell(cell: CellSpec, input: string): ParsedCell {
  const text = input.trim()
  if (text === "") {
    if (cell.required) return { ok: false, message: "空にはできません" }
    return { ok: true, value: cell.kind === "date" ? null : "" }
  }
  switch (cell.kind) {
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? { ok: true, value: text } : { ok: false, message: "日付の形が違います" }
    case "select":
      return cell.options && text in cell.options ? { ok: true, value: text } : { ok: false, message: "選択肢から選んでください" }
    case "text":
      return cell.max !== undefined && text.length > cell.max ? { ok: false, message: `${cell.max}文字以内で入力してください` } : { ok: true, value: text }
  }
}

/** 今の値と同じか（null と "" は同じ「空」） */
export const sameCell = (a: string | null | undefined, b: string | null | undefined) => (a ?? "") === (b ?? "")

/** 保存している間にセルに見せる値 */
export function showCell(cell: CellSpec, value: string | null): string {
  if (value === null) return ""
  if (cell.kind === "date") return formatDate(value)
  return cell.options?.[value] ?? value
}

export type GridMove = { row: number; col: number }

/** 矢印・Tab で選ぶセルを動かす（表の端で止まる） */
export function moveCell(at: GridMove, key: string, shift: boolean, size: { rows: number; cols: number }): GridMove | null {
  const clamp = (v: number, n: number) => Math.min(n - 1, Math.max(0, v))
  switch (key) {
    case "ArrowUp":
      return { row: clamp(at.row - 1, size.rows), col: at.col }
    case "ArrowDown":
      return { row: clamp(at.row + 1, size.rows), col: at.col }
    case "ArrowLeft":
      return { row: at.row, col: clamp(at.col - 1, size.cols) }
    case "ArrowRight":
      return { row: at.row, col: clamp(at.col + 1, size.cols) }
    case "Tab":
      return { row: at.row, col: clamp(at.col + (shift ? -1 : 1), size.cols) }
    case "Home":
      return { row: at.row, col: 0 }
    case "End":
      return { row: at.row, col: size.cols - 1 }
    default:
      return null
  }
}
