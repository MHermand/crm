import { NextResponse, type NextRequest } from "next/server";

/**
 * Le portier : sans cookie de session, retour à la connexion. La session
 * elle-même est vérifiée en base par chaque page et chaque action
 * (`requireUser`) — ce filtre ne fait qu'éviter d'afficher une page vide.
 */
const PUBLIC = ["/login", "/setup"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (!request.cookies.has("crm_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
