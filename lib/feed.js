import { reminderPath } from "./settings.js";
function openFeed(ctx) {
  const listeners = /* @__PURE__ */ new Set();
  const encoder = new TextEncoder();
  const heartbeat = encoder.encode("\n");
  ctx.connection.fetch.register({
    path: reminderPath,
    methods: ["GET"],
    requestBody: "buffered",
    async fetch(request) {
      const { signal } = request;
      if (signal.aborted) return new Response(null, { status: 204 });
      let listener;
      const body = new ReadableStream({
        start(controller) {
          listener = {
            desktop: new URL(request.url).searchParams.get("desktop") === "1",
            write(chunk) {
              if ((controller.desiredSize ?? 0) <= 0) return listener.close();
              controller.enqueue(chunk);
            },
            close() {
              if (!listeners.delete(listener)) return;
              signal.removeEventListener("abort", listener.close);
              controller.close();
            }
          };
          listeners.add(listener);
          signal.addEventListener("abort", listener.close, { once: true });
          listener.write(heartbeat);
        },
        cancel() {
          listeners.delete(listener);
          signal.removeEventListener("abort", listener.close);
        }
      }, { highWaterMark: 32 });
      return new Response(body, { headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Content-Type-Options": "nosniff"
      } });
    }
  });
  ctx.effect(() => {
    const timer = setInterval(() => {
      for (const listener of listeners) listener.write(heartbeat);
    }, 2e4);
    timer.unref();
    return () => {
      clearInterval(timer);
      for (const listener of listeners) listener.close();
    };
  }, "dsh-nudge: close reminder streams");
  return (output) => {
    let selected;
    for (const listener of listeners) {
      if (!selected?.desktop || listener.desktop) selected = listener;
    }
    selected?.write(encoder.encode(JSON.stringify(output) + "\n"));
  };
}
export {
  openFeed
};
