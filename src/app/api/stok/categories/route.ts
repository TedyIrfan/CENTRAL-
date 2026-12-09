import { connection } from "next/server";
import { handleError, readJson } from "@/lib/errors";
import { createCategory, listCategories } from "@/lib/stok";

export async function GET() {
  await connection();
  try {
    return Response.json({ data: await listCategories() });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  try {
    return Response.json({ data: await createCategory(await readJson(request)) }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
