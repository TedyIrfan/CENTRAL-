import { handleError, parseId, readJson } from "@/lib/errors";
import { deleteUserAccount, requireSessionUser, updateUserAccount } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const actor = await requireSessionUser();
    const id = parseId((await params).id);
    const updated = await updateUserAccount(id, await readJson(request), actor.id);
    return Response.json({ data: updated });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const actor = await requireSessionUser();
    const id = parseId((await params).id);
    const deleted = await deleteUserAccount(id, actor.id);
    return Response.json({ data: deleted });
  } catch (err) {
    return handleError(err);
  }
}
