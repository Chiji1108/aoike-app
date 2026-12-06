import { acceptedOnOf, type ProcedureStatus } from "./procedure"
import type { Alert } from "./alerts"
import type { ProcedureKind } from "./types"

/**
 * 手続の進み具合（受付 → 受任 → 申請 → 認定 → 完了通知 → 請求 → 入金）と、いまの状況から「次にやること」を決める。
 * 次にやることは、その段階で入れる欄だけを小さな画面で出すためのもの（全部の欄は「直す」で直す）
 */

type StepSource = {
  kind: ProcedureKind
  receivedOn: string
  poaReceivedOn: string | null
  appliedOn: string | null
  approvedOn: string | null
  completedOn: string | null
  invoicedOn: string | null
  paidOn: string | null
}

export type ProgressStep = { label: string; on: string | null }

/** 認定（新規）か完了（変更系）か。日付の欄は同じ approvedOn */
const approvalLabel = (kind: ProcedureKind) => (kind === "new" ? "認定" : "完了")

/** 進み具合の段階と、その日（まだなら null） */
export function progressSteps(p: StepSource): ProgressStep[] {
  return [
    { label: "受付", on: p.receivedOn },
    { label: "受任", on: acceptedOnOf(p) },
    { label: "申請", on: p.appliedOn },
    { label: approvalLabel(p.kind), on: p.approvedOn },
    { label: "完了通知", on: p.completedOn },
    { label: "請求", on: p.invoicedOn },
    { label: "入金", on: p.paidOn },
  ]
}

/** 次にやることで入れる欄（手続の列の名前） */
export type StepFieldKey = "poaReceivedOn" | "sealCertIssuedOn" | "answeredOn" | "appliedOn" | "applicationId" | "approvedOn" | "facilityId" | "businessId" | "completedOn" | "invoicedOn" | "invoiceNumber" | "paidOn"
export type StepField = { key: StepFieldKey; label: string; type: "date" | "text"; hint?: string }

export type NextStep = {
  /** ボタンの名前（済んだことを言う形：「申請した」） */
  action: string
  /** 入れないと進まない日付の欄（はじめは今日を入れておく） */
  main: StepField & { type: "date" }
  /** いっしょに入れられる欄（空でもよい） */
  more: StepField[]
  /** main に今の値があっても今日から始める（取り直した印鑑証明など、新しい日を入れるとき） */
  fresh?: boolean
}

/**
 * いまの状況の次にやること。保留・補正中・終わったものは無し（保留は「直す」で解き、補正は不備の欄で済ませる）
 */
export function nextStep(kind: ProcedureKind, status: ProcedureStatus): NextStep | null {
  switch (status) {
    case "received":
      return {
        action: "委任状が届いた",
        main: { key: "poaReceivedOn", label: "委任状の受付日", type: "date", hint: "申込書とそろった日が受任日。報酬額は受任日の報酬表から入ります" },
        more: [{ key: "sealCertIssuedOn", label: "印鑑証明の発行日", type: "date", hint: "申請時点で発行から3か月以内" }],
      }
    case "preparing":
      return {
        action: "申請した",
        main: { key: "appliedOn", label: "FIT 申請日", type: "date" },
        more: [{ key: "applicationId", label: "申請ID", type: "text" }],
      }
    case "applied":
      return kind === "new"
        ? {
            action: "認定された",
            main: { key: "approvedOn", label: "認定日", type: "date" },
            more: [
              { key: "facilityId", label: "設備ID", type: "text", hint: "新規は認定のときに付く" },
              { key: "businessId", label: "事業者ID", type: "text" },
            ],
          }
        : { action: "完了した", main: { key: "approvedOn", label: "完了日", type: "date" }, more: [] }
    case "approved":
      return { action: "完了通知を送った", main: { key: "completedOn", label: "完了通知日", type: "date", hint: "この日の月の請求に入る" }, more: [] }
    case "notified":
      return {
        action: "請求書を出した",
        main: { key: "invoicedOn", label: "請求書の発行日", type: "date" },
        more: [{ key: "invoiceNumber", label: "請求書番号（侍）", type: "text" }],
      }
    case "invoiced":
      return { action: "入金された", main: { key: "paidOn", label: "入金日", type: "date" }, more: [] }
    case "on_hold":
    case "correcting":
    case "closed":
      return null
  }
}

/** 注意から直す入口：その欄だけの小さな画面か、カードの中の欄（書類・不備）へ動くか */
export type AlertFix = { kind: "fields"; step: NextStep } | { kind: "scroll"; label: string; target: "documents" | "defects" }

/**
 * 注意ごとの直し方。直すことがはっきりしているものだけ出す：
 * 印鑑証明は期限切れのときだけ（近いだけなら申請すればよい）、告知は回答待ちのときだけ（7日たてば了承とみなして進める）。
 * 年度の締切は待つしかなく、動いていないものは「次にやること」で進めるので無し
 */
export function alertFix(alert: Pick<Alert, "kind" | "level" | "dueOn">, today: string): AlertFix | null {
  switch (alert.kind) {
    case "seal":
      return alert.level === "danger"
        ? {
            kind: "fields",
            step: { action: "印鑑証明を取り直した", main: { key: "sealCertIssuedOn", label: "新しい印鑑証明の発行日", type: "date", hint: "申請時点で発行から3か月以内" }, more: [], fresh: true },
          }
        : null
    case "notice":
      return alert.dueOn && today < alert.dueOn ? { kind: "fields", step: { action: "回答があった", main: { key: "answeredOn", label: "お客様の回答日", type: "date" }, more: [] } } : null
    case "correction":
      return { kind: "scroll", label: "補正を見る", target: "defects" }
    case "noticeUnsaved":
      return { kind: "scroll", label: "書類を置く", target: "documents" }
    case "deadline":
    case "stalled":
      return null
  }
}
