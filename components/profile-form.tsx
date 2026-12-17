"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { updateProfile } from "@/app/(admin)/my/profile/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Briefcase,
  CalendarIcon,
  Loader2,
  Lock,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { getRoleLabel, User } from "@/types/user-types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { formatEmployeeDuration } from "@/lib/utils/employee-duration";
import { format } from "date-fns";
import { getStaffProfileCompleteness } from "@/lib/utils/staff-profile-completeness";

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  personal_email: z
    .string()
    .email("Invalid email address")
    .nullable()
    .optional()
    .or(z.literal("")),
  staff_id: z.string().nullable().optional(),
  tax_id: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  mobile_phone: z.string().nullable().optional(),
  dob: z.string().nullable().optional(),
  date_joined: z.string().nullable().optional(),
  contract_type: z
    .enum(["full_time", "part_time", "contract", "nysc", "intern"])
    .nullable()
    .optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

interface ProfileFormProps {
  user: User;
}

const CONTRACT_LABELS: Record<string, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  nysc: "NYSC",
  intern: "Intern",
};

const CONFIRMATION_LABELS: Record<string, string> = {
  on_probation: "On Probation",
  confirmed: "Confirmed",
  extended: "Extended",
};

function formatDisplayDate(value?: string | null) {
  if (!value) return null;
  const parsed = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : format(parsed, "d MMM yyyy");
}

function ReadOnlyDetail({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

export function ProfileForm({ user }: ProfileFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const normalizeDateValue = (value: string | null | undefined) => {
    if (!value) return null;

    const trimmed = value.trim();
    if (!trimmed) return null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return format(parsed, "yyyy-MM-dd");
    }

    const prefixMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}/);
    return prefixMatch ? prefixMatch[0] : null;
  };

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name,
      email: user.email,
      personal_email: user.personal_email || "",
      staff_id: user.staff_id || null,
      tax_id: user.tax_id || null,
      phone: user.phone || null,
      mobile_phone: user.mobile_phone || null,
      dob: normalizeDateValue(user.dob),
      date_joined: normalizeDateValue(user.date_joined),
      contract_type: user.contract_type || null,
    },
  });

  const parseLocalDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return undefined;
    const parts = dateStr.split("-").map(Number);
    if (parts.length !== 3) return undefined;
    const [year, month, day] = parts;
    return new Date(year, month - 1, day);
  };

  function onSubmit(values: ProfileFormValues) {
    startTransition(async () => {
      try {
        const payload = {
          name: values.name,
          personal_email: values.personal_email?.trim() || null,
          staff_id: values.staff_id || null,
          tax_id: values.tax_id || null,
          phone: values.phone || null,
          mobile_phone: values.mobile_phone || null,
          dob: values.dob || null,
          date_joined: values.date_joined || null,
        };
        const result = await updateProfile(payload);
        if (result?.error) {
          toast.error(result.error);
        } else {
          toast.success("Profile updated successfully");
          form.reset(values);
          router.refresh();
        }
      } catch {
        toast.error("Something went wrong");
      }
    });
  }

  const watchedValues = form.watch();
  const liveCompleteness = getStaffProfileCompleteness({
    image_url: user.image_url,
    staff_id: watchedValues.staff_id,
    phone: watchedValues.phone,
    mobile_phone: watchedValues.mobile_phone,
    tax_id: watchedValues.tax_id,
    is_department_account: user.is_department_account,
    role: user.role,
    roles: user.roles,
    secondary_roles: user.secondary_roles,
    department: user.department,
  });

  const renderFieldStatusBadge = (
    key: "phone" | "mobile_phone" | "staff_id" | "tax_id",
  ) => {
    const check = liveCompleteness.checksByKey[key];
    if (check.ok || !check.issue) return null;
    return (
      <Badge
        variant="outline"
        className="ml-2 border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-medium text-amber-800 dark:text-amber-300"
      >
        {check.issue.reason === "invalid_format"
          ? "Use ASP0123 format"
          : "Missing"}
      </Badge>
    );
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Section 1: Personal & Contact */}
        <section className="space-y-4 rounded-xl border bg-muted/15 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <UserIcon className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Personal &amp; Contact</h3>
              <p className="text-xs text-muted-foreground">
                Your name, phone numbers, and date of birth.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <span>Work Email</span>
                    <Lock className="h-3 w-3 text-muted-foreground" />
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      {...field}
                      disabled
                      className="bg-muted/50"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="personal_email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Personal Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="you@example.com"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormDescription>
                    Used for offboarding and clearance documents.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Work Phone Number
                    {renderFieldStatusBadge("phone")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="+234 800 000 0000"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mobile_phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Personal / Mobile Phone
                    {renderFieldStatusBadge("mobile_phone")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="+234 800 000 0000"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="dob"
              render={({ field }) => (
                <FormItem className="flex flex-col sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
                  <FormLabel>Date of Birth</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground",
                          )}
                        >
                          {field.value ? (
                            format(parseLocalDate(field.value)!, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        captionLayout="dropdown"
                        startMonth={new Date(1900, 0)}
                        endMonth={new Date(new Date().getFullYear() + 1, 11)}
                        selected={
                          field.value ? parseLocalDate(field.value) : undefined
                        }
                        onSelect={(date) =>
                          field.onChange(
                            date ? format(date, "yyyy-MM-dd") : null,
                          )
                        }
                        disabled={(date) =>
                          date > new Date() || date < new Date("1900-01-01")
                        }
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Section 2: Employment & Tax Identifiers */}
        <section className="space-y-4 rounded-xl border bg-muted/15 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Briefcase className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">
                Employment &amp; Tax Identifiers
              </h3>
              <p className="text-xs text-muted-foreground">
                Staff ID, Tax ID, and start date on record.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="staff_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Staff ID
                    {renderFieldStatusBadge("staff_id")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="ASP0123"
                      {...field}
                      value={field.value || ""}
                      className="font-mono"
                    />
                  </FormControl>
                  <FormDescription>
                    Format: ASP followed by 4 digits (e.g., ASP0123).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tax_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    Tax ID / TIN
                    {renderFieldStatusBadge("tax_id")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="TIN-12345"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date_joined"
              render={({ field }) => (
                <FormItem className="flex flex-col sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
                  <FormLabel>Date Joined</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground",
                          )}
                        >
                          {field.value ? (
                            format(parseLocalDate(field.value)!, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        captionLayout="dropdown"
                        startMonth={new Date(2010, 0)}
                        endMonth={new Date(new Date().getFullYear() + 1, 11)}
                        selected={
                          field.value ? parseLocalDate(field.value) : undefined
                        }
                        onSelect={(date) =>
                          field.onChange(
                            date ? format(date, "yyyy-MM-dd") : null,
                          )
                        }
                        disabled={(date) =>
                          date > new Date("2100-01-01") ||
                          date < new Date("1900-01-01")
                        }
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Section 3: Read-only HR & System Summary */}
        <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">HR &amp; System Record</h3>
              <p className="text-xs text-muted-foreground">
                Managed by Human Resources and System Administration.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <ReadOnlyDetail
              label="Primary Role"
              value={getRoleLabel(user.role, {
                isSupervisor: user.is_supervisor,
              })}
            />
            {user.secondary_roles && user.secondary_roles.length > 0 && (
              <ReadOnlyDetail
                label="Additional Roles"
                value={
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {user.secondary_roles.map((r) => (
                      <Badge key={r} variant="outline" className="text-[11px]">
                        {getRoleLabel(r)}
                      </Badge>
                    ))}
                  </div>
                }
              />
            )}
            <ReadOnlyDetail
              label="Department"
              value={user.department || "Not assigned"}
            />
            <ReadOnlyDetail
              label="Tenure"
              value={formatEmployeeDuration(
                user.date_joined,
                user.is_active ? "Active" : "Inactive",
                user.exit_date,
              )}
            />
            <ReadOnlyDetail
              label="Contract Type"
              value={
                user.contract_type
                  ? CONTRACT_LABELS[user.contract_type] || user.contract_type
                  : "Not specified"
              }
            />
            {(user.contract_start_date || user.contract_end_date) && (
              <ReadOnlyDetail
                label="Contract Period"
                value={`${formatDisplayDate(user.contract_start_date) || "—"} – ${formatDisplayDate(user.contract_end_date) || "Present"}`}
              />
            )}
            {user.contract_type === "nysc" && (
              <ReadOnlyDetail
                label="NYSC CDS Day"
                value={
                  user.cds_day
                    ? `${user.cds_day[0].toUpperCase()}${user.cds_day.slice(1)}`
                    : "Not set"
                }
              />
            )}
            <ReadOnlyDetail
              label="Confirmation"
              value={
                user.confirmation_status
                  ? `${CONFIRMATION_LABELS[user.confirmation_status] || user.confirmation_status}${user.confirmed_at ? ` (${formatDisplayDate(user.confirmed_at)})` : ""}`
                  : "Not recorded"
              }
            />
            <ReadOnlyDetail
              label="Leave Allowance"
              value={
                typeof user.leave_allowance === "number"
                  ? `${user.leave_allowance} days`
                  : "Standard"
              }
            />
            <ReadOnlyDetail
              label="Gross Pay"
              value={
                <span className="tabular-nums">
                  {user.gross_pay || "N/A"}
                </span>
              }
            />
            <ReadOnlyDetail
              label="Supervisor"
              value={user.is_supervisor ? "Yes" : "No"}
            />
            <ReadOnlyDetail
              label="Portal Account Since"
              value={formatDisplayDate(user.created_at) || "—"}
            />
            <ReadOnlyDetail
              label="Account Status"
              value={
                <Badge
                  variant="outline"
                  className={
                    user.is_active
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "text-muted-foreground"
                  }
                >
                  {user.is_active ? "Active" : "Inactive"}
                </Badge>
              }
            />
          </dl>
        </section>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            {form.formState.isDirty
              ? "You have unsaved changes."
              : "All changes saved."}
          </p>
          <div className="flex items-center gap-2">
            {form.formState.isDirty && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={() => form.reset()}
              >
                Discard
              </Button>
            )}
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
