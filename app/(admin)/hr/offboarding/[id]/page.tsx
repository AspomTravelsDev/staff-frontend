import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getExitCase } from "@/lib/api/exit-cases";
import { Button } from "@/components/ui/button";
import { ExitCaseDetailClient } from "./components/exit-case-detail-client";

export default async function ExitCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  const { id } = await params;
  const exitCase = await getExitCase(id);
  if (!exitCase) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/hr/offboarding">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Offboarding
          </Link>
        </Button>
      </div>

      <ExitCaseDetailClient exitCase={exitCase} currentUser={user} />
    </div>
  );
}
