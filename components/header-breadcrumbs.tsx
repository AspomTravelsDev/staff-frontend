"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { NavItem } from "@/lib/navigation";

interface HeaderBreadcrumbsProps {
  navItems: NavItem[];
}

interface Crumb {
  label: string;
  href?: string;
}

/**
 * Top-level route segments that do NOT have their own index page.tsx.
 * Rendered as non-clickable section labels so breadcrumbs never 404.
 */
const NON_ROUTABLE_PREFIXES = new Set([
  "hr",
  "admin",
  "it",
  "social-media",
  "operations",
  "performance",
  "birth-services",
  "my",
]);

/**
 * Friendly labels for common route segments & acronyms.
 */
const SEGMENT_LABELS: Record<string, string> = {
  hr: "HR",
  it: "IT",
  crm: "CRM",
  kpis: "KPIs",
  admin: "Admin",
  accounts: "Accounts",
  visa: "Visa",
  compliance: "Compliance",
  operations: "Office Operations",
  performance: "Performance",
  "social-media": "Social Media",
  "birth-services": "Birth Services",
  "it-desk": "IT Desk",
  "it-issue": "IT Issue",
  "company-inventory": "Company Inventory",
  "award-staff": "Award Staff",
  "loan-requests": "Loan Requests",
  "salary-advance-requests": "Salary Advance",
  "payment-links": "Payment Links",
  "current-rates": "Current Rates",
  "assigned-projects": "Assigned Projects",
  "attendance-requests": "Attendance Requests",
  "anonymous-comments": "Anonymous Comments",
  "training-videos": "Training Videos",
  "content-collections": "Content Collections",
  "booking-confirmation": "Booking Confirmation",
  "profile-generator": "Profile Generator",
  "information-desk": "Information Desk",
  "info-generator": "Info Generator",
  "policy-reference": "Policy Reference",
  "delegated-tasks": "Delegated Tasks",
  "officer-queue": "Officer Queue",
  "compliance-queue": "Compliance Queue",
  "task-tracker": "Task Tracker",
  "weekly-feedback": "Weekly Feedback",
  "request-staff": "Request Staff",
  new: "New",
  create: "Create",
  edit: "Edit",
  manage: "Manage",
  scan: "Scan",
  periods: "Periods",
};

const ACRONYMS = new Set(["hr", "it", "kpi", "kpis", "crm", "cv", "id", "ai", "faq", "pdf", "sop"]);

const UUID_OR_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|^\d+$/i;

function formatSegment(segment: string): string {
  const decoded = decodeURIComponent(segment);
  const lower = decoded.toLowerCase();

  if (SEGMENT_LABELS[lower]) {
    return SEGMENT_LABELS[lower];
  }

  if (UUID_OR_ID_RE.test(decoded)) {
    return "Details";
  }

  return decoded
    .split("-")
    .filter(Boolean)
    .map((word) => {
      const w = word.toLowerCase();
      if (ACRONYMS.has(w)) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function normalizePath(path: string): string {
  const trimmed = path.split("?")[0]?.split("#")[0] || "/";
  if (trimmed.length > 1 && trimmed.endsWith("/")) {
    return trimmed.slice(0, -1);
  }
  return trimmed;
}

export function HeaderBreadcrumbs({ navItems }: HeaderBreadcrumbsProps) {
  const pathname = usePathname();

  const crumbs = React.useMemo<Crumb[]>(() => {
    const cleanPath = normalizePath(pathname || "/dashboard");

    // Map known routes from navigation config -> exact sidebar title
    const navTitleByPath = new Map<string, string>();
    for (const item of navItems) {
      if (item.url && item.url !== "#") {
        navTitleByPath.set(normalizePath(item.url), item.title);
      }
      if (item.items) {
        for (const child of item.items) {
          if (child.url && child.url !== "#") {
            navTitleByPath.set(normalizePath(child.url), child.title);
          }
        }
      }
    }

    if (cleanPath === "/" || cleanPath === "/dashboard") {
      return [{ label: "Dashboard" }];
    }

    const result: Crumb[] = [{ label: "Dashboard", href: "/dashboard" }];
    const segments = cleanPath.split("/").filter(Boolean);

    // Special hierarchy: /my/awards sits under /my/profile
    if (cleanPath === "/my/awards") {
      result.push({
        label: navTitleByPath.get("/my/profile") ?? "My Profile",
        href: "/my/profile",
      });
      result.push({ label: "My Awards" });
      return result;
    }

    let currentPath = "";
    segments.forEach((segment, index) => {
      currentPath += `/${segment}`;
      const isLast = index === segments.length - 1;

      // Skip the non-routable "/my" prefix so personal routes read cleanly
      // e.g. Dashboard > My Leave, Dashboard > My Profile
      if (index === 0 && segment === "my") {
        return;
      }

      const navTitle = navTitleByPath.get(currentPath);
      const label = navTitle ?? formatSegment(segment);

      // Avoid duplicating consecutive identical labels
      if (result[result.length - 1]?.label === label) {
        return;
      }

      if (isLast) {
        result.push({ label });
        return;
      }

      // First segment without an index page -> non-clickable section label
      if (index === 0 && NON_ROUTABLE_PREFIXES.has(segment)) {
        result.push({ label });
        return;
      }

      // Intermediate "periods" segment under /performance/reviews/periods/[id] has no index page
      if (segment === "periods") {
        return;
      }

      // Dynamic ID followed by action (e.g. /admin/it-desk/[id]/edit) -> non-clickable Details
      if (UUID_OR_ID_RE.test(segment) && currentPath.startsWith("/admin/it-desk/")) {
        result.push({ label });
        return;
      }

      result.push({ label, href: currentPath });
    });

    return result;
  }, [pathname, navItems]);

  const currentCrumb = crumbs[crumbs.length - 1];
  const parentLinkCrumb = [...crumbs]
    .slice(0, -1)
    .reverse()
    .find((c) => Boolean(c.href));

  return (
    <Breadcrumb className="min-w-0">
      {/* Mobile: compact current page (with subtle back-to-parent on sm-) */}
      <BreadcrumbList className="flex-nowrap sm:hidden">
        {parentLinkCrumb?.href && (
          <>
            <BreadcrumbItem className="shrink-0">
              <BreadcrumbLink asChild>
                <Link
                  href={parentLinkCrumb.href}
                  className="max-w-[96px] truncate text-xs"
                >
                  {parentLinkCrumb.label}
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="shrink-0" />
          </>
        )}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate text-sm font-medium">
            {currentCrumb?.label ?? "Dashboard"}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>

      {/* Desktop / Tablet: full breadcrumb trail */}
      <BreadcrumbList className="hidden flex-nowrap sm:flex">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <React.Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && <BreadcrumbSeparator className="shrink-0" />}
              <BreadcrumbItem className={isLast ? "min-w-0" : "shrink-0"}>
                {isLast ? (
                  <BreadcrumbPage className="max-w-[220px] truncate font-medium lg:max-w-[320px]">
                    {crumb.label}
                  </BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink asChild>
                    <Link
                      href={crumb.href}
                      className="max-w-[160px] truncate"
                    >
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <span className="max-w-[160px] truncate text-muted-foreground/80">
                    {crumb.label}
                  </span>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
