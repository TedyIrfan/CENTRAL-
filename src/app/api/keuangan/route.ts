import { handleError } from "@/lib/errors";
import { financeOverview } from "@/lib/keuangan";

export async function GET(request: Request) {
  try {
    const sp = new URL(request.url).searchParams;
    const data = await financeOverview({
      period: sp.get("period"),
      month: sp.get("month"),
      date: sp.get("date"),
      week: sp.get("week"),
    });
    return Response.json({ data });
  } catch (err) {
    return handleError(err);
  }
}
