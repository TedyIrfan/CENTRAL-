import { handleError, readJson } from "@/lib/errors";
import { bulkUpdateVaultStatus } from "@/lib/berangkas";

export async function PATCH(request: Request) {
  try {
    return Response.json({ data: await bulkUpdateVaultStatus(await readJson(request)) });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  try {
    return Response.json({ data: await bulkUpdateVaultStatus(await readJson(request)) });
  } catch (err) {
    return handleError(err);
  }
}
