"use client"

import { useState, useEffect } from "react"
import { api } from "@/lib/trpc-provider"
import { isTermCorrect } from "@/lib/answer-check"
import { buildCloze, type Example } from "@/lib/cloze"
import type { Flashcard } from "@/types"
import { Button } from "@/components/ui/Button"
import { CheckCircle2, XCircle, Loader2 } from "lucide-react"

interface ClozeCardProps {
  card: Flashcard
  onCorrect: () => void
  onIncorrect: () => void
}

export function ClozeCard({ card, onCorrect, onIncorrect }: ClozeCardProps) {
  const [input, setInput] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)
  
  const generate = api.sentences.generateAndSaveExamples.useMutation()

  // Component được gắn lại theo từng thẻ (key={card.id}), nên chỉ cần gọi một lần.
  useEffect(() => {
    if (!card.examples) {
      generate.mutate({ cardId: card.id, word: card.term, definition: card.definition, language: "vi" })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Đọc thẳng kết quả vừa sinh: bộ thẻ đang học là bản đã chốt, không tự cập nhật.
  const examples = (card.examples ?? generate.data?.examples) as Example[] | undefined
  const cloze = examples ? buildCloze(card.term, examples) : null
  // Không có câu che được (hoặc AI lỗi): hỏi từ theo nghĩa thay vì để lộ đáp án.
  const askByMeaning = !cloze && (!!examples || generate.isError)
  const ready = !!cloze || askByMeaning
  const answer = cloze?.answer ?? card.term

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    
    const correct = isTermCorrect(input, card.term) || isTermCorrect(input, answer)
    setIsCorrect(correct)
    setSubmitted(true)
  }

  const handleNext = () => {
    if (isCorrect) onCorrect()
    else onIncorrect()
    setInput("")
    setSubmitted(false)
  }

  return (
    <div className="flex w-full max-w-md flex-col items-center justify-center rounded-2xl border border-primary-100 bg-white p-8 shadow-lg">
      <div className="mb-6 flex flex-col items-center text-center">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary-400">
          {askByMeaning ? "Gõ từ tiếng Hàn" : "Điền từ còn thiếu"}
        </p>
        
        {cloze ? (
          <>
            <p className="text-xl font-medium text-primary-900 leading-relaxed mb-4">{cloze.sentence}</p>
            <p className="text-sm text-primary-500 italic">&quot;{cloze.example.translation}&quot;</p>
          </>
        ) : askByMeaning ? (
          <p className="text-xl font-medium text-primary-900 whitespace-pre-wrap">{card.definition}</p>
        ) : (
          <div className="flex flex-col items-center gap-2 text-primary-400">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm">Đang tạo câu ví dụ (AI)...</p>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={submitted || !ready}
          placeholder="Nhập từ..."
          className="w-full rounded-xl border-2 border-primary-100 px-4 py-3 text-center text-lg font-semibold focus:border-primary-500 focus:outline-none disabled:bg-gray-50"
          autoFocus
        />
        
        {!submitted ? (
          <Button type="submit" disabled={!input.trim() || !ready} variant="gradient" className="w-full">
            Kiểm tra
          </Button>
        ) : (
          <div className="flex flex-col gap-4">
            <div className={`flex items-center gap-2 rounded-xl p-4 ${isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
              {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              <div>
                <p className="font-bold">{isCorrect ? "Chính xác!" : "Chưa đúng!"}</p>
                {!isCorrect && <p className="text-sm mt-1">Đáp án đúng: <span className="font-bold">{answer === card.term ? card.term : `${answer} (${card.term})`}</span></p>}
              </div>
            </div>
            
            {cloze?.example.grammar_notes && (
              <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-800 text-left">
                <span className="font-bold block mb-1">Giải thích (AI):</span>
                {cloze.example.grammar_notes}
              </div>
            )}
            
            <Button onClick={handleNext} type="button" variant={isCorrect ? "primary" : "secondary"} className="w-full">
              Tiếp tục
            </Button>
          </div>
        )}
      </form>
    </div>
  )
}
