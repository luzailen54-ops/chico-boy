import { requirePermission } from "@/modules/identity/access";
import { AccessError } from "@/shared/errors";
export async function GET() {
  try {
    const principal = await requirePermission("admin.access");
    return Response.json({ id: principal.id, permissions: principal.permissions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status });
    console.error("admin.session.failed");
    return Response.json({ error: "Servicio temporalmente no disponible." }, { status: 503 });
  }
}
