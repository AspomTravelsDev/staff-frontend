import { renderDataPage } from "@/lib/api/render-data-page";
import { getCurrentUser } from "@/lib/auth/session";
import { getEmployees } from "@/lib/api/employees";
import { getProbationDashboard } from "@/lib/api/probation";
import { userHasAnyRole } from "@/types/user-types";
import { redirect } from "next/navigation";
import { ProbationClient } from "./components/probation-client";

export const metadata = {
  title: "Probation Tracker | HR",
  description: "Track standard probation milestones, custom probation periods, and confirmation history.",
};

export default async function HrProbationPage() {
  return renderDataPage(async () => {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }

    if (!userHasAnyRole(user, ["hr", "super"])) {
      redirect("/dashboard");
    }

    const [initialData, employeesPage] = await Promise.all([
      getProbationDashboard({ tab: "active" }),
      getEmployees({ status: "Active", limit: 1000 }),
    ]);

    return (
      <ProbationClient
        initialData={initialData}
        activeEmployees={employeesPage.items}
      />
    );
  }, "Probation Tracker");
}
