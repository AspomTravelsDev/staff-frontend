"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getEchoInstance } from "@/lib/echo";
import { useUser } from "@/providers/user-provider";
import { Message } from "@/types/chat";

const CHAT_ROUTE_PREFIX = "/chat";

export function GlobalChatNotifications() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user } = useUser();
  const userId = user?.id;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pathnameRef = useRef(pathname);
  const userRef = useRef(user);

  useEffect(() => {
    pathnameRef.current = pathname;
    userRef.current = user;
  }, [pathname, user]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const audio = new Audio("/sounds/beep.mp3");
    audio.preload = "auto";
    audio.volume = 0.4;
    audioRef.current = audio;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !userId) return;

    let isMounted = true;
    const echo = getEchoInstance();
    if (!echo) {
      console.warn("GlobalChatNotifications: unable to initialize Echo");
      return;
    }

    const channelName = `App.Models.User.${userId}`;
    const channel = echo.private(channelName);
    const handleMessageSent = (event: { message: Message }) => {
      if (!isMounted) return;
      if (pathnameRef.current?.startsWith(CHAT_ROUTE_PREFIX)) return;
      const currentUser = userRef.current;
      if (!currentUser || event.message.sender?.id === currentUser.id) return;

      const senderName = event.message.sender?.name || "Someone";
      const bodyText = event.message.body ? event.message.body : "Sent an attachment.";
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      audioRef.current?.play().catch(() => {});
      toast.success(`New message in Chat: ${senderName}${event.message.body ? "" : " sent an attachment."}`);

      if (
        document.visibilityState !== "visible" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(`New message from ${senderName}`, {
          body: bodyText,
          tag: `chat-${event.message.conversation_id}`,
        });
      }
    };

    try {
      channel.listen(".MessageSent", handleMessageSent);
    } catch (error) {
      console.warn("Unable to subscribe to chat notifications:", error);
    }

    return () => {
      isMounted = false;
      channel.stopListening(".MessageSent", handleMessageSent);
    };
  }, [userId, queryClient]);

  return null;
}
