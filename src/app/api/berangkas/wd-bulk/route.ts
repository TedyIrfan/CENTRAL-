import { handleError, readJson } from "@/lib/errors";
import { wdUnitsBulk } from "@/lib/berangkas";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await wdUnitsBulk(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
