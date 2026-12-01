"use server";

import { revalidatePath } from "next/cache";
import { api } from "./client";
import { runAction } from "./run-action";
import { ExpectedActionError } from "./action-result";
import type {
  ConsumableItem,
  ConsumableMovementsResult,
  ConsumableStockMovement,
  ConsumablesResult,
} from "@/lib/types/consumables";

export async function loadConsumables(filters: Record<string, string> = {}) {
  return runAction(async () => {
    const response = await api.get<ConsumablesResult>(
      `/api/admin/consumables?${new URLSearchParams(filters)}`
    );
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    return response.data;
  }, "loadConsumables");
}

export async function loadConsumableMovements(filters: Record<string, string> = {}) {
  return runAction(async () => {
    const response = await api.get<ConsumableMovementsResult>(
      `/api/admin/consumables/movements?${new URLSearchParams(filters)}`
    );
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    return response.data;
  }, "loadConsumableMovements");
}

export async function createConsumable(payload: {
  name: string;
  sku?: string;
  category: string;
  unit: string;
  location?: string | null;
  current_stock?: number;
  reorder_level: number;
  reorder_quantity: number;
  last_unit_cost?: number | null;
  supplier?: string | null;
  reference_no?: string | null;
  notes?: string | null;
}) {
  return runAction(async () => {
    const response = await api.post<{ data: ConsumableItem }>("/api/admin/consumables", payload);
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    revalidatePath("/admin/consumables");
    return response.data.data;
  }, "createConsumable");
}

export async function updateConsumable(
  id: number,
  payload: {
    name?: string;
    sku?: string;
    category?: string;
    unit?: string;
    location?: string | null;
    reorder_level?: number;
    reorder_quantity?: number;
    last_unit_cost?: number | null;
    notes?: string | null;
    is_active?: boolean;
  }
) {
  return runAction(async () => {
    const response = await api.patch<{ data: ConsumableItem }>(`/api/admin/consumables/${id}`, payload);
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    revalidatePath("/admin/consumables");
    return response.data.data;
  }, "updateConsumable");
}

export async function restockConsumable(
  id: number,
  payload: {
    quantity: number;
    unit_cost?: number | null;
    supplier?: string | null;
    reference_no?: string | null;
    notes?: string | null;
  }
) {
  return runAction(async () => {
    const response = await api.post<{ data: ConsumableItem; movement: ConsumableStockMovement }>(
      `/api/admin/consumables/${id}/restock`,
      payload
    );
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    revalidatePath("/admin/consumables");
    return response.data;
  }, "restockConsumable");
}

export async function issueConsumable(
  id: number,
  payload: {
    quantity: number;
    recipient_user_id?: string | null;
    department?: string | null;
    notes?: string | null;
  }
) {
  return runAction(async () => {
    const response = await api.post<{ data: ConsumableItem; movement: ConsumableStockMovement }>(
      `/api/admin/consumables/${id}/issue`,
      payload
    );
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    revalidatePath("/admin/consumables");
    return response.data;
  }, "issueConsumable");
}

export async function adjustConsumable(
  id: number,
  payload:
    | { type: "adjustment"; new_stock: number; notes: string }
    | { type: "write_off"; quantity: number; notes: string }
) {
  return runAction(async () => {
    const response = await api.post<{ data: ConsumableItem; movement: ConsumableStockMovement }>(
      `/api/admin/consumables/${id}/adjust`,
      payload
    );
    if (!response.success) {
      throw new ExpectedActionError(response.error.error, response.error.code);
    }
    revalidatePath("/admin/consumables");
    return response.data;
  }, "adjustConsumable");
}
