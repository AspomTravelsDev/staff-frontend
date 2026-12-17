import { redirect } from "next/navigation";
import { getExitCases } from "@/lib/api/exit-cases";
import { getSupervisorProbationEvaluations } from "@/lib/api/probation";
import { renderDataPage } from "@/lib/api/render-data-page";
import { getCurrentUser } from "@/lib/auth/session";
import { userHasAnyRole } from "@/types/user-types";
import { SupervisorProbationClient } from "./components/supervisor-probation-client";

export const metadata = {
  title: "Staff Reviews | Supervisor",
  description:
    "Complete probationary performance evaluations and department exit clearances for your team.",
};

export default async function SupervisorProbationPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const initialSection = resolvedParams?.tab === "exit" ? "exit" : "probation";

  return renderDataPage(async () => {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }

    const canAccess =
      !user.is_department_account &&
      (user.is_supervisor || userHasAnyRole(user, ["hr", "super"]));

    if (!canAccess) {
      redirect("/dashboard");
    }

    const [evaluations, exitCases] = await Promise.all([
      getSupervisorProbationEvaluations(),
      getExitCases().catch(() => []),
    ]);

    return (
      <SupervisorProbationClient
        initialEvaluations={evaluations}
        initialExitCases={exitCases}
        initialSection={initialSection}
      />
    );
  }, "Staff Reviews");
}
