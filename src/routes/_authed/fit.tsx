import { Outlet, createFileRoute } from "@tanstack/react-router"
import { FIT_NAME } from "@/lib/constants"
import { getFitModeFn } from "@/server/fit-db"

/** FIT 申請のページ（/fit の下）。ページの名前をそろえ、お試し用のデータを見ているか（fitDemo）を下のページに渡す */
export const Route = createFileRoute("/_authed/fit")({
  beforeLoad: async () => ({ fitDemo: (await getFitModeFn()).demo }),
  head: () => ({ meta: [{ title: FIT_NAME }] }),
  component: Outlet,
})
