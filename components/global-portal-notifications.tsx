"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getEchoInstance } from "@/lib/echo";
import { useUser } from "@/providers/user-provider";
import { useRoleNotifications } from "@/lib/api/hooks/use-notifications";
import type { NotificationCountValue } from "@/lib/api/notifications";

const SOUND_COOLDOWN_MS = 2500;

interface BroadcastNotificationPayload {
  id?: string;
  type?: string;
  title?: string;
  body?: string;
  message?: string;
  url?: string;
  tag?: string;
}

function sumNonChatNotifications(
  counts: Record<string, NotificationCountValue> | undefined,
): number {
  if (!counts) return 0;
  let total = 0;
  for (const [key, value] of Object.entries(counts)) {
    if (key === "chatMessages") continue;
    const count =
      typeof value === "number"
        ? value
        : typeof value === "object" && value !== null
          ? value.count
          : 0;
    if (typeof count === "number" && count > 0) {
      total += count;
    }
  }
  return total;
}

export function GlobalPortalNotifications() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useUser();
  const userId = user?.id;
  const { data: notifications } = useRoleNotifications();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSoundAtRef = useRef<number>(0);
  const prevTotalRef = useRef<number | null>(null);

  const playSound = useCallback(() => {
    const now = Date.now();
    if (now - lastSoundAtRef.current < SOUND_COOLDOWN_MS) return;
    lastSoundAtRef.current = now;
    audioRef.current?.play().catch(() => {
      // Browser may block autoplay before user interaction.
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio("/sounds/beep.mp3");
    audio.preload = "auto";
    audio.volume = 0.4;
    audioRef.current = audio;
  }, []);

  // Real-time Echo listener on private user notification channel
  useEffect(() => {
    if (typeof window === "undefined" || !userId) return;

    let isMounted = true;
    const echo = getEchoInstance();
    if (!echo) return;

    const channelName = `App.Models.User.${userId}`;
    const channel = echo.private(channelName);

    const handleNotification = (payload: BroadcastNotificationPayload) => {
      if (!isMounted) return;

      const title = payload.title || "Portal Notification";
      const body = payload.body || payload.message || "You have a new update.";
      const targetUrl = payload.url;

      playSound();
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });

      toast.info(title, {
        description: body,
        action: targetUrl
          ? {
              label: "View",
              onClick: () => router.push(targetUrl),
            }
          : undefined,
      });

      if (
        document.visibilityState !== "visible" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(title, {
          body,
          tag: payload.tag || payload.id || "portal-notification",
        });
      }
    };

    try {
      channel.notification(handleNotification);
    } catch (error) {
      console.warn("Unable to subscribe to portal notifications:", error);
    }

    return () => {
      isMounted = false;
      channel.stopListening(
        ".Illuminate\\Notifications\\Events\\BroadcastNotificationCreated",
        handleNotification,
      );
    };
  }, [userId, playSound, queryClient, router]);

  // Fallback: play sound if polled badge counts increase without a broadcast event
  useEffect(() => {
    if (!notifications) return;
    const currentTotal = sumNonChatNotifications(notifications);
    if (prevTotalRef.current !== null && currentTotal > prevTotalRef.current) {
      playSound();
    }
    prevTotalRef.current = currentTotal;
  }, [notifications, playSound]);

  return null;
}
