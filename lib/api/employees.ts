"use server";

import { api } from "./client";
import { getCurrentUser as getSessionUser } from "@/lib/auth/session";
import { PaginatedResponse } from "./types";
import type { User, UserExitType, EmailRestriction, StaffSummary } from "@/types/user-types";

// ============================================================================
// Types
// ============================================================================

export interface Employee {
    is_blacklisted?: boolean;
    blacklist_reason?: string | null;
    blacklisted_at?: string | null;
    email_restriction?: EmailRestriction | null;
    id: string;
    staff_id: string;
    tax_id: string | null;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    mobile_phone: string;
    department: string;
    role: string;
    secondary_roles?: string[] | null;
    roles?: string[];
    status: "Active" | "Inactive";
    is_supervisor: boolean;
    joinDate: string | null;
    confirmation_status?: "on_probation" | "confirmed" | "extended" | null;
    confirmed_at?: string | null;
    exitDate?: string | null;
    exit_type?: UserExitType | string | null;
    exit_date?: string | null;
    exit_reason?: string | null;
    dob: string | null;
    contract_type: string | null;
    cds_day?: "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | null;
    contract_start_date?: string | null;
    contract_end_date?: string | null;
    contract_history?: { id: string; contract_type: string; start_date: string; end_date: string | null; change_reason?: string | null; changed_by?: string | null }[];
    gross_pay: string;
    image_url: string | null;
    mentor_id?: string | null;
    mentor_not_applicable?: boolean;
    mentor?: StaffSummary | null;
    mentees?: StaffSummary[];
}

export interface EmployeeStats {
    totalActive: number;
    totalInactive: number;
    turnoverRate: string; // Percentage e.g. "5.2%"
    newJoiners: number; // This month
}

export interface EmployeeFilters {
    is_blacklisted?: boolean;
    page?: number;
    limit?: number;
    search?: string;
    department?: string;
    status?: "Active" | "Inactive";
    exit_type?: string;
    sortBy?: "staff_id" | "date_joined" | "name";
    sortOrder?: "asc" | "desc";
}

interface UsersApiResponse {
    message: string;
    code: string;
    data: User[];
}



// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Map backend User to frontend Employee
 */
function mapUserToEmployee(user: User): Employee {
    // Split name into first and last name
    const nameParts = user.name.trim().split(/\s+/);
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || "";

    return {
        is_blacklisted: user.is_blacklisted ?? false,
        blacklist_reason: user.blacklist_reason,
        blacklisted_at: user.blacklisted_at,
        email_restriction: user.email_restriction,
        id: user.id,
        staff_id: user.staff_id,
        tax_id: user.tax_id,
        firstName,
        lastName,
        email: user.email,
        phone: user.phone || "",
        mobile_phone: user.mobile_phone || "",
        department: user.department || "",
        role: user.role,
        secondary_roles: user.secondary_roles,
        roles: user.roles,
        status: user.is_active ? "Active" : "Inactive",
        is_supervisor: user.is_supervisor,
        joinDate: user.date_joined || "",
        confirmation_status: user.confirmation_status ?? null,
        confirmed_at: user.confirmed_at ?? null,
        exitDate: user.exit_date || null,
        exit_type: user.exit_type || null,
        exit_date: user.exit_date || null,
        exit_reason: user.exit_reason || null,
        dob: user.dob,
        contract_type: user.contract_type,
        cds_day: user.cds_day ?? null,
        contract_start_date: user.contract_start_date || null,
        contract_end_date: user.contract_end_date || null,
        contract_history: user.contract_history || [],
        gross_pay: user.gross_pay,
        image_url: user.image_url,
        mentor_id: user.mentor_id ?? null,
        mentor_not_applicable: Boolean(user.mentor_not_applicable),
        mentor: user.mentor ?? null,
        mentees: user.mentees ?? [],
    };
}

// ============================================================================
// API Functions
// ============================================================================

export async function getEmployees(
    filters: EmployeeFilters = {}
): Promise<PaginatedResponse<Employee>> {
    const params = new URLSearchParams();
    if (filters.is_blacklisted !== undefined) params.set("is_blacklisted", String(filters.is_blacklisted));

    // Map frontend status filter to backend is_active
    if (filters.status === "Active") {
        params.append("is_active", "true");
    } else if (filters.status === "Inactive") {
        params.append("is_active", "false");
    }

    if (filters.exit_type) {
        params.append("exit_type", filters.exit_type);
    }

    // Backend doesn't support department or search filters
    // We'll fetch all users and filter client-side

    const result = await api.get<UsersApiResponse>(`/api/users?${params.toString()}`);
    if (!result.success) {
        throw new Error(result.error.error);
    }

    // Map User[] to Employee[]
    let employees = result.data.data.map(mapUserToEmployee);

    // Apply client-side filters for unsupported backend filters
    if (filters.search) {
        const search = filters.search.toLowerCase();
        employees = employees.filter(
            (e) =>
                e.firstName.toLowerCase().includes(search) ||
                e.lastName.toLowerCase().includes(search) ||
                e.email.toLowerCase().includes(search) ||
                e.id.toLowerCase().includes(search)
        );
    }

    if (filters.department) {
        employees = employees.filter(e => e.department === filters.department);
    }

    // Apply sorting
    const sortBy = filters.sortBy || "name";
    const sortOrder = filters.sortOrder || "asc";

    employees.sort((a, b) => {
        let comparison = 0;

        switch (sortBy) {
            case "staff_id":
                comparison = a.staff_id.localeCompare(b.staff_id);
                break;
            case "date_joined":
                const dateA = a.joinDate ? new Date(a.joinDate).getTime() : 0;
                const dateB = b.joinDate ? new Date(b.joinDate).getTime() : 0;
                comparison = dateA - dateB;
                break;
            case "name":
            default:
                comparison = a.firstName.localeCompare(b.firstName);
                break;
        }

        return sortOrder === "desc" ? -comparison : comparison;
    });

    // Implement client-side pagination
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const total = employees.length;

    return {
        items: employees.slice((page - 1) * limit, page * limit),
        pagination: {
            page,
            limit,
            total,
            total_pages: Math.ceil(total / limit),
        },
    };
}

export async function getEmployeeStats(): Promise<EmployeeStats> {
    const result = await api.get<UsersApiResponse>("/api/users");
    if (!result.success) {
        throw new Error(result.error.error);
    }

    const users = result.data.data;

    const totalActive = users.filter(u => u.is_active).length;
    const totalInactive = users.filter(u => !u.is_active).length;

    // Calculate turnover rate (Inactive / Total * 100)
    const total = totalActive + totalInactive;
    const turnoverRate = total > 0 ? ((totalInactive / total) * 100).toFixed(1) + "%" : "0%";

    // New joiners this month (users created in current month/year)
    const now = new Date();
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const newJoiners = users.filter(u => u.created_at.startsWith(currentYearMonth)).length;

    return {
        totalActive,
        totalInactive,
        turnoverRate,
        newJoiners
    };
}

/**
 * Update user active status
 */
export interface UpdateUserStatusData {
    is_blacklisted?: boolean;
    is_active: boolean;
    exit_type?: string | null;
    exit_date?: string | null;
    exit_reason?: string | null;
}

export async function updateUserStatus(
    userId: string,
    statusData: boolean | UpdateUserStatusData
): Promise<User> {
    const payload =
        typeof statusData === "boolean"
            ? { is_active: statusData }
            : statusData;

    const result = await api.patch<{ data: User }>(`/api/users/${userId}`, payload);

    if (!result.success) {
        throw new Error(result.error.error);
    }

    // Backend returns the updated user in the same response format
    return result.data.data;
}

export async function retryEmailRestriction(userId: string): Promise<EmailRestriction> {
    const result = await api.post<{ data: EmailRestriction }>(`/api/users/${userId}/restrict-email`);
    if (!result.success) throw new Error(result.error.error);
    return result.data.data;
}

export async function retryEmailRestoration(userId: string): Promise<EmailRestriction> {
    const result = await api.post<{ data: EmailRestriction }>(`/api/users/${userId}/restore-email`);
    if (!result.success) throw new Error(result.error.error);
    return result.data.data;
}

/**
 * Update user details
 */
export interface UpdateUserRequest {
    is_blacklisted?: boolean;
    blacklist_reason?: string | null;
    staff_id?: string | null;
    tax_id?: string | null;
    name?: string;
    email?: string;
    phone?: string | null;
    mobile_phone?: string | null;
    image_url?: string | null;
    role?: string;
    secondary_roles?: string[] | null;
    department?: string | null;
    is_supervisor?: boolean;
    gross_pay?: number | null;
    is_active?: boolean;
    exit_type?: string | null;
    exit_date?: string | null;
    exit_reason?: string | null;
    date_joined?: string | null; // ISO date string (YYYY-MM-DD)
    dob?: string | null;
    mentor_id?: string | null;
    mentor_not_applicable?: boolean;
}

export interface EmployeeContractPeriodInput {
    id?: string;
    contract_type: string;
    start_date: string;
    end_date: string | null;
    change_reason: string;
}

export async function updateEmployeeContractPeriods(
    userId: string,
    periods: EmployeeContractPeriodInput[],
): Promise<User> {
    const result = await api.patch<{ message: string; code: string; data: User }>(
        `/api/users/${userId}/contract-periods`,
        { periods },
    );
    if (!result.success) throw new Error(result.error.error || "Failed to update contract periods");
    return result.data.data;
}

export async function updateUser(
    userId: string,
    data: UpdateUserRequest
): Promise<User> {
    const result = await api.patch<{ message: string; code: string; data: User }>(`/api/users/${userId}`, data);

    if (!result.success) {
        throw new Error(result.error.error);
    }

    // Backend returns the updated user directly (not in an array)
    return result.data.data;
}

/**
 * Get current authenticated user
 */
export async function getCurrentUser(): Promise<User | null> {
    return getSessionUser();
}

/**
 * Delete a user permanently
 */
export async function deleteUser(userId: string): Promise<void> {
    const result = await api.delete<{ message: string; code: string }>(`/api/users/${userId}`);

    if (!result.success) {
        throw new Error(result.error.error || "Failed to delete user");
    }
}

/**
 * Get users with birthdays
 * @param month Optional month (1-12)
 */
export async function getUpcomingBirthdays(month?: number): Promise<Employee[]> {
    const params = new URLSearchParams();
    if (month) params.append("month", month.toString());

    const result = await api.get<UsersApiResponse>(`/api/birthdays/upcoming?${params.toString()}`);
    if (!result.success) {
        throw new Error(result.error.error);
    }
    return result.data.data.map(mapUserToEmployee);
}

/**
 * Get users with birthdays today
 */
export async function getTodayBirthdays(): Promise<Employee[]> {
    const result = await api.get<UsersApiResponse>("/api/birthdays/today", {
        cache: "force-cache",
        next: { revalidate: 3600 },
    });
    if (!result.success) {
        throw new Error(result.error.error);
    }
    return result.data.data.map(mapUserToEmployee);
}

/**
 * Get users with work anniversaries
 * @param month Optional month (1-12)
 */
export async function getUpcomingAnniversaries(month?: number): Promise<Employee[]> {
    const params = new URLSearchParams();
    if (month) params.append("month", month.toString());

    const result = await api.get<UsersApiResponse>(`/api/anniversaries/upcoming?${params.toString()}`);
    if (!result.success) {
        throw new Error(result.error.error);
    }
    return result.data.data.map(mapUserToEmployee);
}

/**
 * Get users with work anniversaries today
 */
export async function getTodayAnniversaries(): Promise<Employee[]> {
    const result = await api.get<UsersApiResponse>("/api/anniversaries/today", {
        cache: "force-cache",
        next: { revalidate: 3600 },
    });
    if (!result.success) {
        throw new Error(result.error.error);
    }
    return result.data.data.map(mapUserToEmployee);
}

export async function getTodayCelebrations(): Promise<{
    birthdays: Employee[];
    anniversaries: Employee[];
}> {
    const [birthdays, anniversaries] = await Promise.all([
        getTodayBirthdays().catch(() => []),
        getTodayAnniversaries().catch(() => []),
    ]);
    return { birthdays, anniversaries };
}
