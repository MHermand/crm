import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { authorizationUrl, googleConfigured } from "@/server/google";
import { randomToken } from "@/server/secret";

const STATE_COOKIE = "crm_google_state";

/** Envoie l'utilisateur chez Google pour autoriser l'accès à son agenda. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  if (!googleConfigured()) return NextResponse.redirect(new URL("/parametres?google=non-configure", request.url));

  // Le `state` protège le retour : seul ce navigateur peut terminer la connexion.
  const state = randomToken(24);
  const response = NextResponse.redirect(authorizationUrl(request.nextUrl.origin, state, user.email));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/google",
    maxAge: 600,
  });
  return response;
}
