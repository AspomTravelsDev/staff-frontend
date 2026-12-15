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
import { getStaffProfileCompleteness } from "@/lib/utils/staff-profile-completeness";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { CalendarIcon, Loader2 } from "lucide-react";
import { getRoleLabel, User } from "@/types/user-types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Schema for profile validation
const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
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

export function ProfileForm({ user }: ProfileFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const normalizeDateValue = (value: string | null | undefined) => {
    if (!value) return null;

    const trimmed = value.trim();
    if (!trimmed) return null;

    // Keep date-only strings untouched.
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }

    // Convert datetime values to a local date string for calendar prefill.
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
      staff_id: user.staff_id || null,
      tax_id: user.tax_id || null,
      phone: user.phone || null,
      mobile_phone: user.mobile_phone || null,
      dob: normalizeDateValue(user.dob),
      date_joined: normalizeDateValue(user.date_joined),
      contract_type: user.contract_type || null,
    },
  });

  // Helper to parse YYYY-MM-DD safely as local date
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
        {check.issue.reason === "invalid_format" ? "Use ASP0123 format" : "Missing"}
      </Badge>
    );
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        {/* Personal Infomation Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium border-b pb-2">
            Personal Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" {...field} disabled />
                  </FormControl>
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
                      placeholder="+1234567890"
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
                    Mobile Phone Number
                    {renderFieldStatusBadge("mobile_phone")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="+1234567890"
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
                <FormItem className="flex flex-col">
                  <FormLabel>Date of Birth</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant={"outline"}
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
        </div>

        {/* Employment Details Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium border-b pb-2">
            Employment Details
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                    />
                  </FormControl>
                  <FormDescription>
                    Expected format: ASP followed by 4 digits (e.g., ASP0123).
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
                <FormItem className="flex flex-col">
                  <FormLabel>Date Joined</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant={"outline"}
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

            <FormField
              control={form.control}
              name="contract_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contract Type</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value || undefined}
                    value={field.value || ""}
                    disabled
                  >
                    <FormControl>
                      <SelectTrigger disabled>
                        <SelectValue placeholder="Select a contract type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="full_time">Full Time</SelectItem>
                      <SelectItem value="part_time">Part Time</SelectItem>
                      <SelectItem value="contract">Contract</SelectItem>
                      <SelectItem value="nysc">NYSC</SelectItem>
                      <SelectItem value="intern">Intern</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormItem>
              <FormLabel>Gross Pay</FormLabel>
              <FormControl>
                <Input value={user.gross_pay || "N/A"} disabled />
              </FormControl>
            </FormItem>
          </div>
        </div>

        {/* System Details Section */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium border-b pb-2">System Details</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormItem>
              <FormLabel>Role</FormLabel>
              <FormControl>
                <Input
                  value={getRoleLabel(user.role, {
                    isSupervisor: user.is_supervisor,
                  })}
                  disabled
                />
              </FormControl>
            </FormItem>

            <FormItem>
              <FormLabel>Department</FormLabel>
              <FormControl>
                <Input value={user.department || "N/A"} disabled />
              </FormControl>
            </FormItem>

            <FormItem>
              <FormLabel>Supervisor Status</FormLabel>
              <FormControl>
                <Input value={user.is_supervisor ? "Yes" : "No"} disabled />
              </FormControl>
            </FormItem>

            <FormItem>
              <FormLabel>Account Status</FormLabel>
              <FormControl>
                <Input
                  value={user.is_active ? "Active" : "Inactive"}
                  disabled
                />
              </FormControl>
            </FormItem>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </div>
      </form>
    </Form>
  );
}
