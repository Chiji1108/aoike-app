/** 右に出す枠（案件の枠）の幅。引いて変え、端末ごとに覚える */
export const PANEL_WIDTH = { default: 640, min: 380, step: 32 } as const

/** 枠の幅を、いちばん狭い幅と、並べている全体の幅の 70%（表が残るように）の間に収める */
export function clampPanelWidth(width: number, containerWidth: number): number {
  const max = Math.max(PANEL_WIDTH.min, Math.floor(containerWidth * 0.7))
  return Math.round(Math.min(Math.max(width, PANEL_WIDTH.min), max))
}
