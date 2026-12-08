import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { completeConnection } from "@/server/google";

const STATE_COOKIE = "crm_google_state";

/** Retour de Google : on vérifie le `state`, on échange le code, on range le jeton. */
export async function GET(request: NextRequest) {
  const back = (status: string, message?: string) => {
    const url = new URL("/parametres", request.url);
    url.searchParams.set("google", status);
    if (message) url.searchParams.set("message", message.slice(0, 300));
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/google" });
    return res;
  };

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const params = request.nextUrl.searchParams;
  if (params.get("error")) {
    return back("erreur", params.get("error") === "access_denied" ? "Vous avez refusé l'accès à Google Agenda." : params.get("error")!);
  }
  const state = params.get("state");
  if (!state || state !== request.cookies.get(STATE_COOKIE)?.value) {
    return back("erreur", "La demande de connexion a expiré. Recommencez depuis les Paramètres.");
  }
  const code = params.get("code");
  if (!code) return back("erreur", "Google n'a renvoyé aucun code d'autorisation.");

  try {
    await completeConnection(user.id, code, request.nextUrl.origin);
    return back("connecte");
  } catch (err) {
    return back("erreur", err instanceof Error ? err.message : String(err));
  }
}
