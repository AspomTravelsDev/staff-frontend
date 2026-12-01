import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { userHasAnyRole } from "@/types/user-types";
import { renderDataPage } from "@/lib/api/render-data-page";
import { callAction } from "@/lib/api/action-result";
import { loadConsumableMovements, loadConsumables } from "@/lib/api/consumables.actions";
import { getAllEmployees } from "@/app/(admin)/hr/employees/queries";
import { ConsumablesWorkspace } from "./consumables-workspace";

export default async function ConsumablesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (
    !userHasAnyRole(user, [
      "admin",
      "it",
      "super",
      "compliance",
      "office-operations",
      "mp",
      "md",
    ])
  ) {
    redirect("/dashboard");
  }

  const canManage = userHasAnyRole(user, [
    "admin",
    "it",
    "super",
    "office-operations",
    "mp",
    "md",
  ]);

  return renderDataPage(async () => {
    const params = await searchParams;
    const filters: Record<string, string> = {};
    for (const key of ["search", "category", "stock_status", "location", "include_inactive", "page"]) {
      if (typeof params[key] === "string" && params[key]) {
        filters[key] = params[key];
      }
    }

    const movementFilters: Record<string, string> = {};
    for (const key of ["movement_type", "movement_search", "movement_item_id", "movement_page"]) {
      const value = params[key];
      if (typeof value === "string" && value) {
        if (key === "movement_type") movementFilters.type = value;
        else if (key === "movement_search") movementFilters.search = value;
        else if (key === "movement_item_id") movementFilters.consumable_item_id = value;
        else if (key === "movement_page") movementFilters.page = value;
      }
    }

    const initialTab =
      typeof params.tab === "string" && params.tab === "ledger" ? "ledger" : "catalog";

    const [catalog, movements, employees] = await Promise.all([
      callAction(() => loadConsumables(filters)),
      callAction(() => loadConsumableMovements(movementFilters)),
      getAllEmployees(),
    ]);

    return (
      <ConsumablesWorkspace
        catalog={catalog}
        movements={movements}
        filters={filters}
        movementFilters={movementFilters}
        initialTab={initialTab}
        employees={employees}
        canManage={canManage}
      />
    );
  }, "Unable to load consumables and stock");
}
