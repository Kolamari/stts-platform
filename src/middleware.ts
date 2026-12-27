import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  if (["POST", "PATCH", "PUT", "DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      const expected = `${request.nextUrl.protocol}//${request.nextUrl.host}`;
      if (origin !== expected) return NextResponse.json({ success: false, error: { code: "CSRF_REJECTED", message: "Cross-origin requests are not accepted." } }, { status: 403 });
    }
  }
  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  return response;
}

export const config = { matcher: ["/api/:path*"] };
