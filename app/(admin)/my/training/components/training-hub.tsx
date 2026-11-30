"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Play,
  Search,
  Settings2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { callAction } from "@/lib/api/action-result";
import {
  getMyTrainingVideos,
  recordTrainingVideoProgress,
} from "@/lib/api/training-video.actions";
import type {
  MyTrainingVideosResponse,
  StaffTrainingVideo,
} from "@/lib/types/training-video";
import { cn } from "@/lib/utils";
import { YouTubeTrainingPlayer } from "./youtube-player";

const QUERY_KEY = ["training-videos", "mine"] as const;

type StatusFilter = "all" | "remaining" | "completed";

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "Video";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function TrainingHub({
  initialData,
  canManage,
}: {
  initialData: MyTrainingVideosResponse;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const { data } = useQuery<MyTrainingVideosResponse>({
    queryKey: QUERY_KEY,
    queryFn: () => callAction(getMyTrainingVideos),
    initialData,
  });

  const [selectedModule, setSelectedModule] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const firstIncomplete =
      initialData.items.find(
        (item) => item.is_required && !item.progress.completed_at,
      ) ?? initialData.items.find((item) => !item.progress.completed_at);
    return firstIncomplete?.id ?? initialData.items[0]?.id ?? null;
  });
  const [playerActive, setPlayerActive] = useState(false);

  const videos = data.items;

  const filteredVideos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return videos.filter((video) => {
      const matchesModule =
        selectedModule === "all" || video.module === selectedModule;
      const isCompleted = Boolean(video.progress.completed_at);
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "completed" ? isCompleted : !isCompleted);
      const matchesSearch =
        !query ||
        `${video.title} ${video.description ?? ""} ${video.module}`
          .toLowerCase()
          .includes(query);
      return matchesModule && matchesStatus && matchesSearch;
    });
  }, [videos, selectedModule, statusFilter, search]);

  const activeVideo: StaffTrainingVideo | null = useMemo(() => {
    return (
      videos.find((item) => item.id === selectedId) ??
      filteredVideos[0] ??
      videos[0] ??
      null
    );
  }, [videos, filteredVideos, selectedId]);

  const activeFilteredIndex = useMemo(() => {
    if (!activeVideo) return -1;
    return filteredVideos.findIndex((item) => item.id === activeVideo.id);
  }, [filteredVideos, activeVideo]);

  const previousVideo =
    activeFilteredIndex > 0 ? filteredVideos[activeFilteredIndex - 1] : null;
  const nextVideo =
    activeFilteredIndex >= 0 && activeFilteredIndex < filteredVideos.length - 1
      ? filteredVideos[activeFilteredIndex + 1]
      : null;

  const groupedModules = useMemo(() => {
    const map = new Map<string, StaffTrainingVideo[]>();
    for (const item of filteredVideos) {
      const list = map.get(item.module) ?? [];
      list.push(item);
      map.set(item.module, list);
    }
    return Array.from(map.entries());
  }, [filteredVideos]);

  const saveProgress = useMutation({
    mutationFn: ({
      videoId,
      watchedSeconds,
      durationSeconds,
      completed,
    }: {
      videoId: string;
      watchedSeconds: number;
      durationSeconds?: number | null;
      completed?: boolean;
    }) =>
      callAction(() =>
        recordTrainingVideoProgress(videoId, {
          watched_seconds: watchedSeconds,
          duration_seconds: durationSeconds,
          completed,
        }),
      ),
    onSuccess: (updated, variables) => {
      const wasCompleted =
        videos.find((item) => item.id === updated.video_id)?.progress
          .completed_at !== null;
      queryClient.setQueryData<MyTrainingVideosResponse>(QUERY_KEY, (old) => {
        if (!old) return old;
        const nextItems = old.items.map((item) =>
          item.id === updated.video_id
            ? {
                ...item,
                duration_seconds:
                  item.duration_seconds ?? updated.duration_seconds,
                progress: {
                  watched_seconds: updated.watched_seconds,
                  duration_seconds: updated.duration_seconds,
                  completion_percent: updated.completion_percent,
                  completed_at: updated.completed_at,
                  last_watched_at: updated.last_watched_at,
                },
              }
            : item,
        );
        const required = nextItems.filter((item) => item.is_required);
        const remainingSeconds = nextItems
          .filter(
            (item) => !item.progress.completed_at && item.duration_seconds,
          )
          .reduce(
            (sum, item) =>
              sum +
              Math.max(
                0,
                (item.duration_seconds ?? 0) - item.progress.watched_seconds,
              ),
            0,
          );
        return {
          ...old,
          items: nextItems,
          summary: {
            total: nextItems.length,
            completed: nextItems.filter((item) => item.progress.completed_at)
              .length,
            required_total: required.length,
            required_completed: required.filter(
              (item) => item.progress.completed_at,
            ).length,
            remaining_seconds: remainingSeconds,
          },
        };
      });
      if (!wasCompleted && updated.completed_at && variables.completed !== false) {
        toast.success("Video marked as completed!");
      }
    },
  });

  const requiredTarget =
    data.summary.required_total > 0
      ? data.summary.required_total
      : data.summary.total;
  const requiredDone =
    data.summary.required_total > 0
      ? data.summary.required_completed
      : data.summary.completed;
  const overallPercent =
    requiredTarget > 0 ? Math.round((requiredDone / requiredTarget) * 100) : 0;

  const nextToWatch =
    videos.find((item) => item.is_required && !item.progress.completed_at) ??
    videos.find((item) => !item.progress.completed_at) ??
    videos[0] ??
    null;

  function selectVideo(video: StaffTrainingVideo, startPlaying = false) {
    setSelectedId(video.id);
    setPlayerActive(startPlaying);
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Onboarding &amp; How-To Videos
            </h1>
            {data.user_departments.map((dept) => (
              <Badge key={dept} variant="outline" className="text-xs font-normal">
                {dept}
              </Badge>
            ))}
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Watch your company onboarding sessions and department walkthroughs. Progress saves automatically as you watch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/training-videos">
                <Settings2 className="mr-1.5 size-4" aria-hidden="true" />
                Manage Videos
              </Link>
            </Button>
          )}
          {nextToWatch && (
            <Button
              size="sm"
              onClick={() => selectVideo(nextToWatch, true)}
            >
              <Play className="mr-1.5 size-4" aria-hidden="true" />
              {nextToWatch.progress.completed_at
                ? "Rewatch Training"
                : nextToWatch.progress.watched_seconds > 0
                  ? "Continue Watching"
                  : "Start Onboarding"}
            </Button>
          )}
        </div>
      </div>

      {/* Compact Progress Strip */}
      {videos.length > 0 && (
        <div className="rounded-lg border bg-card px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium tabular-nums">
              {data.summary.required_total > 0
                ? `${data.summary.required_completed} of ${data.summary.required_total} required videos completed`
                : `${data.summary.completed} of ${data.summary.total} videos completed`}
              {data.summary.required_total > 0 &&
                data.summary.total > data.summary.required_total && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    ({data.summary.completed}/{data.summary.total} total)
                  </span>
                )}
            </span>
            <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
              {data.summary.remaining_seconds > 0 && (
                <span className="flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden="true" />
                  ~{Math.max(1, Math.ceil(data.summary.remaining_seconds / 60))} min left
                </span>
              )}
              <span className="font-semibold text-foreground">
                {overallPercent}%
              </span>
            </div>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={overallPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Training completion progress"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Filter Bar */}
      {videos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter by completion status"
              className="inline-flex items-center rounded-lg bg-muted p-0.5"
            >
              {(
                [
                  { value: "all", label: "All" },
                  { value: "remaining", label: "To Watch" },
                  { value: "completed", label: "Completed" },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    statusFilter === item.value
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={selectedModule === "all" ? "default" : "outline"}
                className="h-8 rounded-full px-3 text-xs"
                onClick={() => setSelectedModule("all")}
              >
                All Modules ({videos.length})
              </Button>
              {data.modules.map((mod) => (
                <Button
                  key={mod}
                  type="button"
                  size="sm"
                  variant={selectedModule === mod ? "default" : "outline"}
                  className="h-8 rounded-full px-3 text-xs"
                  onClick={() => setSelectedModule(mod)}
                >
                  {mod}
                </Button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className="h-8 pl-9 text-xs"
              placeholder="Search videos…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
      )}

      {!videos.length ? (
        <Card className="border-dashed py-16 text-center">
          <CardContent className="flex flex-col items-center justify-center gap-3">
            <div className="rounded-full bg-muted p-4">
              <Video className="size-8 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold">No training videos published yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Once HR, IT, or Compliance adds onboarding and department training videos for your role, they will appear here.
            </p>
            {canManage && (
              <Button asChild className="mt-2">
                <Link href="/admin/training-videos">Add first training video</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Main Stage */}
          <div className="space-y-4 lg:col-span-7">
            {activeVideo ? (
              <Card className="overflow-hidden">
                <div className="border-b bg-slate-950/95 p-3 sm:p-4">
                  <div className="mx-auto w-full max-w-2xl">
                    {playerActive ? (
                      <YouTubeTrainingPlayer
                        key={activeVideo.id}
                        videoId={activeVideo.youtube_video_id}
                        title={activeVideo.title}
                        initialSeconds={
                          activeVideo.progress.completed_at
                            ? 0
                            : activeVideo.progress.watched_seconds
                        }
                        autoplay
                        className="aspect-video w-full overflow-hidden rounded-lg bg-slate-950"
                        onProgress={({
                          watchedSeconds,
                          durationSeconds,
                          completed,
                        }) => {
                          saveProgress.mutate({
                            videoId: activeVideo.id,
                            watchedSeconds,
                            durationSeconds,
                            completed,
                          });
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayerActive(true)}
                        className="group relative aspect-video w-full overflow-hidden rounded-lg bg-slate-950 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                        aria-label={`Play ${activeVideo.title}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeVideo.thumbnail_url}
                          alt={activeVideo.title}
                          className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent transition-opacity group-hover:from-black/80" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-200 group-hover:scale-110">
                            <Play className="ml-0.5 size-5 fill-current" />
                          </span>
                        </div>
                        <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs font-medium text-white">
                          <span className="rounded bg-black/65 px-2 py-0.5">
                            {activeVideo.progress.completed_at
                              ? "Rewatch video"
                              : activeVideo.progress.watched_seconds > 5
                                ? `Resume from ${formatDuration(activeVideo.progress.watched_seconds)}`
                                : "Click to play"}
                          </span>
                          {activeVideo.duration_seconds ? (
                            <span className="rounded bg-black/65 px-2 py-0.5 tabular-nums">
                              {formatDuration(activeVideo.duration_seconds)}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                <CardContent className="space-y-4 pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="border-primary/25 bg-primary/5 text-primary">
                          {activeVideo.module}
                        </Badge>
                        {activeVideo.is_required ? (
                          <Badge variant="secondary">Required</Badge>
                        ) : (
                          <Badge variant="outline">Optional</Badge>
                        )}
                        {activeVideo.progress.completed_at ? (
                          <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            Completed
                          </Badge>
                        ) : activeVideo.progress.completion_percent > 0 ? (
                          <Badge variant="outline" className="tabular-nums">
                            {activeVideo.progress.completion_percent}% watched
                          </Badge>
                        ) : null}
                      </div>
                      <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                        {activeVideo.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!activeVideo.progress.completed_at && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saveProgress.isPending}
                          onClick={() =>
                            saveProgress.mutate({
                              videoId: activeVideo.id,
                              watchedSeconds:
                                activeVideo.duration_seconds ??
                                activeVideo.progress.watched_seconds,
                              durationSeconds: activeVideo.duration_seconds,
                              completed: true,
                            })
                          }
                        >
                          <CheckCircle2 className="mr-1.5 size-4 text-emerald-600" />
                          Mark as completed
                        </Button>
                      )}
                      {activeVideo.related_guide_url && (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={activeVideo.related_guide_url}>
                            <BookOpen className="mr-1.5 size-4" />
                            Related guide
                            <ExternalLink className="ml-1.5 size-3" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>

                  {activeVideo.description && (
                    <p className="max-w-[68ch] whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {activeVideo.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>Audience:</span>
                      {activeVideo.departments.map((dept) => (
                        <Badge key={dept} variant="secondary" className="text-[11px] font-normal">
                          {dept === "General" ? "All Staff (General)" : dept}
                        </Badge>
                      ))}
                    </div>

                    {filteredVideos.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!previousVideo}
                          onClick={() => previousVideo && selectVideo(previousVideo, true)}
                        >
                          <ChevronLeft className="mr-1 size-3.5" />
                          Previous
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!nextVideo}
                          onClick={() => nextVideo && selectVideo(nextVideo, true)}
                        >
                          Next
                          <ChevronRight className="ml-1 size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="p-10 text-center text-sm text-muted-foreground">
                No videos match your search filter.
              </Card>
            )}
          </div>

          {/* Course Playlist Sidebar */}
          <aside className="space-y-4 lg:col-span-5 lg:sticky lg:top-6">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">Training Playlist</CardTitle>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {filteredVideos.filter((v) => v.progress.completed_at).length}/
                    {filteredVideos.length} done
                  </span>
                </div>
                <CardDescription>
                  {filteredVideos.length} video
                  {filteredVideos.length === 1 ? "" : "s"} in view
                </CardDescription>
              </CardHeader>
              <CardContent className="max-h-[65vh] space-y-5 overflow-y-auto pt-0">
                {!groupedModules.length ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No matching videos.
                  </p>
                ) : (
                  groupedModules.map(([moduleName, moduleVideos]) => (
                    <div key={moduleName} className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {moduleName}
                      </p>
                      <div className="space-y-1.5">
                        {moduleVideos.map((video) => {
                          const isSelected = activeVideo?.id === video.id;
                          const isCompleted = Boolean(
                            video.progress.completed_at,
                          );
                          const watchPercent = video.progress.completion_percent;

                          return (
                            <button
                              key={video.id}
                              type="button"
                              aria-current={isSelected ? "true" : undefined}
                              onClick={() => selectVideo(video, true)}
                              className={cn(
                                "flex w-full items-start gap-3 rounded-lg border p-2 text-left transition-colors cursor-pointer",
                                isSelected
                                  ? "border-primary/40 bg-primary/5 ring-1 ring-primary/20"
                                  : "border-transparent bg-muted/30 hover:bg-muted/60",
                              )}
                            >
                              <div className="relative h-11 w-20 shrink-0 overflow-hidden rounded bg-slate-900">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={video.thumbnail_url}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                                {isCompleted ? (
                                  <span className="absolute right-1 bottom-1 rounded-full bg-emerald-600 p-0.5 text-white">
                                    <CheckCircle2 className="size-3" />
                                  </span>
                                ) : (
                                  <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-medium text-white tabular-nums">
                                    {formatDuration(video.duration_seconds)}
                                  </span>
                                )}
                                {!isCompleted && watchPercent > 0 && (
                                  <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/30">
                                    <div
                                      className="h-full bg-primary"
                                      style={{ width: `${watchPercent}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="line-clamp-2 text-sm font-medium leading-snug">
                                  {video.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                                  {video.is_required && (
                                    <span className="font-medium text-primary">
                                      Required
                                    </span>
                                  )}
                                  {isCompleted ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      Done
                                    </span>
                                  ) : watchPercent > 0 ? (
                                    <span>{watchPercent}% watched</span>
                                  ) : (
                                    <span>Not started</span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
