import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getRolesMetadataContract } from "@/lib/auth/roles-metadata";
import {
  getInterviewTestSessions,
  getInterviewTestTemplates,
} from "@/lib/api/interview-test";
import { getRecruitmentRoles } from "@/lib/api/recruitment";
import { userHasAnyRole } from "@/types/user-types";
import { InterviewTestsHub } from "./components/interview-tests-hub";

export const dynamic = "force-dynamic";

export default async function InterviewTestsPage() {
  const user = await getCurrentUser();
  if (!userHasAnyRole(user, ["hr", "super", "mp", "md"])) {
    redirect("/dashboard");
  }

  const [templates, sessions, metadata, roles] = await Promise.all([
    getInterviewTestTemplates().catch(() => []),
    getInterviewTestSessions().catch(() => []),
    getRolesMetadataContract(),
    getRecruitmentRoles().catch(() => []),
  ]);

  return (
    <InterviewTestsHub
      initialTemplates={templates}
      initialSessions={sessions}
      departments={metadata.departments}
      roles={roles}
    />
  );
}
