import { describe, expect, it } from "vitest"
import { demoChosen } from "../demo-mode"

const headers = (cookie?: string) => new Headers(cookie ? { cookie } : {})

describe("事務所のお試しの印", () => {
  it("cookie がいまのセッションの id と同じときだけお試し", () => {
    expect(demoChosen(headers("a=1; fit-demo=sess-1; b=2"), "sess-1")).toBe(true)
    // ログインし直した（セッションが変わった）ら本物
    expect(demoChosen(headers("fit-demo=sess-1"), "sess-2")).toBe(false)
    expect(demoChosen(headers(), "sess-1")).toBe(false)
    expect(demoChosen(headers("not-fit-demo=sess-1"), "sess-1")).toBe(false)
    expect(demoChosen(headers("fit-demo=%E0%A4%A"), "sess-1")).toBe(false)
  })
})
