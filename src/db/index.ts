import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedDefaults } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * DEUX BASES, UN SEUL CODE.
 *
 * - `DATABASE_URL` posée : n'importe quel Postgres (Supabase, Neon, serveur
 *   perso…), via postgres-js.
 * - Sinon : PGlite, un vrai Postgres compilé en WebAssembly, stocké dans
 *   ./data. Rien à installer, idéal en local ou sur un petit serveur.
 *
 * Les migrations (dossier ./drizzle) s'appliquent au premier accès, puis les
 * réglages par défaut sont posés une seule fois.
 */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, { max: 5, prepare: false });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    await seedDefaults(db as unknown as Db);
    return db as unknown as Db;
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  // `memory://` : base en mémoire, effacée à l'arrêt (tests).
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "pglite");
  if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  await seedDefaults(db as unknown as Db);
  return db as unknown as Db;
}

// Une seule connexion par processus, même quand Next recharge les modules
// en développement : deux PGlite sur le même dossier le corrompraient.
const globalForDb = globalThis as unknown as { __crmDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!globalForDb.__crmDb) {
    globalForDb.__crmDb = connect().catch((err) => {
      globalForDb.__crmDb = undefined;
      throw err;
    });
  }
  return globalForDb.__crmDb;
}

export { schema };
