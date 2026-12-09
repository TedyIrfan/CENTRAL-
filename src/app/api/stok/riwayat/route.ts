import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { listHistory, parseHistoryParams } from "@/lib/stok";

export async function GET(request: NextRequest) {
  await connection();
  try {
    return Response.json(await listHistory(parseHistoryParams(request.nextUrl.searchParams)));
  } catch (err) {
    return handleError(err);
  }
}
