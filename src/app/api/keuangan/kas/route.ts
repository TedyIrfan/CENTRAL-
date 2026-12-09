import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { kasOverview } from "@/lib/keuangan";

export async function GET() {
  await connection();
  try {
    return Response.json({ data: await kasOverview() });
  } catch (err) {
    return handleError(err);
  }
}
