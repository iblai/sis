import { NextResponse } from "next/server";
import { isAuthSpaUrl } from "@/lib/iblai/auth-redirect";

/**
 * Same-origin hop to the Auth SPA (the SDK's `authRedirectProxy`). Only its sign-in, sign-out and
 * join pages are valid targets; anything else lands on the 400 page (D-55, AUTH-09).
 */
export async function GET(request: Request) {
  const target = new URL(request.url).searchParams.get("to");
  if (!target || !isAuthSpaUrl(target)) {
    return NextResponse.redirect(new URL("/error/400", request.url));
  }
  return NextResponse.redirect(target);
}
