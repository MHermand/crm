import { describe, expect, it } from "vitest";
import { countByStage, isLeadStatus, stageLabel } from "./pipeline";
import { countsAsContact, daysSince, lastContactLabel } from "./interactions";
import { toCsv } from "./csv";
import { parseSettings, DEFAULT_VISIO } from "./settings";
import { leadInputSchema } from "./lead-input";

describe("pipeline", () => {
  it("compte les fiches par étape, dans l'ordre", () => {
    const tiles = countByStage(["nouveau", "client", "client", "perdu"]);
    expect(tiles.map((t) => [t.value, t.count])).toEqual([
      ["nouveau", 1],
      ["contacte", 0],
      ["qualifie", 0],
      ["opportunite", 0],
      ["client", 2],
      ["perdu", 1],
    ]);
    expect(tiles.find((t) => t.value === "client")?.share).toBe(50);
  });

  it("reconnaît les étapes", () => {
    expect(isLeadStatus("qualifie")).toBe(true);
    expect(isLeadStatus("lead")).toBe(false);
    expect(stageLabel("opportunite")).toBe("Opportunité");
  });
});

describe("interactions", () => {
  const now = new Date("2026-12-08T12:00:00Z").getTime();
  it("compte les jours depuis le dernier échange", () => {
    expect(daysSince("2026-12-05T12:00:00Z", now)).toBe(3);
    expect(daysSince("2026-12-09T12:00:00Z", now)).toBe(0);
    expect(lastContactLabel(null, now)).toBe("—");
    expect(lastContactLabel("2026-12-08T08:00:00Z", now)).toBe("Aujourd'hui");
    expect(lastContactLabel("2026-01-01T00:00:00Z", now)).toBe("+90 j");
  });

  it("ne compte pas les changements d'étape comme un échange", () => {
    expect(countsAsContact("appel")).toBe(true);
    expect(countsAsContact("statut")).toBe(false);
    expect(countsAsContact("note")).toBe(false);
  });
});

describe("csv", () => {
  it("échappe et neutralise les formules", () => {
    const csv = toCsv(["a", "b"], [["x;y", "=1+1"]]);
    expect(csv).toBe('﻿a;b\r\n"x;y";\'=1+1\r\n');
  });
});

describe("réglages", () => {
  it("complète une valeur partielle avec les défauts", () => {
    expect(parseSettings("visio", { durationMinutes: 45 })).toEqual({ ...DEFAULT_VISIO, durationMinutes: 45 });
    expect(parseSettings("visio", { titleTemplate: "  " }).titleTemplate).toBe(DEFAULT_VISIO.titleTemplate);
    expect(parseSettings("workspace", null).name).toBe("Mon CRM");
  });
});

describe("saisie d'une fiche", () => {
  it("exige au moins un nom, une entreprise ou un email", () => {
    expect(leadInputSchema.safeParse({ phone: "0600" }).success).toBe(false);
    expect(leadInputSchema.safeParse({ company: "Acme" }).success).toBe(true);
  });

  it("nettoie les champs et complète les liens", () => {
    const v = leadInputSchema.parse({ firstName: " Jean ", lastName: "", linkedinUrl: "linkedin.com/in/jean", status: "inconnu" });
    expect(v.firstName).toBe("Jean");
    expect(v.lastName).toBeNull();
    expect(v.linkedinUrl).toBe("https://linkedin.com/in/jean");
    expect(v.status).toBe("nouveau");
  });

  it("refuse un email mal formé", () => {
    expect(leadInputSchema.safeParse({ firstName: "A", email: "pas-un-email" }).success).toBe(false);
  });
});
