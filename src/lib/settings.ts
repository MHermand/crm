import { z } from "zod";

/**
 * LES RÉGLAGES DE L'ESPACE. Chaque groupe est rangé sous sa clé dans la table
 * `settings` ; une valeur absente ou abîmée retombe sur le défaut, champ par
 * champ, pour qu'un réglage ajouté plus tard n'efface pas les autres.
 */

export const workspaceSchema = z.object({
  /** Le nom affiché dans l'app et utilisable dans les messages : {{espace}}. */
  name: z.string().trim().min(1).max(80).catch("Mon CRM"),
});

export const visioSchema = z.object({
  titleTemplate: z.string().max(200).catch(""),
  messageTemplate: z.string().max(5000).catch(""),
  durationMinutes: z.number().int().min(5).max(480).catch(30),
  /** Ajouter un lien Google Meet à l'invitation. */
  addMeetLink: z.boolean().catch(true),
});

export type WorkspaceSettings = z.infer<typeof workspaceSchema>;
export type VisioSettings = z.infer<typeof visioSchema>;

export const DEFAULT_WORKSPACE: WorkspaceSettings = { name: "Mon CRM" };

export const DEFAULT_VISIO: VisioSettings = {
  titleTemplate: "{{espace}} × {{entreprise|nom_complet}}",
  messageTemplate: [
    "Bonjour {{prenom}},",
    "",
    "Je vous confirme notre échange en visio le {{date}} à {{heure}} ({{duree}}).",
    "",
    "Le lien de connexion figure dans cette invitation. N'hésitez pas à me faire part de vos questions d'ici là.",
    "",
    "À très vite,",
    "{{mon_nom}}",
  ].join("\n"),
  durationMinutes: 30,
  addMeetLink: true,
};

export const SETTINGS_DEFAULTS = {
  workspace: DEFAULT_WORKSPACE,
  visio: DEFAULT_VISIO,
} as const;

export type SettingsKey = keyof typeof SETTINGS_DEFAULTS;

const SCHEMAS = { workspace: workspaceSchema, visio: visioSchema } as const;

/** Fusionne une valeur lue en base avec les défauts, champ par champ. */
export function parseSettings<K extends SettingsKey>(key: K, raw: unknown): (typeof SETTINGS_DEFAULTS)[K] {
  const defaults = SETTINGS_DEFAULTS[key];
  const merged = { ...defaults, ...(raw && typeof raw === "object" ? raw : {}) };
  const parsed = SCHEMAS[key].safeParse(merged);
  if (!parsed.success) return defaults;
  // Un modèle vidé par erreur ne doit pas envoyer une invitation sans titre.
  if (key === "visio") {
    const v = parsed.data as VisioSettings;
    return {
      ...v,
      titleTemplate: v.titleTemplate.trim() || DEFAULT_VISIO.titleTemplate,
    } as (typeof SETTINGS_DEFAULTS)[K];
  }
  return parsed.data as (typeof SETTINGS_DEFAULTS)[K];
}
