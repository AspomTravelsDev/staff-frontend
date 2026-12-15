import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getRoleLabel } from "@/types/user-types";
import { AvatarUpload } from "@/components/avatar-upload";
import { ProfileForm } from "@/components/profile-form";
import { getMyAwards } from "@/lib/api/awards";
import { getMyProbation } from "@/lib/api/probation";
import { AwardsCard } from "./components/awards-card";
import { ProbationCard } from "./components/probation-card";
import { getInitials } from "@/lib/utils";
import {
  getStaffProfileCompleteness,
  isProfileCompletenessExempt,
} from "@/lib/utils/staff-profile-completeness";
import { AlertCircle, CheckCircle2 } from "lucide-react";

export default async function ProfilePage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth/login");
  }

  const [awards, probation] = await Promise.all([
    getMyAwards().catch(() => []),
    getMyProbation().catch(() => null),
  ]);

  const initials = getInitials(user.name);
  const isExempt = isProfileCompletenessExempt(user);
  const completeness = getStaffProfileCompleteness(user);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Profile</h1>
          <p className="text-muted-foreground">
            View your personal information and employment details.
          </p>
        </div>
        {!isExempt &&
          (completeness.isComplete ? (
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Profile complete
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {completeness.issueCount}{" "}
              {completeness.issueCount === 1 ? "item" : "items"} needed
            </Badge>
          ))}
      </div>

      {!completeness.isComplete && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-amber-500/8 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <AlertCircle className="h-4 w-4" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Complete your staff profile ({completeness.completedCount}/{completeness.totalChecks})
                </p>
                <span className="text-xs text-muted-foreground">
                  {completeness.completionPercent}% complete
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Please add or update the highlighted details below so HR records stay accurate:
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {completeness.issues.map((issue) => (
                  <Badge
                    key={issue.key}
                    variant="outline"
                    className="border-amber-500/40 bg-background/80 text-xs font-medium text-amber-800 dark:text-amber-200"
                  >
                    {issue.key === "image_url"
                      ? "Upload profile photo (click avatar)"
                      : issue.reason === "invalid_format"
                        ? "Staff ID (must match ASP0123)"
                        : issue.label}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {/* Left Column: Probation & Awards */}
        <div className="space-y-6 md:col-span-1 order-2 md:order-1">
          <ProbationCard probation={probation} />
          <AwardsCard awards={awards} />
        </div>

        {/* Right Column: Profile Form (Main Content) */}
        <Card className="md:col-span-2 order-1 md:order-2">
          <CardHeader className="flex flex-row items-center gap-4 space-y-0">
            <AvatarUpload user={user} initials={initials} />

            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-2xl">{user.name}</CardTitle>
                {!completeness.checksByKey.image_url.ok && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300"
                  >
                    Photo missing — click avatar to upload
                  </Badge>
                )}
              </div>
              <CardDescription className="flex items-center gap-2">
                <Badge variant="secondary">
                  {getRoleLabel(user.role, {
                    isSupervisor: user.is_supervisor,
                  })}
                </Badge>
                <span className="text-muted-foreground">•</span>
                <span>{user.staff_id}</span>
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ProfileForm user={user} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
