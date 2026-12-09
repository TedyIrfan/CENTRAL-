import { handleError, parseId, readJson } from "@/lib/errors";
import { deleteCategory, updateCategory } from "@/lib/stok";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await updateCategory(id, await readJson(request)) });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await deleteCategory(id) });
  } catch (err) {
    return handleError(err);
  }
}
