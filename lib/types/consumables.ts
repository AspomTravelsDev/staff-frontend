export type ConsumableMovementType = "restock" | "issue" | "adjustment" | "write_off";

export interface ConsumableItem {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  location: string | null;
  current_stock: number;
  reorder_level: number;
  reorder_quantity: number;
  last_unit_cost: number | null;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ConsumableStockMovement {
  id: number;
  consumable_item_id: number;
  type: ConsumableMovementType;
  quantity_delta: number;
  balance_after: number;
  unit_cost: number | null;
  supplier: string | null;
  reference_no: string | null;
  recipient_user_id: string | null;
  department: string | null;
  performed_by: string | null;
  notes: string | null;
  created_at: string;
  item?: {
    id: number;
    sku: string;
    name: string;
    unit: string;
    category: string;
  };
  recipient?: {
    id: string;
    name: string;
    department?: string | null;
  } | null;
  performer?: {
    id: string;
    name: string;
  } | null;
}

export interface ConsumablesResult {
  items: ConsumableItem[];
  counts: {
    total: number;
    in_stock: number;
    low_stock: number;
    out_of_stock: number;
    needs_restock: number;
  };
  low_stock_items: Pick<
    ConsumableItem,
    "id" | "sku" | "name" | "unit" | "current_stock" | "reorder_level" | "reorder_quantity" | "last_unit_cost" | "location"
  >[];
  monthly_restock_spend: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface ConsumableMovementsResult {
  items: ConsumableStockMovement[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export const consumableCategories = [
  "Stationery",
  "Printing",
  "Pantry",
  "Cleaning",
  "IT Supplies",
  "Maintenance",
  "Other",
] as const;

export const consumableUnits = [
  "pcs",
  "pack",
  "ream",
  "box",
  "cartridge",
  "bottle",
  "roll",
  "set",
] as const;
