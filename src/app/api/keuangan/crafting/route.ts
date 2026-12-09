import { handleError, readJson } from "@/lib/errors";
import { createCraftingRun } from "@/lib/keuangan";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createCraftingRun(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
