import type { CellSpec } from "../grid"
import { CLOSE_REASON_LABELS } from "./types"
import { WEEKLY_COLUMNS, type WeeklyValues } from "./weekly"

/**
 * SHARP 用の画面（/sharp）。見せるのは週次の案件表と同じ15列だけ（住所・電話・保留の理由・請求・書類・変更の履歴は見せない）。
 * SHARP が書けるのは、マニュアルで SESJ が入れる項目のうち、まだ空のものだけ（共通ID・ビルダー名・事業者ID・設備ID）。
 * 顧客名は空にならないので書けない。事務所が入れた値は変えられない（直すときは事務所へ連絡してもらう）
 */

/** 案件表の列の id（WEEKLY_COLUMNS と同じ並び） */
export const SHARP_COLUMN_IDS = [
  "kind",
  "name",
  "number",
  "commonId",
  "builder",
  "receivedOn",
  "acceptedOn",
  "appliedOn",
  "applicationId",
  "businessId",
  "facilityId",
  "approvedOn",
  "completedOn",
  "defects",
  "status",
] as const satisfies readonly string[] & { length: typeof WEEKLY_COLUMNS.length }

export type SharpColumnId = (typeof SHARP_COLUMN_IDS)[number]

/** SHARP が書ける列 */
export const SHARP_WRITABLE = ["commonId", "builder", "businessId", "facilityId"] as const satisfies readonly SharpColumnId[]
export type SharpWritable = (typeof SHARP_WRITABLE)[number]

/** 書ける列の、保存する先と入力の決まり（上限はサーバーと同じ） */
export type SharpCell = CellSpec & ({ target: "case"; field: "commonId" | "builder" } | { target: "procedure"; field: "businessId" | "facilityId" })
export const SHARP_CELLS: Record<SharpWritable, SharpCell> = {
  commonId: { target: "case", field: "commonId", kind: "text", required: true, max: 30 },
  builder: { target: "case", field: "builder", kind: "text", required: true, max: 100 },
  businessId: { target: "procedure", field: "businessId", kind: "text", required: true, max: 50 },
  facilityId: { target: "procedure", field: "facilityId", kind: "text", required: true, max: 50 },
}

export const isSharpWritable = (col: string): col is SharpWritable => (SHARP_WRITABLE as readonly string[]).includes(col)

/** その列の値（案件表の値から） */
export const sharpValue = (values: WeeklyValues, col: SharpColumnId) => values[SHARP_COLUMN_IDS.indexOf(col)] ?? null

/** このセルを SHARP が書けるか（書ける列で、まだ空） */
export const sharpCanWrite = (values: WeeklyValues, col: string) => isSharpWritable(col) && sharpValue(values, col) === null

/** 案件表の絞り込み（画面の上のタブ） */
export const SHARP_VIEWS = ["open", "todo", "defects", "all"] as const
export type SharpView = (typeof SHARP_VIEWS)[number]
export const SHARP_VIEW_LABELS: Record<SharpView, string> = { open: "進行中", todo: "貴社の入力待ち", defects: "不備あり", all: "すべて" }

type SharpRow = { values: WeeklyValues; finished: boolean }

/** その絞り込みに入る行か。入力待ちは、進行中で SHARP が入れられる空の欄がある行 */
export function inSharpView(view: SharpView, row: SharpRow): boolean {
  switch (view) {
    case "open":
      return !row.finished
    case "todo":
      return !row.finished && SHARP_WRITABLE.some((c) => sharpCanWrite(row.values, c))
    case "defects":
      return sharpValue(row.values, "defects") !== null
    case "all":
      return true
  }
}

export type StageTone = "muted" | "brand" | "sky" | "emerald" | "done" | "amber" | "red"

/**
 * 状況の札（画面だけ）。案件表の「現在状況」は止まっているとき（不備・保留・中止など）しか入らないので、空のときは日付から進み具合を出す
 */
export function sharpStage(values: WeeklyValues): { label: string; tone: StageTone } {
  const status = sharpValue(values, "status")
  if (status) {
    if (Object.values(CLOSE_REASON_LABELS).includes(status)) return { label: status, tone: "muted" }
    if (status === "保留") return { label: status, tone: "amber" }
    return { label: status, tone: "red" }
  }
  if (sharpValue(values, "completedOn")) return { label: "完了", tone: "done" }
  // 届出は認定ではなく受理
  if (sharpValue(values, "approvedOn")) return { label: sharpValue(values, "kind")?.endsWith("届") ? "受理済み" : "認定済み", tone: "emerald" }
  if (sharpValue(values, "appliedOn")) return { label: "申請中", tone: "sky" }
  if (sharpValue(values, "acceptedOn")) return { label: "受任・準備中", tone: "brand" }
  return { label: "受付（委任状待ち）", tone: "muted" }
}
