import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { env } from "cloudflare:workers"
import { CLOSE_REASONS, DEFECT_KINDS, DEFECT_PARTIES, PROCEDURE_KINDS, SITE_ADDRESS_KINDS, SPECIAL_PAYERS } from "@/lib/fit/types"
import { EQUIPMENT_KINDS, MANUAL_CHECKS } from "@/lib/fit/checks"
import { settingsSchema } from "@/lib/fit/settings"
import { compareWeekly, sameRecord, weeklyTargets, weeklyValues } from "@/lib/fit/weekly"
import { todayIso } from "@/lib/period"
import { fitMiddleware } from "./fit-db"
import * as store from "./fit-store"

/** FIT 申請のサーバー関数（事務所アカウントでのログインが必要。入力は Zod で確かめる）。D1 は context.db（お試しを選んでいればお試し用。fit-db.ts） */

const id = z.string().min(1).max(64)

/** 変更の履歴に残す、ログインしている人 */
const actor = (context: { session: { user: { id: string; name: string } } }): store.Actor => ({ id: context.session.user.id, name: context.session.user.name })
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形が違います")
const optionalDate = isoDate.nullable()
const text = (max: number) => z.string().trim().max(max, `${max}文字以内で入力してください`)
const yen = z.number().int().min(0).max(10_000_000, "金額が大きすぎます").nullable()

const caseSchema = z.object({
  // 空は「まだ無い」（一意の索引で比べない）
  commonId: text(30).transform((v) => v || null),
  name: text(100).min(1, "お客様の氏名を入力してください"),
  kana: text(100),
  postalCode: text(10),
  address: text(200),
  phone: text(30),
  email: text(200),
  sitePostalCode: text(10),
  siteAddress: text(200),
  siteKana: text(200),
  siteAddressKind: z.enum(SITE_ADDRESS_KINDS).nullable(),
  builder: text(100),
  outputKw: z.number().min(0).max(100, "出力が大きすぎます（10kW 未満の申請です）").nullable(),
  hasBattery: z.boolean(),
  sharedOwnership: z.boolean(),
  note: text(2000),
})

const procedurePatchSchema = z
  .object({
    kind: z.enum(PROCEDURE_KINDS),
    receivedOn: isoDate,
    poaReceivedOn: optionalDate,
    noticeOn: optionalDate,
    answeredOn: optionalDate,
    sealCertIssuedOn: optionalDate,
    fee: yen,
    special: z.boolean(),
    specialAmount: yen,
    specialPayer: z.enum(SPECIAL_PAYERS).nullable(),
    specialNotifiedOn: optionalDate,
    specialAnsweredOn: optionalDate,
    onHold: z.boolean(),
    holdReason: text(500),
    appliedOn: optionalDate,
    applicationId: text(50),
    approvedOn: optionalDate,
    facilityId: text(50),
    businessId: text(50),
    noticeSaved: z.boolean(),
    completedOn: optionalDate,
    invoicedOn: optionalDate,
    invoiceNumber: text(50),
    paidOn: optionalDate,
    closeReason: z.enum(CLOSE_REASONS).nullable(),
    checks: z.partialRecord(z.enum(MANUAL_CHECKS), z.boolean()),
    note: text(2000),
  })
  .partial()

const defectSchema = z.object({
  kind: z.enum(DEFECT_KINDS),
  content: text(500).min(1, "不備の内容を入力してください"),
  receivedOn: optionalDate,
  dueOn: optionalDate,
  requestedTo: z.enum(DEFECT_PARTIES).nullable(),
  resolvedOn: optionalDate,
})

/** 手続の一覧とトップ：手続と、期限の見張りに使う設定 */
export const listProceduresFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .handler(async ({ context }) => {
    const db = context.db
    const [rows, settings] = await Promise.all([store.listProcedures(db), store.getSettings(db)])
    return { rows, settings }
  })

export const getSettingsFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .handler(({ context }) => store.getSettings(context.db))

export const saveSettingsFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(settingsSchema)
  .handler(({ data, context }) => store.saveSettings(context.db, data))

/** 申込書を受け付けたとき：案件と最初の手続を作る */
export const createCaseFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ fitCase: caseSchema, kind: z.enum(PROCEDURE_KINDS), receivedOn: isoDate }))
  .handler(({ data, context }) => store.createCase(context.db, data.fitCase, { kind: data.kind, receivedOn: data.receivedOn }, actor(context)))

/** 案件の画面（手続の編集で報酬表の額を見せるので、報酬表もつける）。案件が無ければ null */
export const getCasePageFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .validator(z.object({ id }))
  .handler(async ({ data, context }) => {
    const db = context.db
    const [page, settings] = await Promise.all([store.getCasePage(db, data.id), store.getSettings(db)])
    return page ? { ...page, feeTables: settings.feeTables } : null
  })

/** 案件を直す（案件の画面はすべての項目を、手続の一覧のセルは1項目だけを送る） */
export const updateCaseFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id, fitCase: caseSchema.partial() }))
  .handler(({ data, context }) => store.updateCase(context.db, data.id, data.fitCase, actor(context)))

export const addProcedureFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ caseId: id, kind: z.enum(PROCEDURE_KINDS), receivedOn: isoDate }))
  .handler(({ data, context }) => store.addProcedure(context.db, data.caseId, data.kind, data.receivedOn, actor(context)))

export const updateProcedureFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id, patch: procedurePatchSchema }))
  .handler(({ data, context }) => store.updateProcedure(context.db, data.id, data.patch, actor(context)))

export const saveEquipmentFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(
    z.object({
      caseId: id,
      items: z
        .array(
          z.object({
            kind: z.enum(EQUIPMENT_KINDS),
            maker: text(100),
            model: text(100),
            watts: z.number().int("出力は整数の W で入れてください").min(1, "出力（W）を入れてください").max(100_000, "出力（W）が大きすぎます"),
            count: z.number().int("数は整数で入れてください").min(1, "数を入れてください").max(1000, "数が大きすぎます"),
          }),
        )
        .max(50),
      /** 求めた出力を案件の出力にも入れる */
      useOutput: z.boolean().optional(),
    }),
  )
  .handler(({ data, context }) => store.saveEquipment(context.db, data.caseId, data.items, actor(context), data.useOutput))

export const setInvoiceFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ ids: z.array(id).min(1).max(1000), invoiceNumber: text(50).min(1, "請求書番号を入れてください"), invoicedOn: isoDate }))
  .handler(({ data, context }) => store.setInvoice(context.db, data.ids, data.invoiceNumber, data.invoicedOn, actor(context)))

export const addDefectFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ procedureId: id, defect: defectSchema }))
  .handler(({ data, context }) => store.addDefect(context.db, data.procedureId, data.defect, actor(context)))

export const updateDefectFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id, defect: defectSchema.partial() }))
  .handler(({ data, context }) => store.updateDefect(context.db, data.id, data.defect, actor(context)))

export const deleteDefectFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id }))
  .handler(({ data, context }) => store.deleteDefect(context.db, data.id, actor(context)))

// ---- 週次の案件表 ----

/** 今の手続を案件表の行にし、いちばん新しい記録と比べる。all は記録に残す全部の行、rows は案件表に載せる行（終わって前回伝えたものは外す） */
async function currentWeekly(db: store.Db) {
  const [procedures, previous] = await Promise.all([store.listProcedures(db), store.latestWeeklyRows(db)])
  const all = store.weeklySources(procedures).map((s) => ({ id: s.id, values: weeklyValues(s) }))
  return { all, previous, rows: compareWeekly(weeklyTargets(all, previous), previous) }
}

/** 出す前の確認（前回から変わった行）と、出した記録 */
export const weeklyPreviewFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .handler(async ({ context }) => {
    const db = context.db
    const [{ previous, rows }, reports] = await Promise.all([currentWeekly(db), store.listWeeklyReports(db)])
    return { rows, hasPrevious: previous !== null, reports }
  })

/** 前に出した案件表を、そのときと同じ印で（そのとき比べた1つ前の記録と比べる） */
async function weeklyReport(db: store.Db, id: string) {
  const report = await store.getWeeklyReport(db, id)
  if (!report) return null
  const all = Object.entries(report.rows).map(([id, values]) => ({ id, values }))
  return { meta: report.meta, rows: compareWeekly(weeklyTargets(all, report.previous), report.previous) }
}

/**
 * 案件表を出して記録する（記録した行と、前回と比べた印を返す。Excel は画面で作る）。
 * 同じ日にもう一度押して、前回の記録から何も変わっていなければ、記録を足さずに前回の案件表をそのまま返す（reused）。
 * 2回押しても、前回と比べた印や終わった案件の行が消えないように。日が違えば、変わっていなくても新しい回として記録する
 */
export const exportWeeklyFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .handler(async ({ context }) => {
    const db = context.db
    const { all, previous, rows } = await currentWeekly(db)
    const record = Object.fromEntries(all.map((r) => [r.id, r.values]))
    const latest = await store.latestWeeklyReport(db)
    if (latest && todayIso(new Date(latest.createdAt)) === todayIso() && sameRecord(record, previous)) {
      const report = await weeklyReport(db, latest.id)
      if (report) return { ...report, reused: true }
    }
    const meta = await store.saveWeeklyReport(db, record, previous)
    return { meta, rows, reused: false }
  })

/** 前に出した案件表を、そのときと同じ印で出し直す */
export const getWeeklyReportFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .validator(z.object({ id }))
  .handler(({ data, context }) => weeklyReport(context.db, data.id))

// ---- 書類のゴミ箱 ----

export const trashFileFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id }))
  .handler(({ data, context }) => store.trashFile(context.db, data.id, context.session.user.id))

export const restoreFileFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ id }))
  .handler(({ data, context }) => store.restoreFile(context.db, data.id))

// ---- 書類の保存期間 ----

/** 保存期間が過ぎて消してよい書類（消す前に確かめる一覧） */
export const purgeableFilesFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .handler(async ({ context }) => {
    const db = context.db
    const { retentionYears } = await store.getSettings(db)
    return { retentionYears, rows: await store.purgeableFiles(db, retentionYears, todayIso()) }
  })

/** 選んだ書類を消す（期間が過ぎていないものは消さない）。消した数を返す */
export const purgeFilesFn = createServerFn({ method: "POST" })
  .middleware([fitMiddleware])
  .validator(z.object({ ids: z.array(id).min(1).max(5000) }))
  .handler(async ({ data, context }) => {
    const db = context.db
    const { retentionYears } = await store.getSettings(db)
    return store.purgeFiles(db, env.FIT_FILES, data.ids, retentionYears, todayIso())
  })
