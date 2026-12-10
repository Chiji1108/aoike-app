import { createMiddleware, createServerFn } from "@tanstack/react-start"
import { env, waitUntil } from "cloudflare:workers"
import { fitUsesDemo, getFitDb, getFitDemoDb } from "@/db"
import { todayIso } from "@/lib/period"
import { resetDemo } from "./fit-demo"
import { authMiddleware } from "./middleware"

/** 事務所の FIT のサーバー関数に付けるミドルウェア。ログインを確かめ、context に使う D1（db）を入れる */
export const fitMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(({ next }) => next({ context: { db: getFitDb() } }))

/** いまお試し用のデータを見ているか（画面の上の帯とメニュー） */
export const getFitModeFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(() => ({ demo: fitUsesDemo() }))

/** お試し用の D1 と書類を空にして、サンプルを入れ直す（事務所アカウントだけ。本物の D1・書類には触らない。事務所と SHARP 様の画面のお試しは同じデータ） */
export const resetFitDemoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(({ context }) => {
    const done = resetDemo(getFitDemoDb(), env.FIT_DEMO_FILES, todayIso(), { id: context.session.user.id, name: context.session.user.name })
    // 途中で画面を閉じたり読み込み直したりしても、消しただけで止まらず最後まで入れる
    waitUntil(done)
    return done
  })
