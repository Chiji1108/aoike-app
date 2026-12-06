import { describe, expect, it } from "vitest"
import { roundSizing } from "../use-column-sizing"

describe("roundSizing", () => {
  it("列の幅を整数の px にそろえる", () => {
    expect(roundSizing({ name: 130.4, number: 89.6 })).toEqual({ name: 130, number: 90 })
  })
})
