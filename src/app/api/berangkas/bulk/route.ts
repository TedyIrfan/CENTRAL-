import { handleError, readJson } from "@/lib/errors";
import { createUnitsBulk } from "@/lib/berangkas";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createUnitsBulk(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
