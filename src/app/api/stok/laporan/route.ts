import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { dailyReport, monthlyReport, weeklyReport } from "@/lib/stok";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const sp = request.nextUrl.searchParams;
    const week = sp.get("week");
    if (week) return Response.json({ data: await weeklyReport(week) });
    const date = sp.get("date");
    if (date) return Response.json({ data: await dailyReport(date) });
    return Response.json({ data: await monthlyReport(sp.get("month")) });
  } catch (err) {
    return handleError(err);
  }
}
