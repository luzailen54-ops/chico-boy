import { db } from "@/infrastructure/database";
import { getPrincipal } from "@/modules/identity/access";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const asset = await db.mediaAsset.findUnique({ where: { id }, include: { images: { include: { product: { include: { brand: true, category: true } } } } } });
  if(!asset) return new Response(null, { status: 404 });
  const isPublic = asset.images.some(i => i.product.active && i.product.visible && i.product.brand.active && i.product.category.active);
  if(!isPublic) { const principal = await getPrincipal(); if(!principal?.active || !principal.permissions.includes("catalog.read")) return new Response(null, { status: 404 }); }
  if(!/^[a-f0-9-]+\.(png|jpg|webp)$/.test(asset.storageKey)) return new Response(null, { status: 404 });
  try { const bytes = await readFile(join(process.cwd(), ".local", "media", asset.storageKey)); return new Response(bytes, { headers: { "Content-Type": asset.mimeType, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=60" } }); }
  catch { return new Response(null, { status: 404 }); }
}
