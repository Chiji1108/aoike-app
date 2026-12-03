import { describe, expect, test } from "vitest"
import { describeChange } from "../history"

describe("変更の履歴の表示", () => {
  test("項目名と値を画面の言葉にする", () => {
    expect(describeChange({ target: "procedure", field: "appliedOn", before: "null", after: '"2026-11-10"' })).toEqual({ what: "申請日", before: "（空）", after: "2026/11/10" })
    expect(describeChange({ target: "procedure", field: "kind", before: '"new"', after: '"pre_change"' })).toEqual({ what: "申請区分", before: "新規認定", after: "事前変更届" })
    expect(describeChange({ target: "procedure", field: "fee", before: "null", after: "11000" }).after).toBe("11,000円")
    expect(describeChange({ target: "case", field: "hasBattery", before: "false", after: "true" })).toEqual({ what: "蓄電池など", before: "なし", after: "あり" })
    expect(describeChange({ target: "defect", field: "requestedTo", before: "null", after: '"customer"' }).after).toBe("お客様")
  })

  test("足した・消したは片側だけ", () => {
    expect(describeChange({ target: "procedure", field: "_created", before: null, after: '{"kind":"new","receivedOn":"2026-11-02"}' })).toEqual({ what: "手続を足した", before: null, after: "新規認定（受付 2026/11/2）" })
    expect(describeChange({ target: "defect", field: "_deleted", before: '"委任状"', after: null })).toEqual({ what: "不備を消した", before: "委任状", after: null })
  })

  test("知らない項目は名前のまま", () => {
    expect(describeChange({ target: "case", field: "somethingNew", before: '"a"', after: '"b"' })).toEqual({ what: "somethingNew", before: "a", after: "b" })
  })
})
