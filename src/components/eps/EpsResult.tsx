"use client"

import Link from "next/link"
import { useState } from "react"
import { api } from "@/lib/trpc-provider"
import { Button } from "@/components/ui/Button"

type Filter = "all" | "wrong" | "blank"
const LABELS: Record<Filter, string> = { all: "Tất cả", wrong: "Trả lời sai", blank: "Chưa trả lời" }

export function EpsResult({ attemptId, onRetake }: { attemptId: string; onRetake: () => void }) {
  const attempt = api.epsTest.attempt.useQuery({ attemptId })
  const [filter, setFilter] = useState<Filter>("all")

  if (attempt.isLoading) return <p className="text-sm text-slate-500">Đang tải kết quả…</p>
  if (!attempt.data) return <p className="text-sm text-red-600">Không tải được kết quả.</p>

  const { correct, total, results, questions, setId, title } = attempt.data
  const rows = questions
    .map((q) => ({ q, r: results.find((x) => x.questionNumber === q.questionNumber) }))
    .filter(({ r }) => filter === "all" || (filter === "blank" ? !r?.userAnswer : !!r?.userAnswer && !r.isCorrect))

  return (
    <div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
        <h1 className="font-display text-lg font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-4xl font-bold text-slate-900">
          {correct}/{total}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Đúng {correct} · Sai {total - correct} (gồm câu bỏ trống) · {Math.round((correct / total) * 100)}%
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={onRetake}>
            Làm lại đề
          </Button>
          <Link href={`/set/${setId}/eps`}>
            <Button variant="primary">Tạo đề mới</Button>
          </Link>
          <Link href={`/set/${setId}`}>
            <Button variant="secondary">Quay lại Set</Button>
          </Link>
        </div>
      </section>

      <div className="my-4 flex flex-wrap gap-2">
        {(Object.keys(LABELS) as Filter[]).map((key) => (
          <Button key={key} size="sm" variant={filter === key ? "primary" : "secondary"} onClick={() => setFilter(key)}>
            {LABELS[key]}
          </Button>
        ))}
      </div>
      {!rows.length && <p className="text-sm text-slate-500">Không có câu nào.</p>}

      <div className="flex flex-col gap-4">
        {rows.map(({ q, r }) => (
          <article
            key={q.questionNumber}
            className={`rounded-2xl border bg-white p-4 text-sm ${r?.isCorrect ? "border-emerald-300" : "border-red-300"}`}
          >
            <p className="whitespace-pre-wrap font-medium text-slate-900">
              {q.questionNumber}. {q.question}
            </p>
            {q.translation && <p className="mt-1 text-slate-500">{q.translation}</p>}
            <p className="mt-2">
              {r?.isCorrect ? "✓ Đúng" : "✗ Sai"} · Bạn chọn: {r?.userAnswer || "chưa trả lời"}
            </p>
            <p className="font-semibold text-emerald-700">Đáp án đúng: {q.correctAnswer}
              {q.targetTerm && q.questionType !== "meaning_ko_vi" && q.targetTerm !== q.correctAnswer && ` (dạng gốc: ${q.targetTerm})`}
            </p>
            <p className="text-slate-700">Nghĩa của từ: {q.meaningVi}</p>
            <p className="mt-2 text-slate-700">{q.explanation}</p>
            <ul className="mt-2 text-xs text-slate-500">
              {Object.entries(q.wrongOptionNotes).map(([option, note]) => (
                <li key={option}>
                  <strong>{option}</strong>: {note}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  )
}
