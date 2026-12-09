import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { vaultStats } from "@/lib/berangkas";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const raw = request.nextUrl.searchParams.get("itemId");
    const itemId = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
    return Response.json({ data: await vaultStats(itemId) });
  } catch (err) {
    return handleError(err);
  }
}
