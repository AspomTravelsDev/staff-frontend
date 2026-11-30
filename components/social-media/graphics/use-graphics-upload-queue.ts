"use client";

import * as React from "react";
import { optimizeGraphicImage } from "@/lib/social-media-image-optimizer";
import {
  buildCarouselBatches,
  uploadGraphicWithProgress,
} from "@/lib/social-media-upload-queue";
import type { SocialMediaGraphic } from "@/types/social-media-graphics";
import { toast } from "sonner";

export type UploadJobStatus =
  | "queued"
  | "optimizing"
  | "uploading"
  | "done"
  | "error";

export interface GraphicUploadJob {
  id: string;
  label: string;
  mode: "separate" | "carousel";
  files: File[];
  title: string;
  category: string;
  caption: string;
  optimize: boolean;
  status: UploadJobStatus;
  progress: number;
  savedBytes: number;
  error: string | null;
  slideCount: number;
}

export interface EnqueueUploadBatchInput {
  files: File[];
  mode: "separate" | "carousel";
  title: string;
  category: string;
  caption: string;
  optimize: boolean;
}

const CONCURRENCY = 3;

export function useGraphicsUploadQueue({
  onItemUploaded,
}: {
  onItemUploaded: (graphic: SocialMediaGraphic) => void;
}) {
  const [jobs, setJobs] = React.useState<GraphicUploadJob[]>([]);
  const jobsRef = React.useRef<GraphicUploadJob[]>([]);
  const activeCountRef = React.useRef(0);
  const runningIdsRef = React.useRef<Set<string>>(new Set());
  const onItemUploadedRef = React.useRef(onItemUploaded);
  const pumpQueueRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  React.useEffect(() => {
    onItemUploadedRef.current = onItemUploaded;
  }, [onItemUploaded]);

  const updateJob = React.useCallback(
    (id: string, patch: Partial<GraphicUploadJob>) => {
      setJobs((prev) =>
        prev.map((job) => (job.id === id ? { ...job, ...patch } : job))
      );
    },
    []
  );

  const runJob = React.useCallback(
    async (job: GraphicUploadJob) => {
      try {
        let readyFiles = job.files;
        let savedBytes = 0;

        if (job.optimize) {
          updateJob(job.id, { status: "optimizing", progress: 0, error: null });
          const optimized = await Promise.all(
            job.files.map((file) => optimizeGraphicImage(file))
          );
          readyFiles = optimized.map((item) => item.file);
          savedBytes = optimized.reduce((sum, item) => sum + item.savedBytes, 0);
        }

        updateJob(job.id, {
          status: "uploading",
          progress: 0,
          savedBytes,
          error: null,
        });

        let created: SocialMediaGraphic | undefined;

        if (job.mode === "separate" || readyFiles.length === 1) {
          const formData = new FormData();
          formData.append("file", readyFiles[0], readyFiles[0].name);
          if (job.title) formData.append("title", job.title);
          if (job.category) formData.append("category", job.category);
          if (job.caption) formData.append("caption", job.caption);
          formData.append("status", "fresh");

          created = await uploadGraphicWithProgress({
            formData,
            onProgress: (percent) => updateJob(job.id, { progress: percent }),
          });
        } else {
          const batches = buildCarouselBatches(readyFiles);
          const totalFiles = readyFiles.length;
          let completedFiles = 0;

          for (let i = 0; i < batches.length; i += 1) {
            const batch = batches[i];
            const formData = new FormData();
            for (const file of batch) {
              formData.append("files[]", file, file.name);
            }

            if (i === 0) {
              if (job.title) formData.append("title", job.title);
              if (job.category) formData.append("category", job.category);
              if (job.caption) formData.append("caption", job.caption);
              formData.append("status", "fresh");
            }

            created = await uploadGraphicWithProgress({
              formData,
              graphicId: i > 0 ? created?.id : undefined,
              onProgress: (batchPercent) => {
                const overall = Math.round(
                  ((completedFiles + (batch.length * batchPercent) / 100) /
                    totalFiles) *
                    100
                );
                updateJob(job.id, { progress: Math.min(99, overall) });
              },
            });

            completedFiles += batch.length;
          }
        }

        updateJob(job.id, {
          status: "done",
          progress: 100,
          error: null,
        });

        if (created) {
          onItemUploadedRef.current(created);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Failed to upload graphic.";
        updateJob(job.id, {
          status: "error",
          error: message,
        });
      }
    },
    [updateJob]
  );

  const pumpQueue = React.useCallback(() => {
    while (activeCountRef.current < CONCURRENCY) {
      const nextJob = jobsRef.current.find(
        (job) => job.status === "queued" && !runningIdsRef.current.has(job.id)
      );
      if (!nextJob) break;

      runningIdsRef.current.add(nextJob.id);
      activeCountRef.current += 1;

      void runJob(nextJob).finally(() => {
        runningIdsRef.current.delete(nextJob.id);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        pumpQueueRef.current();
      });
    }
  }, [runJob]);

  React.useEffect(() => {
    pumpQueueRef.current = pumpQueue;
  }, [pumpQueue]);

  React.useEffect(() => {
    if (jobs.some((job) => job.status === "queued")) {
      pumpQueue();
    }
  }, [jobs, pumpQueue]);

  const enqueueBatch = React.useCallback((input: EnqueueUploadBatchInput) => {
    if (input.files.length === 0) return;

    const timestamp = Date.now();
    const newJobs: GraphicUploadJob[] =
      input.files.length === 1 || input.mode === "carousel"
        ? [
            {
              id: `upload-${timestamp}-${Math.random().toString(36).slice(2, 8)}`,
              label:
                input.title.trim() ||
                (input.files.length > 1
                  ? `Carousel (${input.files.length} slides)`
                  : input.files[0].name),
              mode: input.files.length > 1 ? "carousel" : "separate",
              files: input.files,
              title: input.title.trim(),
              category: input.category,
              caption: input.caption.trim(),
              optimize: input.optimize,
              status: "queued",
              progress: 0,
              savedBytes: 0,
              error: null,
              slideCount: input.files.length,
            },
          ]
        : input.files.map((file, index) => ({
            id: `upload-${timestamp}-${index}-${Math.random().toString(36).slice(2, 8)}`,
            label: file.name,
            mode: "separate" as const,
            files: [file],
            title: "",
            category: input.category,
            caption: input.caption.trim(),
            optimize: input.optimize,
            status: "queued" as const,
            progress: 0,
            savedBytes: 0,
            error: null,
            slideCount: 1,
          }));

    setJobs((prev) => [...prev, ...newJobs]);
    toast.info(
      newJobs.length === 1
        ? `Queued "${newJobs[0].label}" for upload.`
        : `Queued ${newJobs.length} graphics for upload.`
    );
  }, []);

  const retryJob = React.useCallback((id: string) => {
    setJobs((prev) =>
      prev.map((job) =>
        job.id === id && job.status === "error"
          ? { ...job, status: "queued", progress: 0, error: null }
          : job
      )
    );
  }, []);

  const retryAllFailed = React.useCallback(() => {
    setJobs((prev) =>
      prev.map((job) =>
        job.status === "error"
          ? { ...job, status: "queued", progress: 0, error: null }
          : job
      )
    );
  }, []);

  const clearCompleted = React.useCallback(() => {
    setJobs((prev) => prev.filter((job) => job.status !== "done"));
  }, []);

  const dismissAll = React.useCallback(() => {
    setJobs((prev) =>
      prev.filter(
        (job) =>
          job.status === "queued" ||
          job.status === "optimizing" ||
          job.status === "uploading"
      )
    );
  }, []);

  return {
    jobs,
    enqueueBatch,
    retryJob,
    retryAllFailed,
    clearCompleted,
    dismissAll,
  };
}
