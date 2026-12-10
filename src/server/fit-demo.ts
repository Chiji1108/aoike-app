import { addDays } from "@/lib/period"
import type { ProcedureKind } from "@/lib/fit/types"
import { fitCases, fitChanges, fitDefects, fitEquipment, fitFileDownloads, fitFiles, fitProcedures, fitWeeklyReports } from "@/db/fit-schema"
import { addDefect, addProcedure, createCase, updateProcedure, type Actor, type Bucket, type CaseInput, type Db, type DefectInput, type ProcedurePatch } from "./fit-store"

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
  defect?: Pick<DefectInput, "kind" | "content" | "requestedTo">
}

type DemoCase = { case: Pick<CaseInput, "name" | "kana"> & Partial<CaseInput>; procedures: DemoProcedure[] }

export const DEMO_CASES: readonly DemoCase[] = [
  // 申込書だけ届いた（委任状待ち）。共通ID・ビルダー名が空なので、SHARP 様が入れられる
  { case: { name: "見本 一郎", kana: "ミホン イチロウ" }, procedures: [{ kind: "new", daysAgo: 3 }] },
  // 受任して申請した。事業者ID・設備ID が空
  {
    case: { name: "見本 花子", kana: "ミホン ハナコ", commonId: "9000002", builder: "見本ホーム" },
    procedures: [{ kind: "new", daysAgo: 20, dates: { poaReceivedOn: 4, appliedOn: 9 }, patch: { applicationId: "A9000002" } }],
  },
  // 認定された（完了通知はまだ）
  {
    case: { name: "見本 次郎", kana: "ミホン ジロウ", commonId: "9000003", builder: "見本工務店" },
    procedures: [
      {
        kind: "new",
        daysAgo: 60,
        dates: { poaReceivedOn: 2, appliedOn: 8, approvedOn: 50 },
        patch: { applicationId: "A9000003", businessId: "B9000003", facilityId: "F9000003", noticeSaved: true },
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
        patch: { applicationId: "A9000005", businessId: "B9000005", facilityId: "F9000005", noticeSaved: true },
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
        patch: { applicationId: "A9000006", businessId: "B9000006", facilityId: "F9000006", noticeSaved: true },
      },
      { kind: "post_change", daysAgo: 6, dates: { poaReceivedOn: 1 } },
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
    const dates = Object.fromEntries(Object.entries(p.dates ?? {}).map(([field, days]) => [field, addDays(receivedOn, days)]))
    if (p.patch || p.dates) await updateProcedure(db, id, { ...p.patch, ...dates }, by)
    if (p.defect) await addDefect(db, id, { ...p.defect, receivedOn: addDays(today, -2), dueOn: null, resolvedOn: null }, by)
  }
}
