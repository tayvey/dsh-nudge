import type { Context } from '@deepseek-ai/cordis'
import { reminderPath, type Output } from './settings.js'

interface Route {
  path: string
  methods: ['GET']
  requestBody: 'buffered'
  fetch(request: Request): Promise<Response>
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    connection: { fetch: { register(route: Route): () => Promise<void> } }
  }
}

interface Listener {
  desktop: boolean
  write(chunk: Uint8Array): void
  close(): void
}

// Connection's exact Fetch routes are authenticated and restricted to the
// owner. Nothing is written to a session, local file or separate HTTP server.
export function openFeed(ctx: Context) {
  const listeners = new Set<Listener>()
  const encoder = new TextEncoder()
  const heartbeat = encoder.encode('\n')
  ctx.connection.fetch.register({
    path: reminderPath,
    methods: ['GET'],
    requestBody: 'buffered',
    async fetch(request) {
      const { signal } = request
      if (signal.aborted) return new Response(null, { status: 204 })
      let listener: Listener
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          listener = {
            desktop: new URL(request.url).searchParams.get('desktop') === '1',
            write(chunk) {
              // A stalled reader must not build up a backlog of stale alerts.
              if ((controller.desiredSize ?? 0) <= 0) return listener.close()
              controller.enqueue(chunk)
            },
            close() {
              if (!listeners.delete(listener)) return
              signal.removeEventListener('abort', listener.close)
              controller.close()
            },
          }
          listeners.add(listener)
          signal.addEventListener('abort', listener.close, { once: true })
          listener.write(heartbeat)
        },
        cancel() {
          listeners.delete(listener)
          signal.removeEventListener('abort', listener.close)
        },
      }, { highWaterMark: 32 })
      return new Response(body, { headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Content-Type-Options': 'nosniff',
      } })
    },
  })

  ctx.effect(() => {
    const timer = setInterval(() => {
      for (const listener of listeners) listener.write(heartbeat)
    }, 20000)
    timer.unref()
    return () => {
      clearInterval(timer)
      for (const listener of listeners) listener.close()
    }
  }, 'dsh-nudge: close reminder streams')

  return (output: Output) => {
    // Use one window per host. A newly opened browser tab should not steal
    // notifications from a connected desktop window.
    let selected: Listener | undefined
    for (const listener of listeners) {
      if (!selected?.desktop || listener.desktop) selected = listener
    }
    selected?.write(encoder.encode(JSON.stringify(output) + '\n'))
  }
}
