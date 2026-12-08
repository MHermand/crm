import { format, isToday, isTomorrow, isYesterday } from "date-fns";
import { fr } from "date-fns/locale";

/** « Aujourd'hui 14:30 », « Demain 09:00 », « 12 déc. 2026 ». */
export function formatWhen(date: Date | string | null | undefined, withTime = true): string {
  if (!date) return "—";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  const time = withTime && (d.getHours() !== 0 || d.getMinutes() !== 0) ? ` ${format(d, "HH:mm")}` : "";
  if (isToday(d)) return `Aujourd'hui${time}`;
  if (isTomorrow(d)) return `Demain${time}`;
  if (isYesterday(d)) return `Hier${time}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${format(d, sameYear ? "d MMM" : "d MMM yyyy", { locale: fr })}${time}`;
}

export function formatFull(date: Date | string): string {
  return format(new Date(date), "EEEE d MMMM yyyy 'à' HH:mm", { locale: fr });
}

export function isOverdue(date: Date | string | null | undefined, now = new Date()): boolean {
  if (!date) return false;
  return new Date(date).getTime() < now.getTime();
}

/** Valeur d'un champ <input type="datetime-local"> dans le fuseau du navigateur. */
export function toLocalInput(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}
