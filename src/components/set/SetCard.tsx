"use client"

import { T } from "@/lib/i18n"

import Link from "next/link"
import { BookOpen } from "lucide-react"

type SetCardProps = {
  id: string
  title: string
  description: string | null
  cardCount: number
  graduatedCount?: number
}

export function SetCard({ id, title, description, cardCount, graduatedCount = 0 }: SetCardProps) {
  const progress = cardCount > 0 ? (graduatedCount / cardCount) * 100 : 0
  
  let gradientClass = "from-primary-500 to-primary-400"
  if (progress >= 100 && cardCount > 0) {
    gradientClass = "from-green-500 to-emerald-400"
  } else if (progress > 0) {
    gradientClass = "from-yellow-400 to-orange-400"
  }

  return (
    <Link
      href={`/set/${id}`}
      className="group card-hover relative overflow-hidden"
    >
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-0 transition-opacity duration-200 group-hover:opacity-100 ${gradientClass}`} />
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
          <BookOpen className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-4">
            <h3 className="line-clamp-1 font-display text-base font-semibold text-slate-900">
              {title}
            </h3>
            {progress > 0 && (
              <div className="relative h-6 w-6 shrink-0" title={`${Math.round(progress)}% đã thuộc`}>
                <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-200"
                    strokeWidth="4"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className={progress >= 100 ? "text-green-500" : "text-yellow-500"}
                    strokeDasharray={`${progress}, 100`}
                    strokeWidth="4"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
              </div>
            )}
          </div>
          {description && (
            <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">
              {description}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span>
              {cardCount} {cardCount === 1 ? "card" : <T k="cards" />}
            </span>
            {graduatedCount > 0 && (
              <span className={progress >= 100 ? "text-green-500" : "text-yellow-500"}>
                {graduatedCount}/{cardCount} đã thuộc
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  )
}
