import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getExitCases } from "@/lib/api/exit-cases";
import { getEmployees } from "@/lib/api/employees";
import { userHasAnyRole } from "@/types/user-types";
import { OffboardingListClient } from "./components/offboarding-list-client";

export const metadata = {
  title: "Exit & Offboarding | HR",
  description: "Manage resignations, departmental clearance, early gadget returns, finance obligations, and exit interviews.",
};

export default async function HrOffboardingPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  const canInitiate = userHasAnyRole(user, ["hr", "super"]);
  const [cases, employeesRes] = await Promise.all([
    getExitCases(),
    canInitiate ? getEmployees({ status: "Active" }).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <OffboardingListClient
        cases={cases}
        employees={employeesRes.items || []}
        canInitiate={canInitiate}
        currentUser={user}
      />
    </div>
  );
}
