import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { handleError, readJson } from "@/lib/errors";
import { createItem, listCatalog } from "@/lib/stok";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    return Response.json({ data: await listCatalog(search?.trim() || undefined) });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createItem(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
