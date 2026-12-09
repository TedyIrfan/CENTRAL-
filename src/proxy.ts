import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyBotSecret, verifySession } from "@/lib/session";

const PUBLIC_API_PATHS = new Set(["/api/auth/login", "/api/auth/logout", "/api/auth/me"]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (PUBLIC_API_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);

  if (pathname.startsWith("/api/")) {
    if (session || verifyBotSecret(request.headers.get("x-bot-secret"))) {
      return NextResponse.next();
    }
    return NextResponse.json({ error: "Silakan login terlebih dahulu" }, { status: 401 });
  }

  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    const target = `${pathname}${search}`;
    if (target && target !== "/") {
      loginUrl.searchParams.set("next", target);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|logo\\.png|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
