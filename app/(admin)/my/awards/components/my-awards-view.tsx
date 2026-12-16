"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award as AwardIcon,
  Calendar,
  Clock,
  ExternalLink,
  Search,
  Sparkles,
  Star,
  Trophy,
  User,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Award } from "@/lib/api/awards";
import {
  formatAwardedAt,
  formatAwardMonth,
  getAwardVisualStyle,
  getAwardYear,
  summarizeAwardsByType,
  type AwardVisualStyle,
} from "@/lib/utils/awards";
import { toProxiedImageUrl } from "@/lib/utils/image-url";

interface MyAwardsViewProps {
  awards: Award[];
  userName: string;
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

export function MyAwardsView({ awards, userName }: MyAwardsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedYear, setSelectedYear] = useState("all");
  const [activeAward, setActiveAward] = useState<Award | null>(null);

  // Open deep-linked award if ?award=<id> is present
  useEffect(() => {
    const awardId = searchParams.get("award");
    if (!awardId) return;
    const match = awards.find((item) => item.id === awardId);
    if (match) {
      setActiveAward(match);
    }
  }, [searchParams, awards]);

  const handleCloseDetail = (open: boolean) => {
    if (!open) {
      setActiveAward(null);
      if (searchParams.has("award")) {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("award");
        const query = params.toString();
        router.replace(query ? `/my/awards?${query}` : "/my/awards", {
          scroll: false,
        });
      }
    }
  };

  const currentYear = String(new Date().getFullYear());

  const stats = useMemo(() => {
    const thisYearCount = awards.filter(
      (award) => getAwardYear(award) === currentYear,
    ).length;
    const typeSummary = summarizeAwardsByType(awards);
    const topCategory = typeSummary[0] ?? null;
    const latest = awards[0] ?? null;

    return {
      total: awards.length,
      thisYearCount,
      topCategory,
      latest,
      typeSummary,
    };
  }, [awards, currentYear]);

  const years = useMemo(() => {
    const unique = new Set(awards.map((award) => getAwardYear(award)));
    return Array.from(unique).sort((a, b) => b.localeCompare(a));
  }, [awards]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const award of awards) {
      const key =
        award.award_type === "custom"
          ? `custom:${award.award_name}`
          : award.award_type;
      if (!map.has(key)) {
        map.set(key, award.award_name);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
    }));
  }, [awards]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    selectedType !== "all" ||
    selectedYear !== "all";

  const filteredAwards = useMemo(() => {
    const query = search.trim().toLowerCase();
    return awards.filter((award) => {
      if (selectedYear !== "all" && getAwardYear(award) !== selectedYear) {
        return false;
      }
      if (selectedType !== "all") {
        const key =
          award.award_type === "custom"
            ? `custom:${award.award_name}`
            : award.award_type;
        if (key !== selectedType) return false;
      }
      if (query) {
        const haystack = [
          award.award_name,
          award.description ?? "",
          award.awarded_by?.name ?? "",
          formatAwardMonth(award.month, "MMMM yyyy"),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [awards, search, selectedType, selectedYear]);

  const groupedByYear = useMemo(() => {
    const groups = new Map<string, Award[]>();
    for (const award of filteredAwards) {
      const year = getAwardYear(award);
      const list = groups.get(year) ?? [];
      list.push(award);
      groups.set(year, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredAwards]);

  const clearFilters = () => {
    setSearch("");
    setSelectedType("all");
    setSelectedYear("all");
  };

  const featuredAward = !hasActiveFilters ? stats.latest : null;
  const featuredStyle = featuredAward
    ? getAwardVisualStyle(featuredAward.award_type)
    : null;
  const featuredImage = featuredAward
    ? toProxiedImageUrl(featuredAward.image?.url)
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            My Awards
          </h1>
          <p className="text-sm text-muted-foreground">
            Recognition and milestones awarded to {userName}.
          </p>
        </div>

        <Button variant="outline" size="sm" asChild>
          <Link href="/my/profile">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Profile
          </Link>
        </Button>
      </div>

      {/* Empty State: No awards at all */}
      {awards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Trophy className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            No awards received yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            When you are recognized for Staff of the Month, punctuality, or
            outstanding performance, your awards and citations will appear here.
          </p>
          <Button variant="outline" className="mt-6" asChild>
            <Link href="/my/profile">Return to My Profile</Link>
          </Button>
        </div>
      ) : (
        <>
          {/* Compact Recognition Summary Strip */}
          <div className="grid grid-cols-1 divide-y rounded-xl border bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="flex flex-col gap-1 p-4 sm:border-b lg:border-b-0">
              <span className="text-xs font-medium text-muted-foreground">
                Total Awards
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight tabular-nums">
                  {stats.total}
                </span>
                <span className="text-xs text-muted-foreground">
                  all time
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 p-4 sm:border-b sm:border-l lg:border-b-0 lg:border-l-0">
              <span className="text-xs font-medium text-muted-foreground">
                Earned in {currentYear}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight tabular-nums">
                  {stats.thisYearCount}
                </span>
                <span className="text-xs text-muted-foreground">
                  {stats.thisYearCount === 1 ? "award" : "awards"}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 p-4">
              <span className="text-xs font-medium text-muted-foreground">
                Most Earned
              </span>
              {stats.topCategory ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {stats.topCategory.label}
                  </span>
                  <Badge
                    variant="secondary"
                    className="shrink-0 px-1.5 py-0 text-xs tabular-nums"
                  >
                    ×{stats.topCategory.count}
                  </Badge>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>

            <div className="flex flex-col gap-1 p-4 sm:border-l lg:border-l-0">
              <span className="text-xs font-medium text-muted-foreground">
                Latest Recognition
              </span>
              {stats.latest ? (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {stats.latest.award_name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatAwardMonth(stats.latest.month, "MMM yyyy")}
                  </span>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>
          </div>

          {/* Latest Recognition Spotlight */}
          {featuredAward && featuredStyle && (
            <section
              aria-label="Latest recognition"
              className={`overflow-hidden rounded-xl border ${featuredStyle.surfaceClass}`}
            >
              <div className="grid gap-0 md:grid-cols-12">
                <div className="md:col-span-5 lg:col-span-4">
                  {featuredImage ? (
                    <button
                      type="button"
                      onClick={() => setActiveAward(featuredAward)}
                      className="group relative block h-full min-h-[200px] w-full overflow-hidden bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <img
                        src={featuredImage}
                        alt={featuredAward.award_name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>
                  ) : (
                    <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-3 border-b p-6 text-center md:border-b-0 md:border-r border-border/60">
                      <div
                        className={`flex h-16 w-16 items-center justify-center rounded-2xl border shadow-xs ${featuredStyle.tileClass}`}
                      >
                        <AwardTypeGlyph
                          icon={featuredStyle.icon}
                          className="h-8 w-8"
                        />
                      </div>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {formatAwardMonth(featuredAward.month, "MMMM yyyy")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-4 p-5 sm:p-6 md:col-span-7 lg:col-span-8">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`gap-1.5 ${featuredStyle.badgeClass}`}
                      >
                        <Sparkles className="h-3 w-3" />
                        Latest Recognition
                      </Badge>
                      <Badge variant="outline" className="bg-background/80 tabular-nums">
                        {formatAwardMonth(featuredAward.month, "MMMM yyyy")}
                      </Badge>
                    </div>

                    <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                      {featuredAward.award_name}
                    </h2>

                    {featuredAward.description && (
                      <p className="max-w-[65ch] text-sm leading-relaxed text-foreground/80">
                        {featuredAward.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" />
                        Awarded by{" "}
                        <strong className="font-medium text-foreground">
                          {featuredAward.awarded_by.name}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatAwardedAt(featuredAward.awarded_at)}
                      </span>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 bg-background/80"
                      onClick={() => setActiveAward(featuredAward)}
                    >
                      View details
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Filter Toolbar */}
          {awards.length > 1 && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                />
                <Input
                  aria-label="Search awards"
                  placeholder="Search by award title, note, or presenter…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 pl-9 pr-9"
                />
                {search && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                    className="absolute right-1 top-1 h-7 w-7 text-muted-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {categories.length > 1 && (
                  <Select value={selectedType} onValueChange={setSelectedType}>
                    <SelectTrigger
                      aria-label="Filter by category"
                      className="h-9 w-[175px]"
                    >
                      <SelectValue placeholder="All categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          {cat.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {years.length > 1 && (
                  <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger
                      aria-label="Filter by year"
                      className="h-9 w-[125px]"
                    >
                      <SelectValue placeholder="All years" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All years</SelectItem>
                      {years.map((yr) => (
                        <SelectItem key={yr} value={yr}>
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-9 text-xs text-muted-foreground"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Filtered Empty State */}
          {filteredAwards.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 px-6 py-12 text-center">
              <Trophy className="mb-3 h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">
                No matching awards found
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try adjusting your search or clearing the active filters.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className="mt-4"
              >
                Clear filters
              </Button>
            </div>
          ) : (
            /* Year-Grouped Recognition Archive */
            <div className="space-y-8">
              {groupedByYear.map(([year, yearAwards]) => (
                <section key={year} aria-label={`Awards in ${year}`} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <h2 className="text-base font-semibold tracking-tight text-foreground tabular-nums">
                      {year}
                    </h2>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                      {yearAwards.length}{" "}
                      {yearAwards.length === 1 ? "award" : "awards"}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {yearAwards.map((award) => {
                      const style = getAwardVisualStyle(award.award_type);
                      const proxiedImage = toProxiedImageUrl(award.image?.url);

                      return (
                        <button
                          key={award.id}
                          type="button"
                          onClick={() => setActiveAward(award)}
                          className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {proxiedImage && (
                            <div className="aspect-[16/9] w-full overflow-hidden border-b bg-muted">
                              <img
                                src={proxiedImage}
                                alt={award.award_name}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                            </div>
                          )}

                          <div className="flex flex-1 flex-col gap-3 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${style.tileClass}`}
                              >
                                <AwardTypeGlyph
                                  icon={style.icon}
                                  className="h-4 w-4"
                                />
                              </div>

                              <Badge
                                variant="outline"
                                className={`tabular-nums ${style.badgeClass}`}
                              >
                                {formatAwardMonth(award.month, "MMMM yyyy")}
                              </Badge>
                            </div>

                            <div className="space-y-1.5">
                              <h3 className="text-base font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
                                {award.award_name}
                              </h3>
                              {award.description && (
                                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                                  {award.description}
                                </p>
                              )}
                            </div>

                            <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                              <span className="inline-flex min-w-0 items-center gap-1.5">
                                <User className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {award.awarded_by.name}
                                </span>
                              </span>
                              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatAwardedAt(award.awarded_at)}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {/* Recognition Detail Dialog */}
      <Dialog open={Boolean(activeAward)} onOpenChange={handleCloseDetail}>
        <DialogContent className="sm:max-w-lg overflow-hidden p-0">
          {activeAward && (() => {
            const style = getAwardVisualStyle(activeAward.award_type);
            const proxiedImage = toProxiedImageUrl(activeAward.image?.url);

            return (
              <>
                {proxiedImage ? (
                  <div className="relative max-h-[280px] w-full overflow-hidden border-b bg-muted">
                    <img
                      src={proxiedImage}
                      alt={activeAward.award_name}
                      className="h-full max-h-[280px] w-full object-cover"
                    />
                    <a
                      href={proxiedImage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md border bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-xs backdrop-blur-xs transition-colors hover:bg-background"
                    >
                      Open full image
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : (
                  <div
                    className={`flex items-center gap-3 border-b px-6 py-5 ${style.surfaceClass}`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${style.tileClass}`}
                    >
                      <AwardTypeGlyph icon={style.icon} className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Recognition Period
                      </p>
                      <p className="text-sm font-semibold text-foreground tabular-nums">
                        {formatAwardMonth(activeAward.month, "MMMM yyyy")}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-4 p-6">
                  <DialogHeader className="space-y-2 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`tabular-nums ${style.badgeClass}`}
                      >
                        {formatAwardMonth(activeAward.month, "MMMM yyyy")}
                      </Badge>
                    </div>
                    <DialogTitle className="text-xl font-bold tracking-tight">
                      {activeAward.award_name}
                    </DialogTitle>
                    <DialogDescription>
                      Awarded to {userName}
                    </DialogDescription>
                  </DialogHeader>

                  {activeAward.description && (
                    <div className="rounded-lg border bg-muted/30 p-3.5">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {activeAward.description}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 border-t pt-4 text-xs">
                    <div className="space-y-1">
                      <span className="text-muted-foreground">Awarded By</span>
                      <p className="font-medium text-foreground">
                        {activeAward.awarded_by.name}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-muted-foreground">Date Recorded</span>
                      <p className="font-medium text-foreground tabular-nums">
                        {formatAwardedAt(activeAward.awarded_at, "PPP")}
                      </p>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
