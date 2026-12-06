import { createFileRoute, redirect } from "@tanstack/react-router"

/** 前の案件の画面（/fit/cases/<id>）。案件の表（/fit）の右に開く */
export const Route = createFileRoute("/_authed/fit/cases/$caseId")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/fit", search: { case: params.caseId }, replace: true })
  },
})
