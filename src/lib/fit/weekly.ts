import { CLOSE_REASON_LABELS, DEFECT_PARTY_LABELS, PROCEDURE_KIND_LABELS, type CloseReason, type DefectKind, type DefectParty, type ProcedureKind } from "./types"
import { acceptedOnOf, bookNumber } from "./procedure"

/**
 * SHARP への週次の案件表（2026-12-02 の打ち合わせで決めた、SHARP の修正版の列の順。1行＝1手続）。
 * 請求のこと（請求書発行日）は載せない。出した行は記録に残し、次に出すときに前回から変わったセルへ印を付ける
 */
export const WEEKLY_COLUMNS = [
  "申請区分",
  "顧客名",
  "貴社\n管理番号",
  "COCORO POWER\n共通ID",
  "ビルダー名",
  "貴社\n受付日",
  "貴社\n受任日",
  "申請日",
  "申請ID",
  "事業者ID",
  "設備ID",
  "認定日",
  "完了通知日",
  "不備内容",
  "現在状況",
] as const

/** 日付の列（Excel では日付のセルにする） */
export const WEEKLY_DATE_COLUMNS: ReadonlySet<number> = new Set([5, 6, 7, 11, 12])

const COMPLETED_COLUMN = WEEKLY_COLUMNS.indexOf("完了通知日")
const STATUS_COLUMN = WEEKLY_COLUMNS.indexOf("現在状況")

export type WeeklyValues = (string | null)[]

export type WeeklySource = {
  id: string
  kind: ProcedureKind
  bookYear: number
  seq: number
  receivedOn: string
  poaReceivedOn: string | null
  appliedOn: string | null
  applicationId: string
  businessId: string
  approvedOn: string | null
  facilityId: string
  completedOn: string | null
  onHold: boolean
  closeReason: CloseReason | null
  case: { commonId: string | null; name: string; builder: string }
  /** まだ済んでいない不備・補正 */
  openDefects: { kind: DefectKind; content: string; requestedTo: DefectParty | null }[]
}

const orNull = (v: string | null | undefined) => (v ? v : null)

/**
 * 現在状況（不備・補正・保留のときと、途中で終わったときだけ書く）。
 * 例：「補正対応中（お客様へ確認中）」「保留」「中止」。保留の理由は事務所の中のメモなので SHARP には出さない
 */
export function weeklyStatus(p: Pick<WeeklySource, "onHold" | "closeReason" | "openDefects">): string | null {
  if (p.closeReason) return CLOSE_REASON_LABELS[p.closeReason]
  if (p.onHold) return "保留"
  if (p.openDefects.length === 0) return null
  const label = p.openDefects.some((d) => d.kind === "after") ? "補正対応中" : "不備対応中"
  const parties = [...new Set(p.openDefects.flatMap((d) => (d.requestedTo ? [DEFECT_PARTY_LABELS[d.requestedTo]] : [])))]
  return parties.length ? `${label}（${parties.join("・")}へ確認中）` : label
}

/** 案件表の1行の値（日付は YYYY-MM-DD のまま。空は null） */
export function weeklyValues(p: WeeklySource): WeeklyValues {
  return [
    PROCEDURE_KIND_LABELS[p.kind],
    p.case.name,
    bookNumber(p.bookYear, p.seq),
    orNull(p.case.commonId),
    orNull(p.case.builder),
    p.receivedOn,
    acceptedOnOf(p),
    orNull(p.appliedOn),
    orNull(p.applicationId),
    orNull(p.businessId),
    orNull(p.facilityId),
    orNull(p.approvedOn),
    orNull(p.completedOn),
    orNull(p.openDefects.map((d) => d.content).join("、")),
    weeklyStatus(p),
  ]
}

/** 終わった行か（完了通知を送った・中止・取下げ）。記録に残した値だけで決める */
export function isFinished(values: WeeklyValues): boolean {
  const status = values[STATUS_COLUMN]
  return values[COMPLETED_COLUMN] != null || status === CLOSE_REASON_LABELS.cancelled || status === CLOSE_REASON_LABELS.withdrawn
}

const sameValues = (a: WeeklyValues, b: WeeklyValues) => a.length === b.length && a.every((v, i) => v === b[i])

/**
 * 案件表に載せる行。進んでいる手続は全部載せる。終わった手続は、前回まだ終わっていなかったもの・前回の記録に無かったもの・
 * 前回から値が変わったもの（終わったあとに直した）だけ載せる。終わった回は「完了通知日」などに印が付いて SHARP に伝わり、次の回から外れる。
 * 記録（previous）には外した行も残しておく前提。初めて出すとき（previous が null）は、終わったものは載せない
 */
export function weeklyTargets<T extends { id: string; values: WeeklyValues }>(current: T[], previous: Record<string, WeeklyValues> | null): T[] {
  return current.filter(({ id, values }) => {
    if (!isFinished(values)) return true
    if (previous === null) return false
    const before = previous[id]
    return before === undefined || !isFinished(before) || !sameValues(before, values)
  })
}

export type WeeklyRow = {
  id: string
  values: WeeklyValues
  /** 前回の案件表に無かった行 */
  added: boolean
  /** 列ごとに、前回から変わったか（足した行はすべて false） */
  changed: boolean[]
}

/** 前回の記録（手続 id → 値）と比べる。前回が無ければ（初めて出すとき）すべて足した行 */
export function compareWeekly(current: { id: string; values: WeeklyValues }[], previous: Record<string, WeeklyValues> | null): WeeklyRow[] {
  return current.map(({ id, values }) => {
    const before = previous?.[id]
    if (!before) return { id, values, added: true, changed: values.map(() => false) }
    return { id, values, added: false, changed: values.map((v, i) => (before[i] ?? null) !== v) }
  })
}

/** 今の行と前回の記録が同じか（手続も値も）。同じなら出しても記録を足さず、前回の案件表を出し直す（2回押しても前回と比べた表が消えない） */
export function sameRecord(current: Record<string, WeeklyValues>, previous: Record<string, WeeklyValues> | null): boolean {
  if (previous === null) return false
  const ids = Object.keys(current)
  return ids.length === Object.keys(previous).length && ids.every((id) => previous[id] !== undefined && sameValues(previous[id], current[id]!))
}

/** 「前回からの変更」のシートに出す行（足した行と、どこかのセルが変わった行） */
export const isUpdated = (r: WeeklyRow) => r.added || r.changed.some(Boolean)
