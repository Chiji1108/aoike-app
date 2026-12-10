import { addressPending, alertsOf, sortAlerts, type Alert, type AlertSource } from "./alerts"
import { PROCEDURE_STATUSES, acceptedOnOf, bookNumber, statusOf, type ProcedureStatus, type StatusInput } from "./procedure"
import type { FitSettings } from "./settings"

/**
 * 事務所の FIT の画面の「案件」の表の見方（左のメニュー）。1行＝1手続。
 * はじめに出す「すべて」、毎日見る「対応が要る」（期限と注意のあるもの）、進み具合・請求・終わったものの順に並べる
 */
export const FIT_VIEWS = ["all", "todo", "open", "billing", "address", "done"] as const
export type FitView = (typeof FIT_VIEWS)[number]

export const FIT_VIEW_LABELS: Record<FitView, string> = {
  todo: "対応が要る",
  open: "進行中",
  billing: "請求待ち",
  address: "住所確定待ち",
  done: "終わった",
  all: "すべて",
}

/** 見方ごとの説明（表の上と、左のメニューの title に出す） */
export const FIT_VIEW_HINTS: Record<FitView, string> = {
  todo: "期限が近いもの・過ぎたもの、不備の返事待ちなど、いま見ておく手続です（急ぐ順）",
  open: "受付から認定までの、まだ終わっていない手続です",
  billing: "完了通知を送って、まだ請求していない手続です",
  address: "地番で申請して認定された新規認定です。住居表示が決まったら事前変更届を足します",
  done: "請求した手続（入金待ちを含む）と、入金済み・中止・取下げで終わった手続です",
  all: "すべての手続です",
}

/** はじめに開く見方（探すのは開いている見方の中だけなので、どの手続も見つかる「すべて」から） */
export const DEFAULT_FIT_VIEW: FitView = "all"

const OPEN: ReadonlySet<ProcedureStatus> = new Set(PROCEDURE_STATUSES.filter((s) => s !== "notified" && s !== "invoiced" && s !== "closed"))

type SourceRow = AlertSource & Omit<StatusInput, "openCorrection"> & { case: AlertSource["case"] & { kana: string } }

/** 表の1行（サーバーの手続に、番号・状況・受任日・不備・注意を足したもの） */
export type FitRow<S extends SourceRow = SourceRow> = S & {
  number: string
  status: ProcedureStatus
  acceptedOn: string | null
  defects: string
  alerts: Alert[]
  /** 住所確定待ちか */
  addressPending: boolean
}

/** サーバーの手続から表の行を作る（today は注意の期限を決める日） */
export function fitRows<S extends SourceRow>(sources: readonly S[], settings: FitSettings, today: string): FitRow<S>[] {
  const pending = new Set(addressPending(sources).map((r) => r.id))
  return sources.map((s) => ({
    ...s,
    number: bookNumber(s.bookYear, s.seq),
    status: statusOf(s, s.openDefects),
    acceptedOn: acceptedOnOf(s),
    defects: s.openDefects.map((d) => d.content).join("、"),
    alerts: sortAlerts(alertsOf(s, settings, today)),
    addressPending: pending.has(s.id),
  }))
}

type ViewRow = Pick<FitRow, "status" | "alerts" | "addressPending">

/** その見方に入る行か */
export function inFitView(view: FitView, row: ViewRow): boolean {
  switch (view) {
    case "todo":
      return row.alerts.length > 0
    case "open":
      return OPEN.has(row.status)
    case "billing":
      return row.status === "notified"
    case "address":
      return row.addressPending
    case "done":
      return row.status === "invoiced" || row.status === "closed"
    case "all":
      return true
  }
}

/** 見方ごとの件数 */
export const countByView = (rows: readonly ViewRow[]) => Object.fromEntries(FIT_VIEWS.map((v) => [v, rows.filter((r) => inFitView(v, r)).length])) as Record<FitView, number>

const LEVEL_RANK = { danger: 0, warn: 1, info: 2 } as const

/** 対応が要るものの並び（急ぐ順：危ないもの → 期限の近いもの） */
export function byUrgency(a: Pick<FitRow, "alerts" | "number">, b: Pick<FitRow, "alerts" | "number">): number {
  const x = a.alerts[0]
  const y = b.alerts[0]
  if (!x || !y) return x ? -1 : y ? 1 : 0
  return LEVEL_RANK[x.level] - LEVEL_RANK[y.level] || (x.dueOn ?? "9999").localeCompare(y.dueOn ?? "9999") || a.number.localeCompare(b.number)
}
