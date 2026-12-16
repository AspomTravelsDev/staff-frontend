"use client";

import { useState, useEffect } from "react";
import { ThemeSwitcher } from "./icons/theme-switcher";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Separator } from "./ui/separator";
import { SidebarTrigger } from "./ui/sidebar";
import { BellIcon, Gift, Trophy } from "lucide-react";
import { ClockInWidget } from "./clock-in-widget";
import { useUser } from "@/providers/user-provider";
import { useRoleNotifications } from "@/lib/api/hooks/use-notifications";
import { clearAllNotifications } from "@/lib/api/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getNavigationForUser, NavItem } from "@/lib/navigation";
import Link from "next/link";
import { getTodayCelebrations } from "@/lib/api/employees";
import { PushNotificationSettings } from "@/components/pwa/push-notification-settings";
import { HeaderBreadcrumbs } from "@/components/header-breadcrumbs";


export const SiteHeader = () => {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const { data: notifications } = useRoleNotifications();
  const { data: celebrations } = useQuery({
    queryKey: ["today-celebrations"],
    queryFn: getTodayCelebrations,
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
  });
  const todayBirthdays = celebrations?.birthdays ?? [];
  const todayAnniversaries = celebrations?.anniversaries ?? [];
  const [isClearing, setIsClearing] = useState(false);

  const handleClearAll = async () => {
    try {
      setIsClearing(true);
      await clearAllNotifications();
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });

      // Clear active notifications from phone / laptop system notification center
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((registration) => {
            registration.getNotifications().then((notifications) => {
              notifications.forEach((n) => n.close());
            });
            if (navigator.serviceWorker.controller) {
              navigator.serviceWorker.controller.postMessage({
                action: "clear_all_notifications",
              });
            }
          })
          .catch((err) => console.warn("Failed to clear device notifications:", err));
      }

      toast.success("All update notifications marked as read");
    } catch (error) {
      console.error("Failed to clear notifications:", error);
      toast.error("Failed to clear notifications");
    } finally {
      setIsClearing(false);
    }
  };

  useEffect(() => {
    if (user) {


    }
  }, [user]);

  // Find badge labels from all navigation config for the user's role
  const allNav = user ? getNavigationForUser(user as Parameters<typeof getNavigationForUser>[0]) : null;
  // Flatten all navigation items to include sub-items for badge matching
  const allNavItems = allNav
    ? [...allNav.dashboard, ...allNav.department, ...allNav.personal].reduce(
        (acc, item) => {
          acc.push(item);
          if (item.items) {
            acc.push(...item.items);
          }
          return acc;
        },
        [] as NavItem[],
      )
    : [];

  // Filter notifications to only those that have a corresponding visible navigation item
  const visibleNotifications = Object.entries(notifications || {}).reduce(
    (acc, [key, count]) => {
      const actualCount =
        typeof count === "object" && count !== null
          ? count.count
          : (count as number);
      if (actualCount <= 0) return acc;

      const navItem = allNavItems.find((item) => {
        if (!item.badgeKey) return false;
        const keys = item.badgeKey.split(",");
        return keys.some((k: string) => k.trim() === key);
      });

      if (navItem) {
        let label = navItem.badgeLabel || (
          key.replace(/([A-Z])/g, " $1")
             .replace(/^./, (str) => str.toUpperCase())
        );
        // Custom labels for specific keys if they share a nav item
        if (key === "reportReminder") {
          label = "Submit your daily report";
        } else if (key === "myTasks") {
          label = "Submit your to-do list";
        } else if (key === "weeklyQuestionnairePending") {
          label = "Active staff survey to complete";
        } else if (key === "compliance") {
          label = "New compliance query issued";
        } else if (key === "complianceReplies") {
          label = "Compliance queries awaiting review";
        } else if (key === "pendingLeaves") {
          label = "Pending leave requests";
        } else if (key === "myLeaveUpdates") {
          label = "Leave request updates";
        } else if (key === "inventoryAssignmentsOfficer") {
          label = "Asset assignment awaiting officer review";
        } else if (key === "inventoryAssignmentsCompliance") {
          label = "Asset assignment awaiting compliance audit";
        } else if (key === "inventoryClearanceOfficer") {
          label = "Gadget return awaiting IT inspection";
        } else if (key === "inventoryClearanceCompliance") {
          label = "Gadget return awaiting Compliance clearance";
        } else if (key === "inventoryConditionUpdatesStaff") {
          label = "Device condition update awaiting acknowledgement";
        } else if (key === "inventoryConditionDisputesOfficer") {
          label = "Device condition update flagged by staff";
        } else if (key === "consumablesLowStock") {
          label = "Consumables low or out of stock";
        } else if (key === "payrollQueue") {
          label = "Payroll runs awaiting review";
        }

        let targetUrl = navItem.url || "#";
        if (
          key === "inventoryAssignmentsOfficer" ||
          key === "inventoryAssignmentsCompliance" ||
          key === "inventoryClearanceOfficer" ||
          key === "inventoryClearanceCompliance"
        ) {
          targetUrl = key.startsWith("inventoryClearance")
            ? "/admin/inventory?tab=clearance"
            : "/admin/inventory?tab=pending-approvals";
        } else if (key === "inventoryConditionUpdatesStaff") {
          targetUrl = "/my/inventory";
        } else if (key === "inventoryConditionDisputesOfficer") {
          targetUrl = "/admin/inventory";
        } else if (key === "consumablesLowStock") {
          targetUrl = "/admin/consumables?stock_status=needs_restock";
        }
        let displayCount = 0;
        let chatItems: { conversation_id: string; sender_name: string; count: number }[] | undefined = undefined;
        let performanceItems: { id: number | string; title: string; body: string; count: number; url: string }[] | undefined = undefined;

        if (typeof count === "object" && count !== null) {
          displayCount = count.count;
          if (count.label) {
            label = count.label;
          }
          if (count.url) {
            targetUrl = count.url;
          }
          if ((key === "compliance" || key === "complianceReplies") && count.latest_id) {
            targetUrl = `${key === "complianceReplies" ? "/compliance" : "/my/compliance"}?id=${encodeURIComponent(count.latest_id)}&view=${count.view ?? "responses"}`;
          }
          if (key === "payrollQueue") {
            targetUrl = "/hr/payroll";
          }
          if (key === "chatMessages" && count.items) {
            chatItems = count.items;
          }
          if ((key === "performanceAppraisalUpdates" || key === "performanceReviews") && count.performance_items) {
            performanceItems = count.performance_items;
          }
          // Dynamic routing for announcements
          if (key === "unreadAnnouncements") {
            targetUrl = "/announcements";
          }
          // Dynamic routing for IT guides
          if (key === "unreadITGuides") {
            if (displayCount === 1 && count.latest_id) {
              targetUrl = `/my/it/${count.latest_id}`;
            } else {
              targetUrl = "/my/it";
            }
          }
        } else {
          displayCount = count as number;
        }

        acc[key] = {
          count: displayCount,
          label,
          url: targetUrl,
          items: chatItems,
          performanceItems,
          recruitmentItems: typeof count === "object" && count !== null ? count.recruitment_items ?? count.payroll_items : undefined,
          taskItems: typeof count === "object" && count !== null ? count.task_items : undefined,
          paymentItems: typeof count === "object" && count !== null ? count.payment_items : undefined,
        };
      }
      return acc;
    },
    {} as Record<string, { count: number; label: string; url: string; items?: { conversation_id: string; sender_name: string; count: number }[]; performanceItems?: { id: number | string; title: string; body: string; count: number; url: string }[]; recruitmentItems?: { id: string; title: string; body: string; count: number; url: string }[]; taskItems?: { task_id: string; title: string; body: string; count: number; view: "assigned_to_me" | "assigned_by_me" }[]; paymentItems?: { id: string; title: string; message: string; count: number; url: string }[] }>,
  );

  const totalNotifications =
    Object.values(visibleNotifications).reduce(
      (sum, item) => sum + item.count,
      0,
    ) + todayBirthdays.length + todayAnniversaries.length;

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const badgeNavigator = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };

    if (!user) {
      void badgeNavigator.clearAppBadge?.().catch(() => undefined);
      return;
    }
    if (!notifications) return;

    // Keep the app icon aligned with the notification bell, excluding birthday
    // and work-anniversary cards that are not unread notifications.
    const unreadCount = Math.max(
      0,
      totalNotifications - todayBirthdays.length - todayAnniversaries.length,
    );
    if (unreadCount > 0) {
      void badgeNavigator.setAppBadge?.(unreadCount).catch(() => undefined);
    } else {
      void badgeNavigator.clearAppBadge?.().catch(() => undefined);
    }
  }, [notifications, todayAnniversaries.length, todayBirthdays.length, totalNotifications, user]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80 border-b px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <SidebarTrigger className="-ml-1 shrink-0" />
        <Separator
          orientation="vertical"
          className="mr-1 shrink-0 data-[orientation=vertical]:h-4"
        />
        <HeaderBreadcrumbs navItems={allNavItems} />
      </div>

      <div className="flex shrink-0 items-center justify-end pr-2 sm:pr-4">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-5">
            {/* Clock In Widget */}
            {!user?.is_department_account && <ClockInWidget />}
            {/* Popover Notifications */}
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center p-1.5 rounded-md bg-primary cursor-pointer">
                <Popover>
                  <PopoverTrigger asChild>
                    <button className="bg-primary cursor-pointer hover:bg-primary/80 relative flex items-center justify-center -m-1.5 p-1.5 rounded-md">
                      <BellIcon className="h-4 w-4 text-primary-foreground" />
                      {totalNotifications > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-3 w-3 items-center justify-center rounded-full bg-red-500 ring-2 ring-background text-[8px] text-white font-bold">
                          {totalNotifications}
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-[360px] sm:w-[380px] p-0">
                    <div className="flex items-center justify-between border-b px-4 py-3 bg-muted/50">
                      <span className="text-sm font-bold">Notifications</span>
                      {totalNotifications > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAll}
                          disabled={isClearing}
                          className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {isClearing ? "Clearing..." : "Clear all"}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col max-h-100 overflow-y-auto">
                      {/* Birthday Notifications */}
                      {todayBirthdays.map((bday) => (
                        <div
                          key={bday.id}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 border-b last:border-0 transition-colors bg-pink-50/30 dark:bg-pink-950/10"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-100 text-pink-600 dark:bg-pink-900/40 dark:text-pink-400">
                            <Gift className="h-4 w-4" />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <p className="text-sm font-semibold truncate">
                              It&apos;s {bday.firstName}&apos;s birthday! 🎂
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-tight">
                              Don&apos;t forget to wish them well today.
                            </p>
                          </div>
                        </div>
                      ))}

                      {/* Anniversary Notifications */}
                      {todayAnniversaries.map((anniv) => (
                        <div
                          key={anniv.id}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 border-b last:border-0 transition-colors bg-amber-50/30 dark:bg-amber-950/10"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400">
                            <Trophy className="h-4 w-4" />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <p className="text-sm font-semibold truncate">
                              Work Anniversary: {anniv.firstName}! 🏆
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-tight">
                              Celebrate their career milestone today.
                            </p>
                          </div>
                        </div>
                      ))}

                      {totalNotifications === 0 ? (
                        <div className="p-10 text-sm text-muted-foreground text-center">
                          <BellIcon className="h-10 w-10 mx-auto mb-3 opacity-20" />
                          <p>No new notifications</p>
                        </div>
                      ) : (
                        Object.entries(visibleNotifications).map(
                          ([key, data]) => {
                            if (data.paymentItems?.length) return data.paymentItems.map(payment => <Link key={`payment-${payment.id}`} href={payment.url} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 border-b last:border-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{payment.title}</p><p className="line-clamp-2 text-xs text-muted-foreground">{payment.message}</p></div><span className="shrink-0 rounded-full bg-red-100 px-2 text-[10px] font-bold text-red-600">{payment.count}</span></Link>);
                            if (key === "paymentLinkAttention") return <Link key={key} href="/accounts/payment-links?status=needs_attention" className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 border-b"><span className="text-sm">Payments needing Accounts attention</span><span className="text-xs font-semibold">{data.count}</span></Link>;
                            if ((key === "recruitmentUpdates" || key === "payrollComments") && data.recruitmentItems?.length) {
                              return data.recruitmentItems.map(item => <Link key={`recruitment-${item.id}`} href={item.url} className="flex items-center justify-between gap-3 border-b px-4 py-3 hover:bg-muted/50 last:border-0">
                                <div className="min-w-0"><p className="text-sm font-medium">{item.title}</p><p className="line-clamp-2 text-xs text-muted-foreground">{item.body}</p></div>
                                {item.count > 1 && <span className="shrink-0 text-xs font-semibold tabular-nums">{item.count}</span>}
                              </Link>);
                            }
                            if (key === "taskUpdates" && data.taskItems?.length) {
                              return data.taskItems.map(task => <Link key={`task-${task.task_id}`} href={`/my/task-tracker?view=${task.view}&task=${encodeURIComponent(task.task_id)}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 border-b last:border-0">
                                <div className="min-w-0"><p className="truncate text-sm font-medium">{task.title}</p><p className="line-clamp-2 text-xs text-muted-foreground">{task.body}</p></div>
                                <span className="shrink-0 rounded-full bg-red-100 px-2 text-[10px] font-bold text-red-600">{task.count}</span>
                              </Link>);
                            }
                            if ((key === "performanceAppraisalUpdates" || key === "performanceReviews") && data.performanceItems?.length) {
                              return data.performanceItems.map(item => <Link key={`performance-${key}-${item.id}`} href={item.url} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 border-b last:border-0">
                                <div className="min-w-0"><p className="truncate text-sm font-medium">{item.title}</p><p className="line-clamp-2 text-xs text-muted-foreground">{item.body}</p></div>
                                <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600">{item.count}</span>
                              </Link>);
                            }
                            if (key === "chatMessages" && data.items && data.items.length > 0) {
                              return data.items.map((chatItem) => (
                                <Link
                                  key={`chat-${chatItem.conversation_id}`}
                                  href={`/chat?conversationId=${chatItem.conversation_id}`}
                                  className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 border-b last:border-0 transition-colors"
                                >
                                  <div className="flex flex-col min-w-0 pr-2">
                                    <span className="text-sm font-medium truncate">
                                      You have {chatItem.count} unread message{chatItem.count > 1 ? "s" : ""} from {chatItem.sender_name}
                                    </span>
                                  </div>
                                  <span className="flex h-5 items-center justify-center rounded-full bg-red-100 px-2 text-[10px] font-bold text-red-600 shrink-0">
                                    {chatItem.count}
                                  </span>
                                </Link>
                              ));
                            }

                            return (
                              <Link
                                key={key}
                                href={data.url}
                                className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 border-b last:border-0 transition-colors"
                              >
                                <span className="text-sm font-medium">
                                  {data.label}
                                </span>
                                <span className="flex h-5 items-center justify-center rounded-full bg-red-100 px-2 text-[10px] font-bold text-red-600">
                                  {data.count}
                                </span>
                              </Link>
                            );
                          },
                        )
                      )}
                    </div>
                    <div className="p-2.5 border-t bg-muted/20">
                      <PushNotificationSettings compact />
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div>
              <ThemeSwitcher />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
