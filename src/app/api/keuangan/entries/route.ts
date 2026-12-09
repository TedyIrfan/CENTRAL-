import { handleError, readJson } from "@/lib/errors";
import { createFinanceEntry } from "@/lib/keuangan";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createFinanceEntry(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
