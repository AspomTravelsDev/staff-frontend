import Link from "next/link";
import {
  ArrowRight,
  Award as AwardIcon,
  ChevronRight,
  Clock,
  Star,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Award } from "@/lib/api/awards";
import {
  formatAwardMonth,
  getAwardVisualStyle,
  summarizeAwardsByType,
  type AwardVisualStyle,
} from "@/lib/utils/awards";
import { toProxiedImageUrl } from "@/lib/utils/image-url";

interface AwardsCardProps {
  awards: Award[];
}

function AwardTypeGlyph({
  icon,
  className,
}: {
  icon: AwardVisualStyle["icon"];
  className?: string;
}) {
  switch (icon) {
    case "trophy":
      return <Trophy className={className} />;
    case "clock":
      return <Clock className={className} />;
    case "star":
      return <Star className={className} />;
    default:
      return <AwardIcon className={className} />;
  }
}

export function AwardsCard({ awards }: AwardsCardProps) {
  const recentAwards = awards.slice(0, 3);
  const typeSummary = summarizeAwardsByType(awards);
  const visibleSummary = typeSummary.slice(0, 3);
  const remainingTypes = Math.max(0, typeSummary.length - visibleSummary.length);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base">Recent Awards</CardTitle>
          <CardDescription>
            {awards.length === 0
              ? "Your company recognitions appear here"
              : `Recognized ${awards.length} ${awards.length === 1 ? "time" : "times"}`}
          </CardDescription>
        </div>

        {awards.length > 0 ? (
          <Badge
            variant="outline"
            className="gap-1.5 border-amber-500/30 bg-amber-500/10 text-amber-800 tabular-nums dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
          >
            <Trophy className="h-3.5 w-3.5" />
            {awards.length}
          </Badge>
        ) : (
          <Trophy className="h-5 w-5 text-muted-foreground" />
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3.5">
        {awards.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 py-8 text-center">
            <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No awards yet</p>
            <p className="mt-1 max-w-[22ch] text-xs text-muted-foreground">
              Awards and monthly recognitions from HR will show up here.
            </p>
          </div>
        ) : (
          <>
            {/* Compact breakdown by award category */}
            <div className="flex flex-wrap gap-1.5">
              {visibleSummary.map((item) => {
                const style = getAwardVisualStyle(item.type);
                return (
                  <Badge
                    key={`${item.type}-${item.label}`}
                    variant="outline"
                    className={`gap-1 px-2 py-0.5 text-[11px] font-medium ${style.badgeClass}`}
                  >
                    <AwardTypeGlyph icon={style.icon} className="h-3 w-3" />
                    <span className="max-w-[160px] truncate">{item.label}</span>
                    {item.count > 1 && (
                      <span className="tabular-nums opacity-80">×{item.count}</span>
                    )}
                  </Badge>
                );
              })}
              {remainingTypes > 0 && (
                <Badge
                  variant="outline"
                  className="px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums"
                >
                  +{remainingTypes} more
                </Badge>
              )}
            </div>

            {/* Clean grouped list of latest 3 awards */}
            <div className="divide-y divide-border overflow-hidden rounded-lg border bg-card">
              {recentAwards.map((award) => {
                const style = getAwardVisualStyle(award.award_type);
                const proxiedImage = toProxiedImageUrl(award.image?.url);

                return (
                  <Link
                    key={award.id}
                    href={`/my/awards?award=${encodeURIComponent(award.id)}`}
                    className="group flex items-start gap-3 p-3 transition-colors hover:bg-muted/45 focus-visible:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    {proxiedImage ? (
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border bg-muted">
                        <img
                          src={proxiedImage}
                          alt={award.award_name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${style.tileClass}`}
                      >
                        <AwardTypeGlyph icon={style.icon} className="h-4 w-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
                          {award.award_name}
                        </p>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                          {formatAwardMonth(award.month, "MMM yyyy")}
                        </span>
                      </div>
                      {award.description && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {award.description}
                        </p>
                      )}
                    </div>

                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <Button variant="outline" className="mt-auto w-full justify-between" asChild>
          <Link href="/my/awards">
            <span>
              {awards.length > 0
                ? `View all ${awards.length} ${awards.length === 1 ? "award" : "awards"}`
                : "View My Awards"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
