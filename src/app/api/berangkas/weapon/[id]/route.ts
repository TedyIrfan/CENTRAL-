import { handleError, parseId } from "@/lib/errors";
import { weaponInfo } from "@/lib/berangkas";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return Response.json({ data: await weaponInfo(id) });
  } catch (err) {
    return handleError(err);
  }
}
