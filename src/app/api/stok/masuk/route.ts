import { handleError, readJson } from "@/lib/errors";
import { createBatch } from "@/lib/stok";

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createBatch(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
