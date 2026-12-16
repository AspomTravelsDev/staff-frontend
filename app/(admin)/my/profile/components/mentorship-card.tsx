import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { getInitials } from "@/lib/utils";
import { toProxiedImageUrl } from "@/lib/utils/image-url";
import { getRoleLabel, type StaffSummary } from "@/types/user-types";
import { Mail, Phone, Smartphone, Users } from "lucide-react";

interface MentorshipCardProps {
  mentor?: StaffSummary | null;
  mentees?: StaffSummary[];
  isExempt?: boolean;
  mentorNotApplicable?: boolean;
}

function PersonContactRows({ person }: { person: StaffSummary }) {
  const hasAnyContact =
    Boolean(person.email) ||
    Boolean(person.phone) ||
    Boolean(person.mobile_phone);

  if (!hasAnyContact) {
    return (
      <p className="text-xs text-muted-foreground">
        No contact details on file.
      </p>
    );
  }

  return (
    <div className="space-y-1.5 pt-1 text-xs">
      {person.email && (
        <a
          href={`mailto:${person.email}`}
          className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{person.email}</span>
        </a>
      )}
      {person.phone && (
        <a
          href={`tel:${person.phone}`}
          className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Phone className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">{person.phone} (Work)</span>
        </a>
      )}
      {person.mobile_phone && (
        <a
          href={`tel:${person.mobile_phone}`}
          className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">{person.mobile_phone} (Personal)</span>
        </a>
      )}
    </div>
  );
}

export function MentorshipCard({
  mentor,
  mentees = [],
  isExempt = false,
  mentorNotApplicable = false,
}: MentorshipCardProps) {
  if (!mentor && mentees.length === 0 && (isExempt || mentorNotApplicable)) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base">Mentorship</CardTitle>
          <CardDescription>
            {mentor
              ? "Your assigned mentor and mentorship connections"
              : mentees.length > 0
                ? "Staff members you are mentoring"
                : "Mentor assignment"}
          </CardDescription>
        </div>
        <Users className="h-5 w-5 text-muted-foreground" />
      </CardHeader>

      <CardContent className="space-y-4">
        {mentor ? (
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              My Mentor
            </p>
            <div className="space-y-2.5 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10 rounded-lg">
                  <AvatarImage
                    src={toProxiedImageUrl(mentor.image_url)}
                    alt={mentor.name}
                    className="object-cover object-top"
                  />
                  <AvatarFallback className="rounded-lg text-xs">
                    {getInitials(mentor.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{mentor.name}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {mentor.role && (
                      <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                        {getRoleLabel(mentor.role)}
                      </Badge>
                    )}
                    {mentor.department && (
                      <span className="truncate">{mentor.department}</span>
                    )}
                    {mentor.staff_id && (
                      <>
                        <span>•</span>
                        <span className="font-mono text-[11px]">
                          {mentor.staff_id}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <Separator />

              <PersonContactRows person={mentor} />
            </div>
          </div>
        ) : (
          !isExempt && !mentorNotApplicable && (
            <div className="rounded-lg border border-dashed bg-muted/20 px-3 py-4 text-center">
              <p className="text-sm font-medium">No mentor assigned yet</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                HR can assign a mentor to your profile.
              </p>
            </div>
          )
        )}

        {mentees.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                My Mentees
              </p>
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px] tabular-nums">
                {mentees.length}
              </Badge>
            </div>

            <div className="space-y-2.5">
              {mentees.map((mentee) => (
                <div
                  key={mentee.id}
                  className="space-y-2 rounded-lg border p-3 transition-colors hover:bg-muted/20"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarImage
                        src={toProxiedImageUrl(mentee.image_url)}
                        alt={mentee.name}
                        className="object-cover object-top"
                      />
                      <AvatarFallback className="rounded-lg text-[10px]">
                        {getInitials(mentee.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {mentee.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[
                          mentee.role ? getRoleLabel(mentee.role) : null,
                          mentee.department,
                          mentee.staff_id,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "Staff Mentee"}
                      </p>
                    </div>
                  </div>
                  <PersonContactRows person={mentee} />
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
