import { addDays } from "@/lib/period"
import { DOC_TYPE_LABELS, requiredDocs, type DocType } from "@/lib/fit/documents"
import type { ProcedureKind } from "@/lib/fit/types"
import { fitCases, fitChanges, fitDefects, fitEquipment, fitFileDownloads, fitFiles, fitProcedures, fitWeeklyReports } from "@/db/fit-schema"
import { addDefect, addFile, addProcedure, createCase, updateProcedure, type Actor, type Bucket, type CaseInput, type Db, type DefectInput, type ProcedurePatch } from "./fit-store"
import { loadSampleDoc } from "./fit-samples"

/**
 * 本番で使い始めるまで見る、お試し用の D1（FIT_DEMO_DB）のサンプル。名前・番号はすべて架空。
 * 本物の事件簿（FIT_DB）には入れない（番号が進み、事件簿・請求・案件表に混ざるため）
 */

type DemoProcedure = {
  kind: ProcedureKind
  /** 今日から何日前に受け付けたか */
  daysAgo: number
  /** 受付日から何日目に何を入れたか（日付の項目は受付日からの日数で書く） */
  dates?: Partial<Record<"poaReceivedOn" | "appliedOn" | "approvedOn" | "completedOn", number>>
  patch?: Omit<ProcedurePatch, "poaReceivedOn" | "appliedOn" | "approvedOn" | "completedOn">
  /** 置いてある書類（見本の PDF）。認定通知書を置くと「保存した」になる */
  docs?: readonly DocType[]
  /** 差し替えがあった書類（2つ目の版を置く） */
  replacedDocs?: readonly DocType[]
  defect?: Pick<DefectInput, "kind" | "content" | "requestedTo">
}

type DemoCase = { case: Pick<CaseInput, "name" | "kana"> & Partial<CaseInput>; procedures: DemoProcedure[] }

/** 申請した新規の手続に置いてある書類 */
const APPLIED_DOCS: readonly DocType[] = [...requiredDocs("new", false), "application_copy"]

export const DEMO_CASES: readonly DemoCase[] = [
  // 申込書だけ届いた（委任状待ち）。共通ID・ビルダー名が空なので、SHARP 様が入れられる
  { case: { name: "見本 一郎", kana: "ミホン イチロウ" }, procedures: [{ kind: "new", daysAgo: 3, docs: ["application_form", "building_cert", "layout", "grid_contract"] }] },
  // 受任して申請した。事業者ID・設備ID が空
  {
    case: { name: "見本 花子", kana: "ミホン ハナコ", commonId: "9000002", builder: "見本ホーム" },
    procedures: [{ kind: "new", daysAgo: 20, dates: { poaReceivedOn: 4, appliedOn: 9 }, patch: { applicationId: "A9000002" }, docs: APPLIED_DOCS }],
  },
  // 認定された（完了通知はまだ）
  {
    case: { name: "見本 次郎", kana: "ミホン ジロウ", commonId: "9000003", builder: "見本工務店" },
    procedures: [
      {
        kind: "new",
        daysAgo: 60,
        dates: { poaReceivedOn: 2, appliedOn: 8, approvedOn: 50 },
        patch: { applicationId: "A9000003", businessId: "B9000003", facilityId: "F9000003" },
        docs: [...APPLIED_DOCS, "approval_notice"],
      },
    ],
  },
  // 不備の連絡を受けている
  {
    case: { name: "見本 三郎", kana: "ミホン サブロウ", commonId: "9000004", builder: "見本ホーム" },
    procedures: [
      {
        kind: "pre_change",
        daysAgo: 30,
        dates: { poaReceivedOn: 3, appliedOn: 10 },
        patch: { applicationId: "A9000004" },
        docs: ["poa", "seal_cert", "layout"],
        replacedDocs: ["layout"],
        defect: { kind: "after", content: "（見本）図面の型式が申込書と違う", requestedTo: "builder" },
      },
    ],
  },
  // 終わった（完了通知を送った）。「終わったものも」で出る
  {
    case: { name: "見本 四郎", kana: "ミホン シロウ", commonId: "9000005", builder: "見本工務店" },
    procedures: [
      {
        kind: "new",
        daysAgo: 120,
        dates: { poaReceivedOn: 1, appliedOn: 7, approvedOn: 70, completedOn: 75 },
        patch: { applicationId: "A9000005", businessId: "B9000005", facilityId: "F9000005" },
        docs: [...APPLIED_DOCS, "approval_notice"],
      },
    ],
  },
  // 1つの案件に2つ目の手続（変更届）
  {
    case: { name: "見本 五郎", kana: "ミホン ゴロウ", commonId: "9000006", builder: "見本ホーム" },
    procedures: [
      {
        kind: "new",
        daysAgo: 200,
        dates: { poaReceivedOn: 1, appliedOn: 5, approvedOn: 60, completedOn: 64 },
        patch: { applicationId: "A9000006", businessId: "B9000006", facilityId: "F9000006" },
        docs: [...APPLIED_DOCS, "approval_notice"],
      },
      { kind: "post_change", daysAgo: 6, dates: { poaReceivedOn: 1 }, docs: ["poa", "seal_cert"] },
    ],
  },
]

const blankCase: CaseInput = {
  commonId: null,
  name: "",
  kana: "",
  postalCode: "",
  address: "",
  phone: "",
  email: "",
  sitePostalCode: "",
  siteAddress: "",
  siteKana: "",
  siteAddressKind: null,
  builder: "",
  outputKw: null,
  hasBattery: false,
  sharedOwnership: false,
  note: "",
}

/** 手続に見本の書類を置く（種類ごとに1つ。待つ時間を短くするため同時に置く） */
const putSampleDocs = (db: Db, bucket: Bucket, procedureId: string, docs: readonly DocType[], by: Actor) =>
  Promise.all(
    docs.map(async (docType) =>
      addFile(db, bucket, procedureId, { docType, name: `${DOC_TYPE_LABELS[docType]}（見本）.pdf`, contentType: "application/pdf", body: await loadSampleDoc(docType), uploadedBy: by.id }),
    ),
  )

/** お試し用の D1 と、置いた書類（R2）を空にして、サンプルを入れ直す（受付日は today からの日数で決める）。設定（報酬表）は残す */
export async function resetDemo(db: Db, bucket: Bucket, today: string, by: Actor) {
  // 記録より先に R2 から消す（途中で失敗しても、もう一度入れ直せば消える）。R2 の delete は1000件まで
  const files = await db.select({ r2Key: fitFiles.r2Key }).from(fitFiles)
  for (let i = 0; i < files.length; i += 1000) await bucket.delete(files.slice(i, i + 1000).map((f) => f.r2Key))
  // 子から順に、1つの処理で消す（外部キー。途中で失敗しても半端に消えない）
  await db.batch([
    db.delete(fitFileDownloads),
    db.delete(fitFiles),
    db.delete(fitChanges),
    db.delete(fitDefects),
    db.delete(fitEquipment),
    db.delete(fitWeeklyReports),
    db.delete(fitProcedures),
    db.delete(fitCases),
  ])
  // 本物と同じく、受け付けた順に番号が付くよう、古い手続から入れる
  const steps = DEMO_CASES.flatMap((demo, c) => demo.procedures.map((p) => ({ c, p }))).sort((a, b) => b.p.daysAgo - a.p.daysAgo)
  const caseIds = new Map<number, string>()
  const procedures: { id: string; receivedOn: string; p: DemoProcedure }[] = []
  for (const { c, p } of steps) {
    const receivedOn = addDays(today, -p.daysAgo)
    const caseId = caseIds.get(c)
    let id: string
    if (caseId) id = (await addProcedure(db, caseId, p.kind, receivedOn, by)).id
    else {
      const created = await createCase(db, { ...blankCase, ...DEMO_CASES[c]!.case }, { kind: p.kind, receivedOn }, by)
      caseIds.set(c, created.caseId)
      id = created.procedureId
    }
    procedures.push({ id, receivedOn, p })
  }
  // 番号が付いたら、残りは手続ごとに同時に入れる（R2 に1つ置くのに時間がかかり、順に置くと本番で15秒かかる）
  await Promise.all(
    procedures.map(async ({ id, receivedOn, p }) => {
      // 認定通知書が無いと完了通知日を入れられないので、書類を先に置く
      await putSampleDocs(db, bucket, id, p.docs ?? [], by)
      await putSampleDocs(db, bucket, id, p.replacedDocs ?? [], by)
      const dates = Object.fromEntries(Object.entries(p.dates ?? {}).map(([field, days]) => [field, addDays(receivedOn, days)]))
      if (p.patch || p.dates) await updateProcedure(db, id, { ...p.patch, ...dates }, by)
      if (p.defect) await addDefect(db, id, { ...p.defect, receivedOn: addDays(today, -2), dueOn: null, resolvedOn: null }, by)
    }),
  )
}
