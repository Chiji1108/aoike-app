import type { CellSpec } from "../grid"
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
