import { format } from "date-fns";
import type { Award } from "@/lib/api/awards";

export interface AwardVisualStyle {
  /** Subtle tinted surface for icon tiles & badges */
  tileClass: string;
  /** Tonal badge classes (full border + tinted bg + high-contrast text) */
  badgeClass: string;
  /** Accent icon color */
  iconClass: string;
  /** Subtle surface tint for spotlight/header accents */
  surfaceClass: string;
  /** Icon key so components can render crisp Lucide icons */
  icon: "trophy" | "clock" | "star" | "award";
}

/**
 * Parses an award month string ("YYYY-MM" or "YYYY-MM-DD") into a local Date
 * on the 1st of that month, preventing UTC timezone off-by-one shifts.
 */
export function parseAwardMonth(month: string | null | undefined): Date | null {
  if (!month) return null;
  const datePart = month.split("T")[0];
  const parts = datePart.split("-");
  const year = Number.parseInt(parts[0] ?? "", 10);
  const monthNum = Number.parseInt(parts[1] ?? "", 10);
  if (Number.isNaN(year) || Number.isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
    return null;
  }
  return new Date(year, monthNum - 1, 1);
}

/**
 * Formats an award month string (e.g. "2026-10") safely in local time.
 */
export function formatAwardMonth(
  month: string | null | undefined,
  pattern: string = "MMM yyyy",
): string {
  const parsed = parseAwardMonth(month);
  if (!parsed) return month || "—";
  return format(parsed, pattern);
}

/**
 * Formats the ISO/SQL awarded_at timestamp cleanly (e.g. "16 Oct 2026").
 */
export function formatAwardedAt(
  awardedAt: string | null | undefined,
  pattern: string = "d MMM yyyy",
): string {
  if (!awardedAt) return "—";
  const normalized = awardedAt.includes("T")
    ? awardedAt
    : awardedAt.replace(" ", "T");
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return awardedAt;
  return format(parsed, pattern);
}

/**
 * Returns the 4-digit year string for an award (from `month`, falling back to `awarded_at`).
 */
export function getAwardYear(award: Pick<Award, "month" | "awarded_at">): string {
  const fromMonth = parseAwardMonth(award.month);
  if (fromMonth) return String(fromMonth.getFullYear());

  if (award.awarded_at) {
    const normalized = award.awarded_at.includes("T")
      ? award.awarded_at
      : award.awarded_at.replace(" ", "T");
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
      return String(parsed.getFullYear());
    }
  }

  return "Other";
}

/**
 * Returns cohesive, accessible tonal classes for each award category.
 */
export function getAwardVisualStyle(awardType: string): AwardVisualStyle {
  switch (awardType) {
    case "staff_of_the_month":
      return {
        tileClass:
          "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
        badgeClass:
          "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200",
        iconClass: "text-amber-600 dark:text-amber-400",
        surfaceClass:
          "border-amber-500/25 bg-amber-50/60 dark:border-amber-400/20 dark:bg-amber-950/20",
        icon: "trophy",
      };
    case "most_punctual":
      return {
        tileClass:
          "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
        badgeClass:
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200",
        iconClass: "text-emerald-600 dark:text-emerald-400",
        surfaceClass:
          "border-emerald-500/25 bg-emerald-50/60 dark:border-emerald-400/20 dark:bg-emerald-950/20",
        icon: "clock",
      };
    case "best_performer":
      return {
        tileClass:
          "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300",
        badgeClass:
          "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200",
        iconClass: "text-sky-600 dark:text-sky-400",
        surfaceClass:
          "border-sky-500/25 bg-sky-50/60 dark:border-sky-400/20 dark:bg-sky-950/20",
        icon: "star",
      };
    default:
      return {
        tileClass:
          "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300",
        badgeClass:
          "border-violet-500/30 bg-violet-500/10 text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-200",
        iconClass: "text-violet-600 dark:text-violet-400",
        surfaceClass:
          "border-violet-500/25 bg-violet-50/60 dark:border-violet-400/20 dark:bg-violet-950/20",
        icon: "award",
      };
  }
}

export interface AwardTypeSummary {
  type: string;
  label: string;
  count: number;
}

/**
 * Aggregates awards by display name/type, sorted by count descending.
 */
export function summarizeAwardsByType(awards: Award[]): AwardTypeSummary[] {
  const counts = new Map<string, AwardTypeSummary>();

  for (const award of awards) {
    const key = award.award_type === "custom" ? `custom:${award.award_name}` : award.award_type;
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, {
        type: award.award_type,
        label: award.award_name,
        count: 1,
      });
    }
  }

  return Array.from(counts.values()).sort((a, b) => b.count - a.count);
}
