import { describe, expect, it } from "vitest";
import { renderTemplate, templateValues, unknownVariables, formatDuration } from "./templates";

const values = templateValues({
  lead: { firstName: "Camille", lastName: "Martin", company: "" },
  start: new Date("2026-12-10T13:30:00Z"),
  durationMinutes: 45,
  workspaceName: "Acme",
  me: { name: "Max", email: "max@example.com" },
  timeZone: "Europe/Paris",
});

describe("renderTemplate", () => {
  it("remplace les variables connues", () => {
    expect(renderTemplate("Bonjour {{prenom}} {{ nom }}", values)).toBe("Bonjour Camille Martin");
  });

  it("écrit la date et l'heure dans le fuseau demandé", () => {
    expect(renderTemplate("{{date}} à {{heure}} ({{duree}})", values)).toBe("jeudi 10 décembre à 14:30 (45 min)");
  });

  it("prend la première valeur non vide d'une liste", () => {
    expect(renderTemplate("{{espace}} × {{entreprise|nom_complet}}", values)).toBe("Acme × Camille Martin");
  });

  it("laisse visible une variable inconnue", () => {
    expect(renderTemplate("Salut {{prénom}} {{inconnu}}", values)).toBe("Salut {{prénom}} {{inconnu}}");
    expect(unknownVariables("{{prenom}} {{inconnu|nom}}")).toEqual(["inconnu"]);
  });
});

describe("formatDuration", () => {
  it("formate minutes et heures", () => {
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(90)).toBe("1 h 30");
  });
});
