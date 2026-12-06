import { describe, expect, it } from "vitest"
import type { Alert } from "../alerts"
import type { ProcedureStatus } from "../procedure"
import { byUrgency, countByView, inFitView } from "../views"

const alert = (level: Alert["level"], dueOn: string | null = null): Alert => ({ procedureId: "p", caseId: "c", number: "F8-0001", name: "見本", kind: "seal", level, dueOn, text: "", short: "" })
const row = (status: ProcedureStatus, alerts: Alert[] = [], addressPending = false) => ({ status, alerts, addressPending })

describe("inFitView", () => {
  it("対応が要るは注意のある行", () => {
    expect(inFitView("todo", row("received", [alert("warn")]))).toBe(true)
    expect(inFitView("todo", row("received"))).toBe(false)
  })

  it("進行中は受付から認定まで。完了通知・請求・終了は入らない", () => {
    for (const s of ["received", "preparing", "on_hold", "applied", "correcting", "approved"] as const) expect(inFitView("open", row(s))).toBe(true)
    for (const s of ["notified", "invoiced", "closed"] as const) expect(inFitView("open", row(s))).toBe(false)
  })

  it("請求待ちは完了通知済、終わったは請求済と終了", () => {
    expect(inFitView("billing", row("notified"))).toBe(true)
    expect(inFitView("billing", row("invoiced"))).toBe(false)
    expect(inFitView("done", row("invoiced"))).toBe(true)
    expect(inFitView("done", row("closed"))).toBe(true)
    expect(inFitView("done", row("approved"))).toBe(false)
  })

  it("住所確定待ちは印の付いた行、すべてはどれも", () => {
    expect(inFitView("address", row("approved", [], true))).toBe(true)
    expect(inFitView("address", row("approved"))).toBe(false)
    expect(inFitView("all", row("closed"))).toBe(true)
  })
})

describe("countByView", () => {
  it("見方ごとに数える", () => {
    const counts = countByView([row("received", [alert("warn")]), row("notified"), row("closed")])
    expect(counts).toEqual({ todo: 1, open: 1, billing: 1, address: 0, done: 1, all: 3 })
  })
})

describe("byUrgency", () => {
  it("危ないもの、期限の近いもの、番号の順。注意の無い行は後ろ", () => {
    const rows = [
      { number: "F8-0003", alerts: [] },
      { number: "F8-0002", alerts: [alert("warn", "2026-12-20")] },
      { number: "F8-0004", alerts: [alert("warn", "2026-12-10")] },
      { number: "F8-0001", alerts: [alert("danger", "2026-12-30")] },
    ]
    expect([...rows].sort(byUrgency).map((r) => r.number)).toEqual(["F8-0001", "F8-0004", "F8-0002", "F8-0003"])
  })
})
