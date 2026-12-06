import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { getFitDemoDb, getSharpFitDb, sharpUsesDemo } from "@/db"
import { todayIso } from "@/lib/period"
import { SHARP_CELLS, SHARP_WRITABLE } from "@/lib/fit/sharp"
import { isFinished, weeklyValues } from "@/lib/fit/weekly"
import { resetDemo } from "./fit-demo"
import { authMiddleware, sharpMiddleware } from "./middleware"
import * as store from "./fit-store"

/**
 * SHARP 用の画面のサーバー関数。返すのは週次の案件表と同じ15列の値だけ（ほかの項目は画面に送らない）。
 * SHARP 用アカウントと、見え方を確かめる事務所アカウントが使える。
 * 読み書きする D1 は SHARP_DATA で決まる（"demo" のあいだは、お試し用の D1。本物の事件簿には入らない）
 */

const actor = (context: { session: { user: { id: string; name: string } } }): store.Actor => ({ id: context.session.user.id, name: context.session.user.name })

/** 案件表の行（1行＝1手続）。finished は完了通知を送った・中止・取下げ。demo はお試し用の D1 を見ているか */
export const listSharpRowsFn = createServerFn({ method: "GET" })
  .middleware([sharpMiddleware])
  .handler(async () => {
    const rows = store.weeklySources(await store.listProcedures(getSharpFitDb())).map((s) => {
      const values = weeklyValues(s)
      return { id: s.id, values, finished: isFinished(values) }
    })
    return { rows, demo: sharpUsesDemo() }
  })

/** SHARP が空の項目（共通ID・ビルダー名・事業者ID・設備ID）を入れる。入っている値は変えられない。変更の履歴に残る */
export const saveSharpCellFn = createServerFn({ method: "POST" })
  .middleware([sharpMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      column: z.enum(SHARP_WRITABLE),
      value: z.string().trim().min(1, "空にはできません").max(100),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = getSharpFitDb()
    const cell = SHARP_CELLS[data.column]
    if (data.value.length > (cell.max ?? 100)) throw new Error(`${cell.max}文字以内で入力してください`)
    const procedure = await store.getProcedure(db, data.id)
    const fitCase = procedure && (await store.getCase(db, procedure.caseId))
    if (!procedure || !fitCase) throw new Error("手続が見つかりません")
    const current = cell.target === "case" ? fitCase[cell.field] : procedure[cell.field]
    if (current) throw new Error("すでに入っている値は、こちらでは変えられません。直すときは青池事務所へご連絡ください")
    const by = actor(context)
    if (cell.target === "case") await store.updateCase(db, fitCase.id, { [cell.field]: data.value }, by)
    else await store.updateProcedure(db, procedure.id, { [cell.field]: data.value }, by)
  })

/** お試し用の D1 を空にして、サンプルを入れ直す（事務所アカウントだけ。本物の D1 には触らない） */
export const resetSharpDemoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!sharpUsesDemo()) throw new Error("SHARP 様の画面は本物のデータを見ているので、サンプルは入れ直せません")
    await resetDemo(getFitDemoDb(), todayIso(), actor(context))
  })
