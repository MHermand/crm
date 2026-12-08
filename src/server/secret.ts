import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * LA CLÉ DE L'APP, dérivée d'AUTH_SECRET. Elle chiffre les jetons Google
 * stockés en base : une copie de la base seule ne donne pas accès aux agendas.
 *
 * En développement, une clé fixe sert de repli (avec un avertissement) pour que
 * `npm run dev` marche sans rien configurer. En production, AUTH_SECRET est
 * obligatoire.
 */
const DEV_FALLBACK = "crm-dev-secret-ne-pas-utiliser-en-production";

let warned = false;

function key(): Buffer {
  let secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET manquant : générez-en un avec `openssl rand -base64 32`.");
    }
    if (!warned) {
      console.warn("[crm] AUTH_SECRET absent : clé de développement utilisée.");
      warned = true;
    }
    secret = DEV_FALLBACK;
  }
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM ; sortie : iv.tag.texte, en base64url. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(payload: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
