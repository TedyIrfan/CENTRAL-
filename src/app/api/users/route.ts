import { connection } from "next/server";
import { handleError, readJson } from "@/lib/errors";
import { createUserAccount, listUsers, requireSessionUser } from "@/lib/auth";

export async function GET() {
  await connection();
  try {
    await requireSessionUser();
    return Response.json({ data: await listUsers() });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireSessionUser();
    const created = await createUserAccount(await readJson(request));
    return Response.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
