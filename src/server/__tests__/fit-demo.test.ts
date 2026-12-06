import { describe, expect, test } from "vitest"
import { isFinished, weeklyValues } from "@/lib/fit/weekly"
import { DEMO_CASES, resetDemo } from "../fit-demo"
import { createCase, listChanges, listProcedures, weeklySources } from "../fit-store"
import { migratedFitDb } from "./fit-sqlite"

const by = { id: "office", name: "青池事務所" }
const rowsOf = async (db: Parameters<typeof listProcedures>[0]) => weeklySources(await listProcedures(db)).map((s) => weeklyValues(s))

describe("お試し用のサンプル", () => {
  test("入れ直すと、前のデータは消えてサンプルだけになる（番号は1から）", async () => {
    const { db } = migratedFitDb()
    const old = await createCase(db, { commonId: "1", name: "前の案件", kana: "", postalCode: "", address: "", phone: "", email: "", sitePostalCode: "", siteAddress: "", siteKana: "", siteAddressKind: null, builder: "", outputKw: null, hasBattery: false, sharedOwnership: false, note: "" }, { kind: "new", receivedOn: "2026-12-01" }, by)

    await resetDemo(db, "2026-12-06", by)
    await resetDemo(db, "2026-12-06", by)

    const rows = await rowsOf(db)
    expect(rows).toHaveLength(DEMO_CASES.reduce((n, c) => n + c.procedures.length, 0))
    expect(rows.map((r) => r[1])).not.toContain("前の案件")
    expect(await listChanges(db, old.caseId)).toEqual([])
    // 番号は受け付けた順（本物と同じ）
    const byNumber = [...rows].sort((a, b) => a[2]!.localeCompare(b[2]!))
    expect(byNumber[0]![2]).toBe("F8-0001")
    expect(byNumber.map((r) => r[5])).toEqual(byNumber.map((r) => r[5]).sort())
  })

  test("SHARP 様が試せる形がそろっている（空の入力欄・不備・終わったもの）", async () => {
    const { db } = migratedFitDb()
    await resetDemo(db, "2026-12-06", by)
    const rows = await rowsOf(db)
    expect(rows.some((r) => r[3] === null)).toBe(true) // 共通ID が空
    expect(rows.some((r) => r[9] === null && r[7] !== null)).toBe(true) // 申請済みで事業者ID が空
    expect(rows.some((r) => r[13] !== null)).toBe(true) // 不備内容
    expect(rows.some((r) => isFinished(r))).toBe(true)
    expect(rows.some((r) => !isFinished(r))).toBe(true)
    // 名前はすべて「見本」（架空）
    expect(rows.every((r) => r[1]?.startsWith("見本"))).toBe(true)
  })
})
