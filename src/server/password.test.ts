import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("mots de passe", () => {
  it("vérifie le bon mot de passe et refuse les autres", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("mauvais", hash)).toBe(false);
    expect(await verifyPassword("x", "abimé")).toBe(false);
  });
});
