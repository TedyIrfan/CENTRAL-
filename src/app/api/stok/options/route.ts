import { connection } from "next/server";
import { handleError } from "@/lib/errors";
import { itemOptions } from "@/lib/stok";

export async function GET() {
  await connection();
  try {
    return Response.json({ data: await itemOptions() });
  } catch (err) {
    return handleError(err);
  }
}
