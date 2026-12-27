"use client"

import { useSyncExternalStore } from "react"
import { vi } from "./i18n-vi"

export type Lang = "vi" | "en"
const KEY = "lang"
const listeners = new Set<() => void>()
let current: Lang | null = null

function read(): Lang {
  if (current) return current
  try {
    current = localStorage.getItem(KEY) === "en" ? "en" : "vi"
  } catch {
    current = "vi"
  }
  return current
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setLang(lang: Lang) {
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {}
  document.documentElement.lang = lang
  listeners.forEach((fn) => fn())
}

export function useI18n() {
  const lang = useSyncExternalStore(subscribe, read, () => "vi" as Lang)
  const t = (key: string) => (lang === "vi" ? (vi[key] ?? key) : key)
  return { lang, t }
}

export function T({ k }: { k: string }) {
  return <>{useI18n().t(k)}</>
}

export function LanguageToggle() {
  const { lang } = useI18n()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "vi" ? "en" : "vi")}
      aria-label={lang === "vi" ? "Switch to English" : "Chuyển sang tiếng Việt"}
      className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
    >
      {lang === "vi" ? "VI" : "EN"}
    </button>
  )
}
