import { handleError, parseId } from "@/lib/errors";
import { itemDetail } from "@/lib/stok";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await itemDetail(id) });
  } catch (err) {
    return handleError(err);
  }
}
