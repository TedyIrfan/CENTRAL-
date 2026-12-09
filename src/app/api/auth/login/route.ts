import { NextResponse } from "next/server";
import { handleError, readJson } from "@/lib/errors";
import { authenticateUser } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const user = await authenticateUser(body.username, body.password);
    const token = await signSession(user);

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const res = NextResponse.json({ data: user });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (err) {
    return handleError(err);
  }
}
