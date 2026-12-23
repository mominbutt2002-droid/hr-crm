import { POSITIONS_CHANGED, positionsBus } from "@/features/positions/bus";
import { getLiveSnapshot } from "@/features/positions/service";
import { getCurrentUser } from "@/lib/session";

/** Поток Server-Sent Events: новый снимок «кто где» при каждом изменении. Только админ. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") return new Response(null, { status: 403 });

  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const send = (chunk: string) => {
        if (!closed) controller.enqueue(enc.encode(chunk));
      };
      const push = async () => {
        try {
          const snap = await getLiveSnapshot();
          send(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
        } catch {
          /* следующая попытка — при следующем изменении */
        }
      };
      // Несколько пачек подряд — один снимок
      const onChange = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          void push();
        }, 250);
      };
      const heartbeat = setInterval(() => send(": ping\n\n"), 15_000);
      positionsBus.on(POSITIONS_CHANGED, onChange);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        if (timer) clearTimeout(timer);
        positionsBus.off(POSITIONS_CHANGED, onChange);
        try {
          controller.close();
        } catch {
          /* уже закрыт */
        }
      };
      req.signal.addEventListener("abort", cleanup);
      send("retry: 3000\n\n");
      void push();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
