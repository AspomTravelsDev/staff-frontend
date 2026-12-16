"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { assetTypes } from "@/lib/equipment-form";
import {
  InventoryItem,
  InventoryItemPayload,
  getInventory,
} from "@/lib/api/inventory";
import {
  EMPTY_GADGET_CHECKLIST,
  GadgetChecklistFields,
} from "@/components/inventory/gadget-checklist-fields";
import type { Employee } from "@/lib/api/employees";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Wrench } from "lucide-react";

const CUSTOM_ASSET_TYPE_VALUE = "__custom__";
const STANDARD_ASSET_TYPE_SET = new Set<string>(assetTypes);

const formSchema = z
  .object({
    name: z.string().min(1, "Device model is required"),
    category: z.enum(["Laptop", "Phone", "Gadget", "Other"]),
    serialNumber: z.string(),
    assetTypeChoice: z.string().min(1, "Asset type is required"),
    customAssetType: z.string().optional(),
    parentAssetId: z.string().optional(),
    status: z.enum(["Storage", "Assigned", "Repairs"]),
    conditionRating: z.enum(["Excellent", "Good", "Fair", "Poor", "Broken"]),
    conditionDetails: z.string().optional(),
    defaultChecklist: z.object({
      screen: z.string().min(1, "Enter a value or N/A"),
      charger: z.string().min(1, "Enter a value or N/A"),
      buttons: z.string().min(1, "Enter a value or N/A"),
      battery: z.string().min(1, "Enter a value or N/A"),
      ports: z.string().min(1, "Enter a value or N/A"),
      cameraMic: z.string().min(1, "Enter a value or N/A"),
      overall: z.string().min(1, "Enter a value or N/A"),
    }),
    notes: z.string().optional(),
    assignedTo: z.string().optional(),
    technicianDetails: z
      .object({
        name: z.string().optional(),
        phone: z.string().optional(),
        address: z.string().optional(),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.assetTypeChoice === CUSTOM_ASSET_TYPE_VALUE) {
      const trimmed = (data.customAssetType || "").trim();
      if (!trimmed) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a custom asset type",
          path: ["customAssetType"],
        });
      } else if (trimmed.length > 60) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Custom asset type must be 60 characters or less",
          path: ["customAssetType"],
        });
      }
    }

    if (data.status === "Repairs") {
      if (
        !data.technicianDetails?.name ||
        data.technicianDetails.name.trim() === ""
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Technician or workshop name is required",
          path: ["technicianDetails", "name"],
        });
      }
    }
  });

type FormValues = z.infer<typeof formSchema>;

interface ManageInventoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: InventoryItem | null;
  onSubmit: (data: InventoryItemPayload) => Promise<void>;
  employees: Employee[];
  items?: InventoryItem[];
  isLoadingEmployees?: boolean;
}

function deriveAssetTypeFields(item?: InventoryItem | null) {
  const resolved =
    item?.assetType ||
    (item?.category === "Laptop" || item?.category === "Phone"
      ? item.category
      : item
        ? "Other"
        : "Laptop");

  if (STANDARD_ASSET_TYPE_SET.has(resolved)) {
    return { assetTypeChoice: resolved, customAssetType: "" };
  }
  return {
    assetTypeChoice: CUSTOM_ASSET_TYPE_VALUE,
    customAssetType: resolved,
  };
}

export function ManageInventoryDialog({
  open,
  onOpenChange,
  initialData,
  onSubmit,
  items = [],
}: ManageInventoryDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [parentOptions, setParentOptions] = useState<InventoryItem[]>(items);

  const isEditing = !!initialData;
  const initialTypeFields = deriveAssetTypeFields(initialData);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: initialData?.name || "",
      category: initialData?.category || "Laptop",
      assetTypeChoice: initialTypeFields.assetTypeChoice,
      customAssetType: initialTypeFields.customAssetType,
      parentAssetId: initialData?.parentAssetId || "",
      serialNumber: initialData?.serialNumber || "",
      status: initialData?.status || "Storage",
      conditionRating: initialData?.conditionRating || "Good",
      conditionDetails: initialData?.conditionDetails || "",
      defaultChecklist: {
        ...EMPTY_GADGET_CHECKLIST,
        ...initialData?.defaultChecklist,
      },
      notes: "",
      assignedTo: initialData?.assignedTo || "",
      technicianDetails: {
        name: initialData?.technicianDetails?.name || "",
        phone: initialData?.technicianDetails?.phone || "",
        address: initialData?.technicianDetails?.address || "",
      },
    },
  });

  useEffect(() => {
    const typeFields = deriveAssetTypeFields(initialData);
    if (isEditing && initialData) {
      form.reset({
        name: initialData.name || "",
        category: initialData.category || "Laptop",
        assetTypeChoice: typeFields.assetTypeChoice,
        customAssetType: typeFields.customAssetType,
        parentAssetId: initialData.parentAssetId || "",
        serialNumber: initialData.serialNumber || "",
        status: initialData.status || "Storage",
        conditionRating: initialData.conditionRating || "Good",
        conditionDetails: initialData.conditionDetails || "",
        defaultChecklist: {
          ...EMPTY_GADGET_CHECKLIST,
          ...initialData.defaultChecklist,
        },
        notes: "",
        assignedTo: initialData.assignedTo || "",
        technicianDetails: {
          name: initialData.technicianDetails?.name || "",
          phone: initialData.technicianDetails?.phone || "",
          address: initialData.technicianDetails?.address || "",
        },
      });
    } else {
      form.reset({
        name: "",
        category: "Laptop",
        assetTypeChoice: "Laptop",
        customAssetType: "",
        parentAssetId: "",
        serialNumber: "",
        status: "Storage",
        conditionRating: "Good",
        conditionDetails: "",
        defaultChecklist: { ...EMPTY_GADGET_CHECKLIST },
        notes: "",
        assignedTo: "",
        technicianDetails: {
          name: "",
          phone: "",
          address: "",
        },
      });
    }
  }, [isEditing, initialData, form]);

  const selectedStatus = form.watch("status");
  const selectedTypeChoice = form.watch("assetTypeChoice");
  const isCustomType = selectedTypeChoice === CUSTOM_ASSET_TYPE_VALUE;
  const isAccessoryType = ["Laptop charger", "Phone charger", "SIM card"].includes(
    selectedTypeChoice,
  );
  const isAssignedEdit = isEditing && initialData?.status === "Assigned";

  useEffect(() => {
    if (!open || !isAccessoryType) return;
    let cancelled = false;
    async function loadParents() {
      try {
        const parents: InventoryItem[] = [];
        let page = 1;
        let pages = 1;
        do {
          const result = await getInventory({
            category:
              selectedTypeChoice === "Laptop charger" ? "Laptop" : "Phone",
            limit: 100,
            page,
          });
          parents.push(...result.items);
          pages = result.pagination.total_pages;
          page++;
        } while (page <= pages && !cancelled);
        if (!cancelled) setParentOptions(parents);
      } catch {
        /* Existing loaded choices remain available; server validates the link. */
      }
    }
    loadParents();
    return () => {
      cancelled = true;
    };
  }, [open, isAccessoryType, selectedTypeChoice]);

  const handleSubmit = async (values: FormValues) => {
    setIsSubmitting(true);
    try {
      const resolvedAssetType =
        values.assetTypeChoice === CUSTOM_ASSET_TYPE_VALUE
          ? (values.customAssetType || "").trim()
          : values.assetTypeChoice;

      const cleanPayload: InventoryItemPayload = {
        name: values.name.trim(),
        category: values.category,
        serialNumber: values.serialNumber.trim(),
        assetType: resolvedAssetType,
        parentAssetId: values.parentAssetId,
        status: values.status,
        conditionRating: values.conditionRating,
        conditionDetails: values.conditionDetails,
        defaultChecklist: values.defaultChecklist,
        notes: values.notes,
      };
      if (values.status === "Repairs") {
        cleanPayload.technicianDetails = {
          name: values.technicianDetails?.name || "",
          phone: values.technicianDetails?.phone || "",
          address: values.technicianDetails?.address || "",
        };
      }
      await onSubmit(cleanPayload);
      onOpenChange(false);
      form.reset();
    } catch (error) {
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>
            {isEditing ? "Edit Asset" : "Add New Asset"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update device tracking, condition, and baseline checklist details."
              : "Register a new equipment item into IT inventory."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Section 1: Asset Identity */}
              <section className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Asset Identity</h3>
                  <p className="text-xs text-muted-foreground">
                    Model, type classification, and serial tracking.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Device Model</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. MacBook Pro M3, HP 250 G8" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="assetTypeChoice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Asset Type</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue("parentAssetId", "");
                            if (value !== CUSTOM_ASSET_TYPE_VALUE) {
                              form.setValue("customAssetType", "");
                              form.setValue(
                                "category",
                                value === "Laptop"
                                  ? "Laptop"
                                  : value === "Phone"
                                    ? "Phone"
                                    : "Other",
                              );
                            } else {
                              form.setValue("category", "Gadget");
                            }
                          }}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select asset type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {assetTypes.map((type) => (
                              <SelectItem key={type} value={type}>
                                {type}
                              </SelectItem>
                            ))}
                            <SelectItem value={CUSTOM_ASSET_TYPE_VALUE}>
                              Custom…
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="category"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Category</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Laptop">Laptop</SelectItem>
                            <SelectItem value="Phone">Phone</SelectItem>
                            <SelectItem value="Gadget">Gadget</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {isCustomType && (
                  <FormField
                    control={form.control}
                    name="customAssetType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Custom Asset Type</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Monitor, Router, Headset, Printer"
                            maxLength={60}
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          Enter a label for this equipment type (up to 60 characters).
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                {isAccessoryType && (
                  <FormField
                    control={form.control}
                    name="parentAssetId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Linked Device (optional)</FormLabel>
                        <Select
                          value={field.value || "none"}
                          onValueChange={(value) =>
                            field.onChange(value === "none" ? "" : value)
                          }
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Choose matching device" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none">
                              No linked device
                            </SelectItem>
                            {parentOptions
                              .filter(
                                (item) =>
                                  item.id !== initialData?.id &&
                                  (item.assetType || item.category) ===
                                    (selectedTypeChoice === "Laptop charger"
                                      ? "Laptop"
                                      : "Phone"),
                              )
                              .map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.name} ·{" "}
                                  {item.serialNumber || item.assetTag}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="serialNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Serial Number (optional)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Leave blank if none; an asset reference is generated automatically"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>

              <Separator />

              {/* Section 2: Status & Condition */}
              <section className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Status & Condition</h3>
                  <p className="text-xs text-muted-foreground">
                    Current availability and physical state.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Storage">In Storage</SelectItem>
                            {isAssignedEdit && (
                              <SelectItem value="Assigned">
                                Assigned to Staff
                              </SelectItem>
                            )}
                            <SelectItem value="Repairs">
                              Out for Repairs
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="conditionRating"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Condition Rating</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={isAssignedEdit}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Select condition" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Excellent">Excellent</SelectItem>
                            <SelectItem value="Good">Good</SelectItem>
                            <SelectItem value="Fair">Fair</SelectItem>
                            <SelectItem value="Poor">Poor</SelectItem>
                            <SelectItem value="Broken">Broken</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="conditionDetails"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Condition Details</FormLabel>
                      <FormControl>
                        <Input
                          disabled={isAssignedEdit}
                          placeholder="e.g. Minor scuffs on lid, battery healthy"
                          {...field}
                        />
                      </FormControl>
                      {isAssignedEdit && (
                        <FormDescription>
                          Use &quot;Update Condition&quot; from the asset menu to
                          propose condition changes so staff can confirm.
                        </FormDescription>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {selectedStatus === "Assigned" && isEditing && (
                  <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                    Custody is managed via the assignment acknowledgement flow.
                    Use &quot;Assign to Staff&quot; from the actions menu to
                    start a new assignment, or move this device to Storage /
                    Repairs here.
                  </p>
                )}

                {selectedStatus === "Repairs" && (
                  <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                      <Wrench className="h-4 w-4" />
                      <span>Technician Details</span>
                    </div>
                    <FormField
                      control={form.control}
                      name="technicianDetails.name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Workshop Name / Provider</FormLabel>
                          <FormControl>
                            <Input placeholder="Tech Fix Lab" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="technicianDetails.phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Contact Phone</FormLabel>
                            <FormControl>
                              <Input placeholder="0801234..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="technicianDetails.address"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Address</FormLabel>
                            <FormControl>
                              <Input placeholder="12 Repair Rd..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                )}
              </section>

              <Separator />

              {/* Section 3: Baseline Feature Checklist */}
              <GadgetChecklistFields
                name="defaultChecklist"
                title="Device Feature Checklist"
                description="Record the device baseline when it enters inventory. These details prefill Admin/IT checks during assignment."
              />

              {/* Section 4: Notes */}
              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>History / Audit Notes</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={2}
                        placeholder="Optional reason for this change or inspection notes..."
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className="border-t bg-muted/20 px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isEditing ? "Save Changes" : "Create Asset"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
