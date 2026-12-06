import { describe, expect, it } from "vitest"
import { sameSiteAsHome } from "../case-fields"

const home = { postalCode: "100-0001", address: "見本県見本市1-2-3" }

describe("sameSiteAsHome", () => {
  it("郵便番号と住所がそろっていれば同じ", () => {
    expect(sameSiteAsHome({ ...home, sitePostalCode: "100-0001", siteAddress: "見本県見本市1-2-3" })).toBe(true)
  })
  it("住所か郵便番号が違えば同じでない", () => {
    expect(sameSiteAsHome({ ...home, sitePostalCode: "100-0001", siteAddress: "見本県見本市4-5" })).toBe(false)
    expect(sameSiteAsHome({ ...home, sitePostalCode: "100-0002", siteAddress: "見本県見本市1-2-3" })).toBe(false)
  })
  it("住所が空なら同じとしない（新しい申込ではじめから選ばれないように）", () => {
    expect(sameSiteAsHome({ postalCode: "", address: "", sitePostalCode: "", siteAddress: "" })).toBe(false)
  })
})
