import { EQUIPMENT_KIND_LABELS, MANUAL_CHECK_LABELS, type Equipment, type ManualCheck } from "./checks"
import { formatDate, formatYen } from "./procedure"
import {
  CLOSE_REASON_LABELS,
  DEFECT_KIND_LABELS,
  DEFECT_PARTY_LABELS,
  PROCEDURE_KIND_LABELS,
  SITE_ADDRESS_KIND_LABELS,
  SPECIAL_PAYER_LABELS,
  type ChangeTarget,
} from "./types"

/** 変更の履歴の表示（項目名と値を、画面の言葉にする） */

type Kind = "text" | "date" | "bool" | "yen" | "kw" | "equipment" | "checks" | Record<string, string>

const FIELDS: Record<ChangeTarget, Record<string, [label: string, kind: Kind]>> = {
  case: {
    commonId: ["共通ID", "text"],
    name: ["お客様の氏名", "text"],
    kana: ["フリガナ", "text"],
    postalCode: ["現住所の郵便番号", "text"],
    address: ["現住所", "text"],
    phone: ["電話", "text"],
    email: ["メール", "text"],
    sitePostalCode: ["設置場所の郵便番号", "text"],
    siteAddress: ["設置場所", "text"],
    siteKana: ["設置場所のフリガナ", "text"],
    siteAddressKind: ["設置場所の書き方", SITE_ADDRESS_KIND_LABELS],
    builder: ["ビルダー", "text"],
    outputKw: ["発電出力", "kw"],
    hasBattery: ["蓄電池など", "bool"],
    sharedOwnership: ["共有名義", "bool"],
    note: ["案件の備考", "text"],
    equipment: ["設備", "equipment"],
  },
  procedure: {
    kind: ["申請区分", PROCEDURE_KIND_LABELS],
    receivedOn: ["申込書の受付日", "date"],
    poaReceivedOn: ["委任状の受付日", "date"],
    noticeOn: ["告知日", "date"],
    answeredOn: ["お客様の回答日", "date"],
    sealCertIssuedOn: ["印鑑証明の発行日", "date"],
    fee: ["報酬額", "yen"],
    special: ["特殊対応", "bool"],
    specialAmount: ["特殊対応の額", "yen"],
    specialPayer: ["特殊対応の負担", SPECIAL_PAYER_LABELS],
    specialNotifiedOn: ["特殊対応の連絡日", "date"],
    specialAnsweredOn: ["特殊対応の回答日", "date"],
    onHold: ["保留", "bool"],
    holdReason: ["保留の理由", "text"],
    appliedOn: ["申請日", "date"],
    applicationId: ["申請ID", "text"],
    approvedOn: ["認定日", "date"],
    facilityId: ["設備ID", "text"],
    businessId: ["事業者ID", "text"],
    noticeSaved: ["認定通知書を保存", "bool"],
    completedOn: ["完了通知日", "date"],
    invoicedOn: ["請求書の発行日", "date"],
    invoiceNumber: ["請求書番号", "text"],
    paidOn: ["入金日", "date"],
    closeReason: ["途中で終わった理由", CLOSE_REASON_LABELS],
    checks: ["整合性チェック", "checks"],
    note: ["手続の備考", "text"],
  },
  defect: {
    kind: ["不備の種類", DEFECT_KIND_LABELS],
    content: ["不備の内容", "text"],
    receivedOn: ["不備の連絡日", "date"],
    dueOn: ["不備の期限", "date"],
    requestedTo: ["不備の確認先", DEFECT_PARTY_LABELS],
    resolvedOn: ["不備が済んだ日", "date"],
  },
}

const TARGET_LABELS: Record<ChangeTarget, string> = { case: "案件", procedure: "手続", defect: "不備" }

function parse(raw: string | null): unknown {
  if (raw === null) return null
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

function show(kind: Kind, value: unknown): string {
  if (value === null || value === undefined || value === "") return "（空）"
  if (typeof kind === "object") return kind[String(value)] ?? String(value)
  switch (kind) {
    case "date":
      return formatDate(String(value))
    case "bool":
      return value ? "あり" : "なし"
    case "yen":
      return formatYen(Number(value))
    case "kw":
      return `${value}kW`
    case "equipment":
      return (value as Equipment[]).length === 0 ? "（空）" : (value as Equipment[]).map((e) => `${EQUIPMENT_KIND_LABELS[e.kind]} ${e.maker} ${e.model} ${e.watts}W×${e.count}`).join("、")
    case "checks":
      return (
        Object.entries(value as Partial<Record<ManualCheck, boolean>>)
          .filter(([, v]) => v)
          .map(([k]) => MANUAL_CHECK_LABELS[k as ManualCheck]?.label ?? k)
          .join("、") || "（印なし）"
      )
    default:
      return String(value)
  }
}

export type ChangeLine = { what: string; before: string | null; after: string | null }

/** 1つの変更を「何を／前／後」の文にする。足した・消したは前か後を null にする */
export function describeChange(c: { target: ChangeTarget; field: string; before: string | null; after: string | null }): ChangeLine {
  if (c.field === "_created" || c.field === "_deleted") {
    const value = parse(c.field === "_created" ? c.after : c.before)
    const detail =
      c.target === "procedure" && value && typeof value === "object"
        ? `${PROCEDURE_KIND_LABELS[(value as { kind: keyof typeof PROCEDURE_KIND_LABELS }).kind] ?? ""}（受付 ${formatDate((value as { receivedOn?: string }).receivedOn)}）`
        : String(value ?? "")
    const what = `${TARGET_LABELS[c.target]}を${c.field === "_created" ? "足した" : "消した"}`
    return c.field === "_created" ? { what, before: null, after: detail } : { what, before: detail, after: null }
  }
  const [label, kind] = FIELDS[c.target][c.field] ?? [c.field, "text" as const]
  return { what: label, before: show(kind, parse(c.before)), after: show(kind, parse(c.after)) }
}
