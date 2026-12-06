import { describe, expect, it } from "vitest"
import { PANEL_WIDTH, clampPanelWidth } from "../panel-width"

describe("clampPanelWidth", () => {
  it("いちばん狭い幅より狭くしない", () => {
    expect(clampPanelWidth(200, 1600)).toBe(PANEL_WIDTH.min)
  })
  it("全体の 70% より広くしない（表を残す）", () => {
    expect(clampPanelWidth(1400, 1600)).toBe(1120)
  })
  it("その間はそのまま（整数の px）", () => {
    expect(clampPanelWidth(700.4, 1600)).toBe(700)
  })
  it("全体がとても狭くても、いちばん狭い幅は守る", () => {
    expect(clampPanelWidth(500, 400)).toBe(PANEL_WIDTH.min)
  })
})
