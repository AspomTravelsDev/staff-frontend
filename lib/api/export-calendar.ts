"use server";

import { revalidatePath } from "next/cache";
import { api } from "./client";
import { ExpectedActionError } from "./action-result";
import type { ExportPublicHoliday, ExportSuspension } from "../export-confirmation";

/** Reporting source: closed dated suspensions only, without private notes or evidence. */
export async function getSuspensionsForExport(
  from?: string,
  to?: string,
  userId?: string,
): Promise<ExportSuspension[]> {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (userId && userId !== "all") params.set("user_id", userId);
  const result = await api.get<{ data: ExportSuspension[] }>(
    `/api/admin/attendance/suspensions?${params.toString()}`,
  );
  if (!result.success) throw new ExpectedActionError(result.error.error, result.error.code);
  if (!Array.isArray(result.data.data)) throw new ExpectedActionError("Invalid suspension response.");
  return result.data.data;
}

export async function getPublicHolidaysForExport(
  from?: string,
  to?: string,
): Promise<ExportPublicHoliday[]> {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  const result = await api.get<{ data: ExportPublicHoliday[] }>(
    `/api/admin/attendance/public-holidays${query ? `?${query}` : ""}`,
  );
  if (!result.success) throw new ExpectedActionError(result.error.error, result.error.code);
  if (!Array.isArray(result.data.data)) throw new ExpectedActionError("Invalid public holidays response.");
  return result.data.data;
}

export async function createPublicHoliday(input: {
  date: string;
  name: string;
}): Promise<{ success: boolean; data?: ExportPublicHoliday; error?: string }> {
  const result = await api.post<{ data: ExportPublicHoliday }>(
    "/api/admin/attendance/public-holidays",
    input,
  );
  if (!result.success) {
    return { success: false, error: result.error?.error || "Failed to add public holiday" };
  }
  revalidatePath("/attendance");
  revalidatePath("/hr/tasks");
  return { success: true, data: result.data.data };
}

export async function deletePublicHoliday(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  const result = await api.delete(`/api/admin/attendance/public-holidays/${id}`);
  if (!result.success) {
    return { success: false, error: result.error?.error || "Failed to delete public holiday" };
  }
  revalidatePath("/attendance");
  revalidatePath("/hr/tasks");
  return { success: true };
}
