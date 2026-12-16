export type ProfileCheckKey =
  | "image_url"
  | "staff_id"
  | "phone"
  | "mobile_phone"
  | "tax_id"
  | "mentor";

export type ProfileIssueReason = "missing" | "invalid_format";

export interface ProfileIssue {
  key: ProfileCheckKey;
  label: string;
  shortLabel: string;
  reason: ProfileIssueReason;
  detail: string;
}

export interface ProfileCompletable {
  staff_id?: string | null;
  phone?: string | null;
  mobile_phone?: string | null;
  image_url?: string | null;
  tax_id?: string | null;
  contract_type?: string | null;
  mentor_id?: string | null;
  mentor_not_applicable?: boolean | null;
  is_department_account?: boolean | null;
  role?: string | null;
  secondary_roles?: string[] | null;
  roles?: string[] | null;
  department?: string | null;
}

const EXEMPT_ROLES = new Set(["super", "mp", "md"]);

export function isProfileCompletenessExempt(
  record: ProfileCompletable | null | undefined,
): boolean {
  if (!record) return true;
  if (record.is_department_account) return true;

  if (record.department?.trim().toLowerCase() === "management") {
    return true;
  }

  const allRoles = [
    record.role,
    ...(record.roles ?? []),
    ...(record.secondary_roles ?? []),
  ];

  return allRoles.some(
    (role) => typeof role === "string" && EXEMPT_ROLES.has(role.toLowerCase()),
  );
}

export interface ProfileCheckResult {
  ok: boolean;
  issue: ProfileIssue | null;
}

export interface StaffProfileCompleteness {
  issues: ProfileIssue[];
  issueCount: number;
  completedCount: number;
  totalChecks: number;
  completionPercent: number;
  isComplete: boolean;
  checksByKey: Record<ProfileCheckKey, ProfileCheckResult>;
}

export const STAFF_ID_FORMAT_REGEX = /^ASP\d{4}$/;

export const SELF_PROFILE_CHECK_DEFINITIONS: {
  key: Exclude<ProfileCheckKey, "mentor">;
  label: string;
  shortLabel: string;
}[] = [
  { key: "image_url", label: "Profile Photo", shortLabel: "Photo" },
  { key: "staff_id", label: "Staff ID", shortLabel: "Staff ID" },
  { key: "phone", label: "Work Phone", shortLabel: "Work Phone" },
  { key: "mobile_phone", label: "Personal Phone", shortLabel: "Personal Phone" },
  { key: "tax_id", label: "Tax ID (TIN)", shortLabel: "Tax ID" },
];

export const HR_PROFILE_CHECK_DEFINITIONS: {
  key: ProfileCheckKey;
  label: string;
  shortLabel: string;
}[] = [
  ...SELF_PROFILE_CHECK_DEFINITIONS,
  { key: "mentor", label: "Mentor", shortLabel: "Mentor" },
];

export const PROFILE_CHECK_DEFINITIONS = SELF_PROFILE_CHECK_DEFINITIONS;

function evaluateField(
  record: ProfileCompletable,
  key: ProfileCheckKey,
): ProfileIssue | null {
  switch (key) {
    case "image_url": {
      if (!record.image_url?.trim()) {
        return {
          key,
          label: "Profile Photo",
          shortLabel: "Photo",
          reason: "missing",
          detail: "No profile photo uploaded",
        };
      }
      return null;
    }
    case "staff_id": {
      const raw = record.staff_id?.trim() ?? "";
      if (!raw) {
        return {
          key,
          label: "Staff ID",
          shortLabel: "Staff ID",
          reason: "missing",
          detail: "Missing Staff ID (expected ASP0123 format)",
        };
      }
      if (!STAFF_ID_FORMAT_REGEX.test(raw)) {
        return {
          key,
          label: "Staff ID",
          shortLabel: "Staff ID",
          reason: "invalid_format",
          detail: `Invalid format "${raw}" — expected ASP0123`,
        };
      }
      return null;
    }
    case "phone": {
      if (!record.phone?.trim()) {
        return {
          key,
          label: "Work Phone",
          shortLabel: "Work Phone",
          reason: "missing",
          detail: "Missing work phone number",
        };
      }
      return null;
    }
    case "mobile_phone": {
      if (!record.mobile_phone?.trim()) {
        return {
          key,
          label: "Personal Phone",
          shortLabel: "Personal Phone",
          reason: "missing",
          detail: "Missing personal phone number",
        };
      }
      return null;
    }
    case "tax_id": {
      if (record.contract_type?.trim().toLowerCase() !== "full_time") {
        return null;
      }
      if (!record.tax_id?.trim()) {
        return {
          key,
          label: "Tax ID (TIN)",
          shortLabel: "Tax ID",
          reason: "missing",
          detail: "Missing Tax ID / TIN",
        };
      }
      return null;
    }
    case "mentor": {
      if (record.mentor_not_applicable) {
        return null;
      }
      if (!record.mentor_id?.trim()) {
        return {
          key,
          label: "Mentor",
          shortLabel: "Mentor",
          reason: "missing",
          detail: "No mentor assigned",
        };
      }
      return null;
    }
  }
}

export function getStaffProfileCompleteness(
  record: ProfileCompletable | null | undefined,
  options?: { includeMentor?: boolean },
): StaffProfileCompleteness {
  const definitions = options?.includeMentor
    ? HR_PROFILE_CHECK_DEFINITIONS
    : SELF_PROFILE_CHECK_DEFINITIONS;
  const totalChecks = definitions.length;

  if (!record || isProfileCompletenessExempt(record)) {
    return {
      issues: [],
      issueCount: 0,
      completedCount: totalChecks,
      totalChecks,
      completionPercent: 100,
      isComplete: true,
      checksByKey: {
        image_url: { ok: true, issue: null },
        staff_id: { ok: true, issue: null },
        phone: { ok: true, issue: null },
        mobile_phone: { ok: true, issue: null },
        tax_id: { ok: true, issue: null },
        mentor: { ok: true, issue: null },
      },
    };
  }

  const issues: ProfileIssue[] = [];
  const checksByKey: Record<ProfileCheckKey, ProfileCheckResult> = {
    image_url: { ok: true, issue: null },
    staff_id: { ok: true, issue: null },
    phone: { ok: true, issue: null },
    mobile_phone: { ok: true, issue: null },
    tax_id: { ok: true, issue: null },
    mentor: { ok: true, issue: null },
  };

  for (const def of definitions) {
    const issue = evaluateField(record, def.key);
    checksByKey[def.key] = { ok: issue === null, issue };
    if (issue) {
      issues.push(issue);
    }
  }

  const issueCount = issues.length;
  const completedCount = totalChecks - issueCount;
  const completionPercent = Math.round((completedCount / totalChecks) * 100);

  return {
    issues,
    issueCount,
    completedCount,
    totalChecks,
    completionPercent,
    isComplete: issueCount === 0,
    checksByKey,
  };
}
