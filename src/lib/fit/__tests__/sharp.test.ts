import { describe, expect, it } from "vitest"
import { SHARP_CELLS, SHARP_COLUMN_IDS, SHARP_HEADERS, SHARP_WRITABLE, inSharpView, isSharpWritable, sharpNeedsInput, sharpStage, sharpValue } from "../sharp"
import { WEEKLY_COLUMNS, type WeeklyValues } from "../weekly"

const values = (patch: Partial<Record<(typeof SHARP_COLUMN_IDS)[number], string | null>>): WeeklyValues =>
  SHARP_COLUMN_IDS.map((id) => (id in patch ? (patch[id] ?? null) : `${id}-value`))

describe("SHARP 用の画面", () => {
  it("列は週次の案件表と同じ15列で、同じ並び", () => {
    expect(SHARP_COLUMN_IDS).toHaveLength(WEEKLY_COLUMNS.length)
    expect(WEEKLY_COLUMNS[SHARP_COLUMN_IDS.indexOf("commonId")]).toContain("共通ID")
    expect(WEEKLY_COLUMNS[SHARP_COLUMN_IDS.indexOf("businessId")]).toBe("事業者ID")
    expect(WEEKLY_COLUMNS[SHARP_COLUMN_IDS.indexOf("facilityId")]).toBe("設備ID")
    expect(WEEKLY_COLUMNS[SHARP_COLUMN_IDS.indexOf("builder")]).toBe("ビルダー名")
  })

  it("書けるのは共通ID・ビルダー名・事業者ID・設備ID の4列。入力待ちはそのうち空のセル", () => {
    for (const c of SHARP_WRITABLE) expect(isSharpWritable(c)).toBe(true)
    expect(isSharpWritable("applicationId")).toBe(false)
    expect(isSharpWritable("name")).toBe(false)
    const empty = values({ commonId: null, builder: null, businessId: null, facilityId: null, applicationId: null, name: null })
    for (const c of SHARP_WRITABLE) expect(sharpNeedsInput(empty, c)).toBe(true)
    expect(sharpNeedsInput(empty, "applicationId")).toBe(false)
    const filled = values({})
    for (const c of SHARP_WRITABLE) expect(sharpNeedsInput(filled, c)).toBe(false)
    // 空にもできる
    for (const c of SHARP_WRITABLE) expect(SHARP_CELLS[c].required).toBeFalsy()
  })

  it("画面の見出しは「貴社」（Excel では青池事務所のこと）を「青池」にする", () => {
    expect(SHARP_HEADERS[SHARP_COLUMN_IDS.indexOf("number")]).toBe("青池\n管理番号")
    expect(SHARP_HEADERS.some((h) => h.includes("貴社"))).toBe(false)
    expect(WEEKLY_COLUMNS[SHARP_COLUMN_IDS.indexOf("number")]).toBe("貴社\n管理番号")
  })

  it("書ける列は、案件か手続の同じ名前の項目に保存する", () => {
    for (const c of SHARP_WRITABLE) expect(SHARP_CELLS[c].field).toBe(c)
    expect(sharpValue(values({ facilityId: "F-1" }), "facilityId")).toBe("F-1")
  })

  it("絞り込み：入力待ちは進行中で空の欄がある行、不備ありは不備内容がある行", () => {
    const filled = values({ defects: null })
    const waiting = values({ businessId: null, defects: null })
    expect(inSharpView("todo", { values: waiting, finished: false })).toBe(true)
    expect(inSharpView("todo", { values: waiting, finished: true })).toBe(false)
    expect(inSharpView("todo", { values: filled, finished: false })).toBe(false)
    expect(inSharpView("defects", { values: filled, finished: false })).toBe(false)
    expect(inSharpView("defects", { values: values({}), finished: true })).toBe(true)
    expect(inSharpView("open", { values: filled, finished: true })).toBe(false)
    expect(inSharpView("all", { values: filled, finished: true })).toBe(true)
  })

  it("状況の札：止まっているときは現在状況、そうでなければ日付から", () => {
    const base = { status: null, completedOn: null, approvedOn: null, appliedOn: null, acceptedOn: null }
    expect(sharpStage(values({ ...base, status: "補正対応中（ビルダーへ確認中）" }))).toEqual({ label: "補正対応中（ビルダーへ確認中）", tone: "red" })
    expect(sharpStage(values({ ...base, status: "保留" })).tone).toBe("amber")
    expect(sharpStage(values({ ...base, status: "中止" })).tone).toBe("muted")
    expect(sharpStage(values({ ...base, completedOn: "2026-12-01" })).label).toBe("完了")
    expect(sharpStage(values({ ...base, kind: "新規認定", approvedOn: "2026-12-01" })).label).toBe("認定済み")
    expect(sharpStage(values({ ...base, kind: "事前変更届", approvedOn: "2026-12-01" })).label).toBe("受理済み")
    expect(sharpStage(values({ ...base, appliedOn: "2026-12-01" })).label).toBe("申請中")
    expect(sharpStage(values({ ...base, acceptedOn: "2026-12-01" })).label).toBe("受任・準備中")
    expect(sharpStage(values(base)).label).toBe("受付（委任状待ち）")
  })
})
