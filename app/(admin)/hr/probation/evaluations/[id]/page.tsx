import { renderDataPage } from "@/lib/api/render-data-page";
import { getProbationEvaluation } from "@/lib/api/probation";
import { getCurrentUser } from "@/lib/auth/session";
import { userHasAnyRole } from "@/types/user-types";
import { redirect } from "next/navigation";
import { EvaluationFormClient } from "./components/evaluation-form-client";

export const metadata = {
  title: "Probationary Performance Evaluation",
  description: "Supervisor and HR probationary performance evaluation form.",
};

export default async function ProbationEvaluationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return renderDataPage(async () => {
    const user = await getCurrentUser();
    if (!user) {
      redirect("/login");
    }

    const evaluation = await getProbationEvaluation(id);
    const isHrOrSuper = userHasAnyRole(user, ["hr", "super"]);
    const isAssignedSupervisor = evaluation.supervisor_id === user.id;

    if (!isHrOrSuper && !isAssignedSupervisor) {
      redirect("/dashboard");
    }

    return (
      <EvaluationFormClient
        initialEvaluation={evaluation}
        currentUserId={user.id}
        isHrOrSuper={isHrOrSuper}
      />
    );
  }, "Probationary Performance Evaluation");
}
