import { handleError, parseId, readJson } from "@/lib/errors";
import { deleteBatch, updateBatch } from "@/lib/stok";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await updateBatch(id, await readJson(request)) });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await deleteBatch(id) });
  } catch (err) {
    return handleError(err);
  }
}
