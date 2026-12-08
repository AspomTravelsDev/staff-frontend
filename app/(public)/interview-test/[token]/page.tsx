import { notFound } from "next/navigation";
import { fetchPublicInterviewTest } from "@/lib/api/interview-test";
import { InterviewTestRunner } from "./interview-test-runner";

export const dynamic = "force-dynamic";

export default async function PublicInterviewTestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await fetchPublicInterviewTest(token);
  if (!result.success) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <InterviewTestRunner token={token} initialState={result.data} />
      </div>
    </main>
  );
}
