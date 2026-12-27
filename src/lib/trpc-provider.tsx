"use client"

import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { httpBatchLink } from "@trpc/client"
import { createTRPCReact } from "@trpc/react-query"
import { useState } from "react"
import superjson from "superjson"
import type { AppRouter } from "@/server/routers/_app"
import { getDeviceId } from "./local-storage"
import { SaveErrorBanner, SAVE_ERROR_EVENT } from "@/components/study/SaveErrorBanner"

export const api = createTRPCReact<AppRouter>()

function getBaseUrl() {
  if (typeof window !== "undefined") return ""
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return `http://localhost:${process.env.PORT ?? 3000}`
}

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        mutationCache: new MutationCache({
          onError: (_error, _variables, _context, mutation) => {
            if (mutation.meta?.savesProgress) window.dispatchEvent(new Event(SAVE_ERROR_EVENT))
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      }),
  )

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        httpBatchLink({
          url: `${getBaseUrl()}/api/trpc`,
          headers: () => ({
            "x-device-id": getDeviceId(),
            "x-tz-offset": String(new Date().getTimezoneOffset()),
          }),
        }),
      ],
      transformer: superjson,
    }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <api.Provider client={trpcClient} queryClient={queryClient}>
        {children}
        <SaveErrorBanner />
      </api.Provider>
    </QueryClientProvider>
  )
}
