import { z } from "zod";
import { DEFAULT_STATUS, isLeadStatus } from "./pipeline";

const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

/** Ajoute https:// à « linkedin.com/in/… » : un lien sans protocole ne s'ouvre pas. */
const optionalUrl = optionalText(500).transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v));

export const leadInputSchema = z
  .object({
    firstName: optionalText(80),
    lastName: optionalText(80),
    email: optionalText(200).refine((v) => !v || z.email().safeParse(v).success, "Adresse email invalide."),
    phone: optionalText(40),
    company: optionalText(120),
    jobTitle: optionalText(120),
    linkedinUrl: optionalUrl,
    website: optionalUrl,
    city: optionalText(120),
    source: optionalText(80),
    status: z
      .string()
      .optional()
      .transform((v) => (isLeadStatus(v) ? v : DEFAULT_STATUS)),
  })
  .refine((v) => v.firstName || v.lastName || v.company || v.email, {
    message: "Indiquez au moins un nom, une entreprise ou un email.",
  });

export type LeadInput = z.input<typeof leadInputSchema>;
export type LeadValues = z.output<typeof leadInputSchema>;
