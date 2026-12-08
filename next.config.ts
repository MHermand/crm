import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite charge un binaire WebAssembly : il doit rester un module Node
  // ordinaire, hors du bundle serveur.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
