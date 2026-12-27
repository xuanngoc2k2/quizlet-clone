"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { EpsExam } from "@/components/eps/EpsExam"
import { EpsResult } from "@/components/eps/EpsResult"
import { EpsShell } from "@/components/eps/EpsShell"

function Content() {
  const { id, testId } = useParams<{ id: string; testId: string }>()
  const router = useRouter()
  const attemptId = useSearchParams().get("attempt")
  const base = `/set/${id}/eps/${testId}`

  return attemptId ? (
    <EpsResult attemptId={attemptId} onRetake={() => router.replace(base)} />
  ) : (
    <EpsExam testId={testId} onSubmitted={(a) => router.replace(`${base}?attempt=${a}`)} />
  )
}

export default function EpsTestPage() {
  return (
    <EpsShell>
      <Suspense>
        <Content />
      </Suspense>
    </EpsShell>
  )
}
