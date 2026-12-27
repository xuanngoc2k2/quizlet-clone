"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { api } from "@/lib/trpc-provider"
import { Button } from "@/components/ui/Button"
import { EpsShell } from "@/components/eps/EpsShell"

export default function EpsHomePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const info = api.epsTest.setInfo.useQuery({ setId: id })
  const history = api.epsTest.history.useQuery({ setId: id })
  const generate = api.epsTest.generate.useMutation()
  const [opening, setOpening] = useState(false)
  const busy = generate.isLoading || opening

  async function create() {
    const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    try {
      const test = await generate.mutateAsync({ setId: id, requestId })
      setOpening(true)
      router.push(`/set/${id}/eps/${test.id}`)
    } catch {
      // Lỗi hiển thị qua generate.error
    }
  }

  const notEnough = info.data && info.data.vocabularyCount < info.data.minWords

  return (
    <EpsShell>
      <Link href={`/set/${id}`} className="text-sm font-medium text-primary-600">
        ← Quay lại Set
      </Link>

      {info.isLoading && <p className="mt-6 text-sm text-slate-500">Đang tải thông tin Set…</p>}
      {info.error && <p className="mt-6 text-sm text-red-600">Không tải được Set này.</p>}

      {info.data && (
        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h1 className="font-display text-2xl font-bold text-slate-900">EPS Test · {info.data.title}</h1>
          <p className="mt-2 text-sm text-slate-600">
            Đề luyện từ vựng theo phong cách EPS-TOPIK, không phải đề thi chính thức.
          </p>
          <p className="mt-3 text-sm font-medium text-slate-800">
            {info.data.vocabularyCount} từ vựng · {info.data.questionCount} câu mỗi đề
          </p>
          {notEnough && (
            <p className="mt-2 text-sm text-amber-700">Set cần ít nhất {info.data.minWords} từ vựng để tạo đề.</p>
          )}
          <Button variant="gradient" className="mt-4 w-full" onClick={create} loading={busy} disabled={busy || !!notEnough}>
            {busy ? "Đang tạo đề…" : "Tạo đề mới"}
          </Button>
          {busy && (
            <p role="status" className="mt-2 text-center text-xs text-slate-500">
              Việc tạo đề có thể mất vài phút. Bạn đừng đóng trang.
            </p>
          )}
          {generate.error && (
            <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {generate.error.data ? generate.error.message : "Mất kết nối. Bạn kiểm tra mạng rồi thử lại."}
            </p>
          )}
        </section>
      )}

      <h2 className="mb-3 mt-8 text-xs font-semibold uppercase tracking-wider text-slate-500">Lịch sử EPS Test</h2>
      {history.isLoading && <p className="text-sm text-slate-500">Đang tải lịch sử…</p>}
      {history.error && <p className="text-sm text-red-600">Không tải được lịch sử.</p>}
      {history.data?.length === 0 && <p className="text-sm text-slate-500">Chưa có đề nào.</p>}
      <div className="flex flex-col gap-3">
        {history.data?.map((test) => (
          <div key={test.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">{test.setTitle}</p>
                <p className="text-xs text-slate-500">
                  {test.createdAt.toLocaleString("vi-VN")} · {test.attempts.length} lần làm
                </p>
              </div>
              <Link href={`/set/${id}/eps/${test.id}`}>
                <Button variant="secondary" size="sm">
                  {test.attempts.length ? "Làm lại" : "Làm bài"}
                </Button>
              </Link>
            </div>
            {test.attempts.map((a) => (
              <Link
                key={a.id}
                href={`/set/${id}/eps/${test.id}?attempt=${a.id}`}
                className="mt-2 block rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
              >
                {a.createdAt.toLocaleString("vi-VN")} · Điểm {a.correct}/{a.total} · Đúng {a.correct} · Sai{" "}
                {a.total - a.correct}
              </Link>
            ))}
          </div>
        ))}
      </div>
    </EpsShell>
  )
}
