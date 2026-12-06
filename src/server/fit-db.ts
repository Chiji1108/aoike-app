import { createMiddleware, createServerFn, createServerOnlyFn } from "@tanstack/react-start"
import { deleteCookie, getRequestHeaders, setCookie } from "@tanstack/react-start/server"
import { z } from "zod"
import { getFitDb, getFitDemoDb } from "@/db"
import { todayIso } from "@/lib/period"
import { FIT_DEMO_COOKIE, demoChosen } from "@/lib/fit/demo-mode"
import { resetDemo } from "./fit-demo"
import { authMiddleware } from "./middleware"

/**
 * 事務所の FIT の画面を、お試し用の D1（FIT_DEMO_DB。SHARP 様の画面のお試しと同じ架空のサンプル）に切り替える。
 * 切り替えはこの端末のこのログインだけ（lib/fit/demo-mode.ts）
 */

/** 事務所の FIT のデータの D1（お試しを選んでいればお試し用） */
export const officeFitDb = createServerOnlyFn((demo: boolean) => (demo ? getFitDemoDb() : getFitDb()))

/** 事務所の FIT のサーバー関数に付けるミドルウェア。ログインを確かめ、context に使う D1（db）とお試しか（demo）を入れる */
export const fitMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(({ next, context }) => {
    const demo = demoChosen(getRequestHeaders(), context.session.session.id)
    return next({ context: { db: officeFitDb(demo), demo } })
  })

/** いまお試し用のデータを見ているか（画面の上の帯とメニュー） */
export const getFitModeFn = createServerFn({ method: "GET" })
  .middleware([fitMiddleware])
  .handler(({ context }) => ({ demo: context.demo }))

/** お試し用のデータに切り替える・本物に戻る */
export const setFitDemoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ on: z.boolean() }))
  .handler(({ data, context }) => {
    if (data.on) setCookie(FIT_DEMO_COOKIE, context.session.session.id, { httpOnly: true, secure: true, sameSite: "lax", path: "/" })
    else deleteCookie(FIT_DEMO_COOKIE, { path: "/" })
  })

/** お試し用の D1 を空にして、サンプルを入れ直す（事務所アカウントだけ。本物の D1 には触らない。事務所のお試しと SHARP 様の画面のお試しは同じデータ） */
export const resetFitDemoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(({ context }) => resetDemo(getFitDemoDb(), todayIso(), { id: context.session.user.id, name: context.session.user.name }))
