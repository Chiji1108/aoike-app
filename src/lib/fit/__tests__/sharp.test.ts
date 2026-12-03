import { describe, expect, it } from "vitest"
import { SHARP_CELLS, SHARP_COLUMN_IDS, SHARP_WRITABLE, sharpCanWrite, sharpValue } from "../sharp"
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

  it("書けるのは共通ID・ビルダー名・事業者ID・設備ID が空のときだけ", () => {
    const empty = values({ commonId: null, builder: null, businessId: null, facilityId: null, applicationId: null, name: null })
    for (const c of SHARP_WRITABLE) expect(sharpCanWrite(empty, c)).toBe(true)
    // 書ける列でない（申請ID・顧客名）は空でも書けない
    expect(sharpCanWrite(empty, "applicationId")).toBe(false)
    expect(sharpCanWrite(empty, "name")).toBe(false)
    // 入っている値は変えられない
    const filled = values({})
    for (const c of SHARP_WRITABLE) expect(sharpCanWrite(filled, c)).toBe(false)
  })

  it("書ける列は、案件か手続の同じ名前の項目に保存する", () => {
    for (const c of SHARP_WRITABLE) expect(SHARP_CELLS[c].field).toBe(c)
    expect(sharpValue(values({ facilityId: "F-1" }), "facilityId")).toBe("F-1")
  })
})
