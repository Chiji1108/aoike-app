import type { CellSpec } from "../grid"
import { PROCEDURE_KINDS, PROCEDURE_KIND_LABELS } from "./types"

/**
 * 手続の一覧の、その場で直せるセル。直した値は案件の画面と同じサーバー関数で保存するので、変更の履歴にも残り、
 * サーバーの確かめ（受付日の年・認定通知書の保存など）もそのまま効く
 */

export type EditableCell = CellSpec & {
  /** 案件の項目か、手続の項目か */
  target: "case" | "procedure"
  field: string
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
