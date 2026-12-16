export type ApplicationSort =
  | "newest"
  | "oldest"
  | "contract_desc"
  | "contract_asc"
  | "name_asc"
  | "name_desc"
  | "position";

export interface ApplicationListFilters {
  search: string;
  status: string;
  position: string;
  outcome?: string;
  portalStatus?: string;
  sort: ApplicationSort;
}

type ApplicationRow = {
  id: string;
  application_id: string;
  applicant_name: string | null;
  applicant_email: string;
  corporate_email?: string | null;
  position_title: string;
  status: string;
  employment_status?: string | null;
  invited_at: string;
  portal_status?: { status?: string } | null;
  form_data?: {
    personalInfo?: { phoneNumber?: string | null };
    employment_terms?: { effective_date?: string | null };
  };
};

export function filterApplications<T extends ApplicationRow>(
  applications: T[],
  filters: ApplicationListFilters,
): T[] {
  const search = filters.search.trim().toLocaleLowerCase();
  const name = (row: T) =>
    row.applicant_name || row.applicant_email.split("@")[0];
  const date = (row: T) => Date.parse(row.invited_at) || 0;
  const contractDate = (row: T) => {
    const raw = row.form_data?.employment_terms?.effective_date;
    return raw ? Date.parse(raw) || 0 : 0;
  };
  const outcomeFilter = filters.outcome || "all";
  const portalFilter = filters.portalStatus || "all";

  return applications
    .filter((row) => {
      if (filters.status !== "all" && row.status !== filters.status) {
        return false;
      }
      if (filters.position !== "all" && row.position_title !== filters.position) {
        return false;
      }
      if (outcomeFilter === "unset" && row.employment_status) {
        return false;
      }
      if (
        outcomeFilter !== "all" &&
        outcomeFilter !== "unset" &&
        row.employment_status !== outcomeFilter
      ) {
        return false;
      }
      if (portalFilter !== "all") {
        const effectivePortal =
          row.portal_status?.status ||
          (row.corporate_email ? "not_invited" : "not_provisioned");
        if (portalFilter === "awaiting") {
          if (effectivePortal !== "pending" && effectivePortal !== "expired") {
            return false;
          }
        } else if (effectivePortal !== portalFilter) {
          return false;
        }
      }
      if (search) {
        const matches = [
          row.applicant_name,
          row.applicant_email,
          row.corporate_email,
          row.application_id,
          row.position_title,
          row.form_data?.personalInfo?.phoneNumber,
        ].some((value) => value?.toLocaleLowerCase().includes(search));
        if (!matches) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let order = 0;
      switch (filters.sort) {
        case "newest":
          order = date(b) - date(a);
          break;
        case "oldest":
          order = date(a) - date(b);
          break;
        case "contract_desc":
          order = contractDate(b) - contractDate(a);
          break;
        case "contract_asc": {
          const ca = contractDate(a);
          const cb = contractDate(b);
          if (ca === 0 && cb === 0) order = 0;
          else if (ca === 0) order = 1;
          else if (cb === 0) order = -1;
          else order = ca - cb;
          break;
        }
        case "name_asc":
          order = name(a).localeCompare(name(b));
          break;
        case "name_desc":
          order = name(b).localeCompare(name(a));
          break;
        case "position":
          order =
            a.position_title.localeCompare(b.position_title) ||
            name(a).localeCompare(name(b));
          break;
      }
      return order || a.id.localeCompare(b.id);
    });
}

export function paginateApplications<T>(
  rows: T[],
  requestedPage: number,
  pageSize: number,
) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.max(1, Math.min(requestedPage, totalPages));
  const start = (page - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize),
    page,
    totalPages,
    from: rows.length ? start + 1 : 0,
    to: Math.min(start + pageSize, rows.length),
  };
}
