import { describe, expect, it } from "vitest"
import { alertFix, nextStep, progressSteps } from "../next-step"

const base = { kind: "new" as const, receivedOn: "2026-11-01", poaReceivedOn: null, appliedOn: null, approvedOn: null, completedOn: null, invoicedOn: null, paidOn: null }

describe("progressSteps", () => {
  it("受任は申込書と委任状の遅いほうの日。まだの段階は null", () => {
    const steps = progressSteps({ ...base, poaReceivedOn: "2026-11-05", appliedOn: "2026-11-10" })
    expect(steps.map((s) => [s.label, s.on])).toEqual([
      ["受付", "2026-11-01"],
      ["受任", "2026-11-05"],
      ["申請", "2026-11-10"],
      ["認定", null],
      ["完了通知", null],
      ["請求", null],
      ["入金", null],
    ])
  })
  it("変更系は「認定」でなく「完了」", () => {
    expect(progressSteps({ ...base, kind: "pre_change" })[3]!.label).toBe("完了")
  })
})

describe("nextStep", () => {
  it("状況ごとに、次に入れる日付の欄が決まる", () => {
    expect(nextStep("new", "received")?.main.key).toBe("poaReceivedOn")
    expect(nextStep("new", "preparing")?.main.key).toBe("appliedOn")
    expect(nextStep("new", "applied")?.main.key).toBe("approvedOn")
    expect(nextStep("new", "approved")?.main.key).toBe("completedOn")
    expect(nextStep("new", "notified")?.main.key).toBe("invoicedOn")
    expect(nextStep("new", "invoiced")?.main.key).toBe("paidOn")
  })
  it("新規は認定（設備ID も）、変更系は完了", () => {
    expect(nextStep("new", "applied")).toMatchObject({ action: "認定された", more: [{ key: "facilityId" }, { key: "businessId" }] })
    expect(nextStep("post_change", "applied")).toMatchObject({ action: "完了した", more: [] })
  })
  it("保留・補正中・終わったものは無し", () => {
    expect(nextStep("new", "on_hold")).toBeNull()
    expect(nextStep("new", "correcting")).toBeNull()
    expect(nextStep("new", "closed")).toBeNull()
  })
})

describe("alertFix", () => {
  const today = "2026-11-10"
  it("印鑑証明は期限切れのときだけ取り直す（日付は今日から）", () => {
    expect(alertFix({ kind: "seal", level: "danger", dueOn: "2026-11-01" }, today)).toMatchObject({ kind: "fields", step: { main: { key: "sealCertIssuedOn" }, fresh: true } })
    expect(alertFix({ kind: "seal", level: "warn", dueOn: "2026-11-20" }, today)).toBeNull()
  })
  it("告知は回答待ちのときだけ回答日を入れる（7日たったら出さない）", () => {
    expect(alertFix({ kind: "notice", level: "info", dueOn: "2026-11-12" }, today)).toMatchObject({ kind: "fields", step: { main: { key: "answeredOn" } } })
    expect(alertFix({ kind: "notice", level: "info", dueOn: "2026-11-10" }, today)).toBeNull()
  })
  it("補正と認定通知書はカードの中の欄へ。年度の締切と動いていないものは無し", () => {
    expect(alertFix({ kind: "correction", level: "warn", dueOn: "2026-11-12" }, today)).toMatchObject({ kind: "scroll", target: "defects" })
    expect(alertFix({ kind: "noticeUnsaved", level: "warn", dueOn: null }, today)).toMatchObject({ kind: "scroll", target: "documents" })
    expect(alertFix({ kind: "deadline", level: "warn", dueOn: "2026-11-12" }, today)).toBeNull()
    expect(alertFix({ kind: "stalled", level: "info", dueOn: null }, today)).toBeNull()
  })
})
