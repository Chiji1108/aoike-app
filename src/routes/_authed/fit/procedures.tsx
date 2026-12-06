import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"
import { PROCEDURE_STATUSES } from "@/lib/fit/procedure"
import { PROCEDURE_KINDS } from "@/lib/fit/types"

/** 前の「手続」の一覧（/fit/procedures）。案件の表（/fit）へ。絞り込みは見方に置き換える */
export const Route = createFileRoute("/_authed/fit/procedures")({
  validateSearch: z.object({
    status: z.enum([...PROCEDURE_STATUSES, "open", "all"]).optional().catch(undefined),
    kind: z.enum(PROCEDURE_KINDS).optional().catch(undefined),
    alert: z.boolean().optional().catch(undefined),
  }),
  beforeLoad: ({ search }) => {
    const { status, kind, alert } = search
    const view = alert ? "todo" : status === "open" || status === undefined ? "open" : "all"
    throw redirect({ to: "/fit", search: { view, kind, status: status === "open" || status === "all" ? undefined : status }, replace: true })
  },
})
