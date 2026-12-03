import { PROCEDURE_KINDS, PROCEDURE_KIND_LABELS } from "./types"

/**
 * 手続の一覧の、その場で直せるセル（Kintone・Airtable のように、セルを選んで Enter かダブルクリックで直す）。
 * 直した値は案件の画面と同じサーバー関数で保存するので、変更の履歴にも残り、サーバーの確かめ（受付日の年・認定通知書の保存など）もそのまま効く。
 * ここでは、画面で先に分かる間違い（空にできない・長すぎる・日付の形）だけを見る
 */

export type CellKind = "text" | "date" | "select"

export type EditableCell = {
  /** 案件の項目か、手続の項目か */
  target: "case" | "procedure"
  field: string
  kind: CellKind
  /** 空にできない */
  required?: boolean
  /** 文字の上限（サーバーと同じ） */
  max?: number
  /** 選ぶ欄の選択肢（値 → 画面の言葉） */
  options?: Readonly<Record<string, string>>
}

/** 列 id → 直し方。ここに無い列（番号・状況・注意・受任日・不備内容）は、ほかの値から決まるので直せない */
export const EDITABLE_CELLS: Readonly<Record<string, EditableCell>> = {
  kind: { target: "procedure", field: "kind", kind: "select", required: true, options: Object.fromEntries(PROCEDURE_KINDS.map((k) => [k, PROCEDURE_KIND_LABELS[k]])) },
  commonId: { target: "case", field: "commonId", kind: "text", max: 30 },
  name: { target: "case", field: "name", kind: "text", required: true, max: 100 },
  builder: { target: "case", field: "builder", kind: "text", max: 100 },
  receivedOn: { target: "procedure", field: "receivedOn", kind: "date", required: true },
  poaReceivedOn: { target: "procedure", field: "poaReceivedOn", kind: "date" },
  appliedOn: { target: "procedure", field: "appliedOn", kind: "date" },
  applicationId: { target: "procedure", field: "applicationId", kind: "text", max: 50 },
  businessId: { target: "procedure", field: "businessId", kind: "text", max: 50 },
  approvedOn: { target: "procedure", field: "approvedOn", kind: "date" },
  facilityId: { target: "procedure", field: "facilityId", kind: "text", max: 50 },
  completedOn: { target: "procedure", field: "completedOn", kind: "date" },
  invoicedOn: { target: "procedure", field: "invoicedOn", kind: "date" },
}

export type ParsedCell = { ok: true; value: string | null } | { ok: false; message: string }

/**
 * 入れた文字を保存する値にする。日付の空は null、文字の空は ""（共通ID の空はサーバーで null にする）。
 * 選ぶ欄は選択肢の値だけ
 */
export function parseCell(cell: EditableCell, input: string): ParsedCell {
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
