import { defineConfig } from "drizzle-kit";

// Les migrations sont générées depuis src/db/schema.ts (`npm run db:generate`)
// et appliquées automatiquement au démarrage de l'app (src/db/index.ts).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
