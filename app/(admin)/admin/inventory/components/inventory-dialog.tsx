"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { assetTypes } from "@/lib/equipment-form";
import { InventoryItem, InventoryItemPayload, getInventory } from "@/lib/api/inventory";
import { EMPTY_GADGET_CHECKLIST, GadgetChecklistFields } from "@/components/inventory/gadget-checklist-fields";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const formSchema = z
  .object({
    name: z.string().min(1, "Device name is required"),
    category: z.enum(["Laptop", "Phone", "Gadget", "Other"]),
    serialNumber: z.string(),
    assetType: z.enum(assetTypes),
    parentAssetId: z.string().optional(),
    status: z.enum(["Storage", "Assigned", "Repairs"]),
    conditionRating: z.enum(["Excellent", "Good", "Fair", "Poor", "Broken"]),
    conditionDetails: z.string().optional(),
    defaultChecklist: z.object({
      screen: z.string().min(1, "Enter a value or N/A"), charger: z.string().min(1, "Enter a value or N/A"), buttons: z.string().min(1, "Enter a value or N/A"),
      battery: z.string().min(1, "Enter a value or N/A"), ports: z.string().min(1, "Enter a value or N/A"), cameraMic: z.string().min(1, "Enter a value or N/A"), overall: z.string().min(1, "Enter a value or N/A"),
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
    if (data.status === "Repairs") {
      if (
        !data.technicianDetails?.name ||
        data.technicianDetails.name.trim() === ""
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Technician name is required",
          path: ["technicianDetails", "name"],
        });
      }
    }
  });

type FormValues = z.infer<typeof formSchema>;

import type { Employee } from "@/lib/api/employees";

interface ManageInventoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: InventoryItem | null;
  onSubmit: (data: InventoryItemPayload) => Promise<void>;
  employees: Employee[];
  items?: InventoryItem[];
  isLoadingEmployees?: boolean;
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

  // employeesData and isLoadingEmployees will be passed as props
  const isEditing = !!initialData;

  // Removed client-side fetchUsers effect. Employees data will be provided by parent.

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: initialData?.name || "",
      category: initialData?.category || "Laptop",
      assetType: initialData?.assetType || (initialData?.category === "Phone" ? "Phone" : "Laptop"),
      parentAssetId: initialData?.parentAssetId || "",
      serialNumber: initialData?.serialNumber || "",
      status: initialData?.status || "Storage",
      conditionRating: initialData?.conditionRating || "Good",
      conditionDetails: initialData?.conditionDetails || "",
      defaultChecklist: { ...EMPTY_GADGET_CHECKLIST, ...initialData?.defaultChecklist },
      notes: "",
      assignedTo: initialData?.assignedTo || "",
      technicianDetails: {
        name: initialData?.technicianDetails?.name || "",
        phone: initialData?.technicianDetails?.phone || "",
        address: initialData?.technicianDetails?.address || "",
      },
    },
  });

  // Reset form values when initialData changes (e.g. editing a different item)
  useEffect(() => {
    if (isEditing && initialData) {
      form.reset({
        name: initialData.name || "",
        category: initialData.category || "Laptop",
        assetType: initialData.assetType || (initialData.category === "Laptop" || initialData.category === "Phone" ? initialData.category : "Other"),
        parentAssetId: initialData.parentAssetId || "",
        serialNumber: initialData.serialNumber || "",
        status: initialData.status || "Storage",
        conditionRating: initialData.conditionRating || "Good",
        conditionDetails: initialData.conditionDetails || "",
        defaultChecklist: { ...EMPTY_GADGET_CHECKLIST, ...initialData.defaultChecklist },
        notes: "",
        assignedTo: initialData.assignedTo || "",
        technicianDetails: {
          name: initialData.technicianDetails?.name || "",
          phone: initialData.technicianDetails?.phone || "",
          address: initialData.technicianDetails?.address || "",
        },
      });
    }
    if (!isEditing) {
      form.reset({
        name: "",
        category: "Laptop",
        assetType: "Laptop",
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

  const selectedType = form.watch("assetType");
  useEffect(() => {
    if (!open || !["Laptop charger", "Phone charger", "SIM card"].includes(selectedType)) return;
    let cancelled = false;
    async function loadParents() {
      try {
        const parents: InventoryItem[] = [];
        let page = 1;
        let pages = 1;
        do {
          const result = await getInventory({ category: selectedType === "Laptop charger" ? "Laptop" : "Phone", limit: 100, page });
          parents.push(...result.items);
          pages = result.pagination.total_pages;
          page++;
        } while (page <= pages && !cancelled);
        if (!cancelled) setParentOptions(parents);
      } catch { /* Existing loaded choices remain available; server validates the link. */ }
    }
    loadParents();
    return () => { cancelled = true; };
  }, [open, selectedType]);

  const handleSubmit = async (values: FormValues) => {
    setIsSubmitting(true);
    try {
      const cleanPayload: InventoryItemPayload = {
        name: values.name,
        category: values.category,
        serialNumber: values.serialNumber,
        assetType: values.assetType,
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
      <DialogContent className="sm:max-w-125 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Asset" : "Add New Asset"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update device tracking details."
              : "Register a new device into the IT inventory."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Device Model</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. MacBook Pro M3" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField control={form.control} name="assetType" render={({ field }) => <FormItem><FormLabel>Asset type</FormLabel><Select value={field.value} onValueChange={(value) => { field.onChange(value); form.setValue("parentAssetId", ""); form.setValue("category", value === "Laptop" ? "Laptop" : value === "Phone" ? "Phone" : "Other"); }}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{assetTypes.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
            {["Laptop charger", "Phone charger", "SIM card"].includes(form.watch("assetType")) && <FormField control={form.control} name="parentAssetId" render={({ field }) => <FormItem><FormLabel>Linked device (optional)</FormLabel><Select value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}><FormControl><SelectTrigger><SelectValue placeholder="Choose matching device" /></SelectTrigger></FormControl><SelectContent><SelectItem value="none">No linked device</SelectItem>{parentOptions.filter((item) => item.id !== initialData?.id && (item.assetType || item.category) === (form.watch("assetType") === "Laptop charger" ? "Laptop" : "Phone")).map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.serialNumber || item.assetTag}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Category" />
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

              <FormField
                control={form.control}
                name="serialNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Serial number (optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="Leave blank if none; asset reference is generated" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Storage">In Storage</SelectItem>
                        {isEditing && initialData?.status === "Assigned" && (
                          <SelectItem value="Assigned">
                            Assigned to Staff
                          </SelectItem>
                        )}
                        <SelectItem value="Repairs">Out for Repairs</SelectItem>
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
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isEditing && initialData?.status === "Assigned"}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Condition" />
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
                      disabled={isEditing && initialData?.status === "Assigned"}
                      placeholder="e.g. Minor scuffs on lid, battery healthy"
                      {...field}
                    />
                  </FormControl>
                  {isEditing && initialData?.status === "Assigned" && (
                    <p className="text-xs text-muted-foreground">
                      Use &quot;Update Condition&quot; from the asset menu to propose condition changes so staff can confirm.
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <GadgetChecklistFields
              name="defaultChecklist"
              title="Device Feature Checklist"
              description="Record the device baseline when it enters inventory. These details prefill Admin/IT checks during assignment."
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>History / Audit Notes</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Reason for this change or inspection notes..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {selectedStatus === "Assigned" && isEditing && (
              <p className="text-sm text-muted-foreground bg-muted/30 border border-muted p-3 rounded-md">
                Custody is managed via the assignment acknowledgement flow. Use
                &quot;Assign to Staff&quot; from the inventory actions menu to
                start a new assignment, or move this device to Storage / Repairs
                here.
              </p>
            )}

            {selectedStatus === "Repairs" && (
              <div className="space-y-3 bg-red-50/50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/40 p-3 rounded-md">
                <h4 className="font-semibold text-sm text-red-800 dark:text-red-400">
                  Technician Details
                </h4>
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
                <div className="grid grid-cols-2 gap-3">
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

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? "Saving..."
                  : isEditing
                    ? "Save Changes"
                    : "Create Asset"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
