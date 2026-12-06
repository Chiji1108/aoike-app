import { describe, expect, it } from "vitest"
import { moveCell, parseCell, sameCell, showCell } from "../../grid"
import { EDITABLE_CELLS } from "../grid"

describe("手続の一覧のセル", () => {
  it("日付は形を確かめ、空は null にする", () => {
    expect(parseCell(EDITABLE_CELLS.appliedOn, "2026-12-03")).toEqual({ ok: true, value: "2026-12-03" })
    expect(parseCell(EDITABLE_CELLS.appliedOn, " ")).toEqual({ ok: true, value: null })
    expect(parseCell(EDITABLE_CELLS.appliedOn, "2026/12/03")).toEqual({ ok: false, message: "日付の形が違います" })
    expect(parseCell(EDITABLE_CELLS.appliedOn, "2026-13-40").ok).toBe(false)
  })

  it("空にできない項目（受付日・氏名）は空にできない", () => {
    expect(parseCell(EDITABLE_CELLS.receivedOn, "").ok).toBe(false)
    expect(parseCell(EDITABLE_CELLS.name, "  ").ok).toBe(false)
  })

  it("文字は前後の空白を取り、長すぎるものは止める。空は空の文字", () => {
    expect(parseCell(EDITABLE_CELLS.applicationId, "  A-1 ")).toEqual({ ok: true, value: "A-1" })
    expect(parseCell(EDITABLE_CELLS.applicationId, "x".repeat(51)).ok).toBe(false)
    expect(parseCell(EDITABLE_CELLS.builder, "")).toEqual({ ok: true, value: "" })
  })

  it("申請区分は選択肢の値だけ", () => {
    expect(parseCell(EDITABLE_CELLS.kind, "new")).toEqual({ ok: true, value: "new" })
    expect(parseCell(EDITABLE_CELLS.kind, "新規").ok).toBe(false)
  })

  it("null と空の文字は同じ値", () => {
    expect(sameCell(null, "")).toBe(true)
    expect(sameCell("a", "a")).toBe(true)
    expect(sameCell("a", null)).toBe(false)
  })

  it("保存している間は、画面の言葉で見せる", () => {
    expect(showCell(EDITABLE_CELLS.appliedOn, "2026-12-03")).toBe("2026/12/3")
    expect(showCell(EDITABLE_CELLS.kind, "new")).toBe("新規認定")
    expect(showCell(EDITABLE_CELLS.appliedOn, null)).toBe("")
  })

  it("ほかの値から決まる列は直せない", () => {
    for (const id of ["number", "status", "alerts", "acceptedOn", "defects"]) expect(EDITABLE_CELLS[id]).toBeUndefined()
  })

  it("矢印・Tab で動き、表の端で止まる", () => {
    const size = { rows: 3, cols: 4 }
    expect(moveCell({ row: 0, col: 0 }, "ArrowDown", false, size)).toEqual({ row: 1, col: 0 })
    expect(moveCell({ row: 0, col: 0 }, "ArrowUp", false, size)).toEqual({ row: 0, col: 0 })
    expect(moveCell({ row: 1, col: 3 }, "Tab", false, size)).toEqual({ row: 1, col: 3 })
    expect(moveCell({ row: 1, col: 3 }, "Tab", true, size)).toEqual({ row: 1, col: 2 })
    expect(moveCell({ row: 2, col: 2 }, "Home", false, size)).toEqual({ row: 2, col: 0 })
    expect(moveCell({ row: 2, col: 0 }, "End", false, size)).toEqual({ row: 2, col: 3 })
    expect(moveCell({ row: 0, col: 0 }, "a", false, size)).toBeNull()
  })
})
