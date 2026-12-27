"use client"

import { useEffect, useState } from "react"

export const SAVE_ERROR_EVENT = "progress-save-error"

export function SaveErrorBanner() {
  const [failed, setFailed] = useState(0)

  useEffect(() => {
    const onError = () => setFailed((n) => n + 1)
    window.addEventListener(SAVE_ERROR_EVENT, onError)
    return () => window.removeEventListener(SAVE_ERROR_EVENT, onError)
  }, [])

  if (failed === 0) return null

  return (
    <div
      role="alert"
      className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-lg"
    >
      <p className="flex-1">
        Chưa lưu được {failed} lượt ôn. Kiểm tra mạng hoặc đăng nhập lại rồi ôn lại các thẻ đó.
      </p>
      <button type="button" onClick={() => setFailed(0)} className="font-semibold">
        Đóng
      </button>
    </div>
  )
}
