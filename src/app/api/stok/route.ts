import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { listCategories, listStock, parseStockParams, stockStats } from "@/lib/stok";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const params = parseStockParams(request.nextUrl.searchParams);
    const [data, stats, categories] = await Promise.all([
      listStock(params),
      stockStats(),
      listCategories(),
    ]);
    return Response.json({ data, stats, categories });
  } catch (err) {
    return handleError(err);
  }
}
