import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  await connection();
  try {
    return Response.json({ data: await getSessionUser() });
  } catch (err) {
    return handleError(err);
  }
}
