"use client"

import { useEffect, useState } from "react"
import { api } from "@/lib/trpc-provider"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"

export function EpsExam({ testId, onSubmitted }: { testId: string; onSubmitted: (attemptId: string) => void }) {
  const test = api.epsTest.get.useQuery({ testId })
  const submit = api.epsTest.submit.useMutation()
  const utils = api.useContext()
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState(false)
  const count = Object.keys(answers).length

  // Cảnh báo khi đóng hoặc tải lại trang giữa chừng.
  useEffect(() => {
    if (!count) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [count])

  if (test.isLoading) return <p className="text-sm text-slate-500">Đang tải đề…</p>
  if (!test.data) return <p className="text-sm text-red-600">Không mở được đề này.</p>

  const { questions } = test.data
  const missing = questions.length - count

  async function send() {
    setConfirm(false)
    try {
      const { attemptId } = await submit.mutateAsync({ testId, answers })
      void utils.epsTest.history.invalidate()
      onSubmitted(attemptId)
    } catch {
      // Lỗi hiển thị bên dưới, đáp án vẫn được giữ.
    }
  }

  return (
    <div>
      <h1 className="font-display text-xl font-bold text-slate-900">{test.data.title}</h1>

      <div className="sticky top-16 z-30 my-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <p className="text-xs font-medium text-slate-600">
          Đã trả lời {count}/{questions.length}
        </p>
        <progress className="h-2 w-full" value={count} max={questions.length} />
        <nav aria-label="Chuyển nhanh đến câu" className="mt-1 flex gap-1 overflow-x-auto pb-1">
          {questions.map((q) => (
            <a
              key={q.questionNumber}
              href={`#q${q.questionNumber}`}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                answers[q.questionNumber] ? "bg-primary-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {q.questionNumber}
            </a>
          ))}
        </nav>
      </div>

      <div className="flex flex-col gap-4">
        {questions.map((q) => (
          <fieldset
            key={q.questionNumber}
            id={`q${q.questionNumber}`}
            className="scroll-mt-48 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <p className="mb-3 whitespace-pre-wrap text-sm font-medium text-slate-900">
              {q.questionNumber}. {q.question}
            </p>
            <div className="flex flex-col gap-2">
              {q.options.map((option, i) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={answers[q.questionNumber] === option}
                  onClick={() => setAnswers((a) => ({ ...a, [q.questionNumber]: option }))}
                  className={`rounded-xl border px-4 py-3 text-left text-sm ${
                    answers[q.questionNumber] === option
                      ? "border-primary-500 bg-primary-50 ring-2 ring-primary-500/20"
                      : "border-slate-200 hover:border-primary-300"
                  }`}
                >
                  <span className="mr-2 font-bold">{"ABCD"[i]}.</span>
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {submit.error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          Chưa nộp được bài. Bạn thử lại.
        </p>
      )}
      <Button
        variant="gradient"
        className="mt-6 w-full"
        onClick={() => (missing ? setConfirm(true) : send())}
        loading={submit.isLoading}
        disabled={submit.isLoading}
      >
        Nộp bài
      </Button>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Nộp bài?">
        <p className="mb-4 text-sm text-slate-600">Bạn còn {missing} câu chưa trả lời.</p>
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>
            Làm tiếp
          </Button>
          <Button variant="primary" className="flex-1" onClick={send}>
            Vẫn nộp
          </Button>
        </div>
      </Modal>
    </div>
  )
}
