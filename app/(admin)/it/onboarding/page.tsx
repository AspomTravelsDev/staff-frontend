import { getApplications } from "@/lib/api/hr";
import { getEmployees, type Employee } from "@/lib/api/employees";
import type { OnboardingApplication } from "@/lib/types/hr";
import { ItOnboardingClient } from "./components/it-onboarding-client";
import { DataLoadError } from "@/components/data-load-error";
import { unstable_rethrow } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ItOnboardingPage() {
  let applications: OnboardingApplication[] = [];
  let employees: Employee[] = [];
  try {
    const [appsResult, employeesResult] = await Promise.all([
      getApplications(),
      getEmployees({ limit: 1000 }).catch(() => ({ items: [] as Employee[] })),
    ]);
    applications = appsResult;
    employees = employeesResult.items;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Failed to fetch applications for IT provisioning:", error);
    return <DataLoadError title="Unable to load onboarding applications" />;
  }

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <ItOnboardingClient applications={applications} employees={employees} />
    </div>
  );
}
