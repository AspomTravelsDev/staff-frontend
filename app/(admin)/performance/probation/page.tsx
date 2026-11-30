import { renderDataPage } from "@/lib/api/render-data-page";
import { getSupervisorProbationEvaluations } from "@/lib/api/probation";
import { getCurrentUser } from "@/lib/auth/session";
import { userHasAnyRole } from "@/types/user-types";
import { redirect } from "next/navigation";
import { SupervisorProbationClient } from "./components/supervisor-probation-client";

export const metadata = {
  title: "Probation Evaluations | Supervisor",
  description: "Complete probationary performance evaluations assigned to you.",
};

export default async function SupervisorProbationPage() {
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

    const evaluations = await getSupervisorProbationEvaluations();

    return <SupervisorProbationClient initialEvaluations={evaluations} />;
  }, "Probation Evaluations");
}
