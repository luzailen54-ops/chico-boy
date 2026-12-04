import { quoteCart, createOrder } from "@/modules/orders/service";
import { ZodError } from "zod";
const hits = new Map<string, { count: number; until: number }>();
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if(!origin || origin !== new URL(request.url).origin) return Response.json({ error: "Origen no autorizado." }, { status: 403 });
  const key = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local"; const now = Date.now(); const current = hits.get(key);
  if(current && current.until > now && current.count >= 30) return Response.json({ error: "Demasiadas solicitudes. Intenta en un minuto." }, { status: 429 });
  if(hits.size > 10000) hits.clear(); hits.set(key, { count: current && current.until > now ? current.count+1 : 1, until: current && current.until > now ? current.until : now+60000 });
  try {
    const text = await request.text(); if(text.length > 30000) return Response.json({ error: "Solicitud demasiado grande." }, { status: 413 });
    const body = JSON.parse(text);
    if(body.action === "order") return Response.json(await createOrder(body));
    const quote = await quoteCart(body.items);
    return Response.json({ items: quote.lines.map(l => ({ id: l.id, name: l.name, quantity: l.quantity, ...(quote.settings.showPrices ? { price: l.price.toFixed(2) } : {}) })), ...(quote.settings.showPrices ? { subtotal: quote.total.toFixed(2) } : {}) });
  } catch(error) {
    const message = error instanceof ZodError ? "Revisa las cantidades y los datos de contacto." : error instanceof Error && (error.message.startsWith("Un producto") || error.message.startsWith("Los pedidos") || error.message.startsWith("La solicitud")) ? error.message : "No se pudo procesar. Intenta nuevamente.";
    return Response.json({ error: message }, { status: 400 });
  }
}
