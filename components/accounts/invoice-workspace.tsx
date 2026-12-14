"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { formatInvoiceMoney, type InvoiceCurrency } from "@/lib/utils/invoice-currency";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { getClients } from "@/lib/api/crm";
import { createInvoice, updateInvoice, sendInvoiceEmail, type Invoice, type InvoiceItem } from "@/lib/api/invoices";
import { SendEmailDialog } from "./send-email-dialog";
import type { Client } from "@/lib/api/crm-constants";
import { INVOICE_PRESETS as PRESETS } from "@/lib/constants/invoice-branding";
import { InvoicePreview } from "./invoice-preview";
import { InvoicePaymentTracker } from "./invoice-payment-tracker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  Download, 
  Loader2, 
  Save, 
  Search, 
  X, 
  ChevronDown,
  Mail
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { toJpeg } from "html-to-image";
import { jsPDF } from "jspdf";

// Preset Configurations for the Subsidiaries
const INVOICE_ITEM_PRESETS = [
  "Flight Reservation",
  "Hotel Booking",
  "Visa Processing Fee",
  "Visa Embassy Fee",
  "Vacation Package",
  "Birth Services Package",
  "Passport Processing",
  "Travel Insurance",
  "Airport Transfer",
  "Consultation Fee",
];



interface InvoiceWorkspaceProps {
  initialInvoice: Invoice | null;
  clearInvoice: () => void;
  onSaveSuccess?: (invoice?: Invoice) => void;
}

interface DraftInvoicePayment {
  amount: string;
  payment_date: string;
  payment_method: string;
  reference: string;
  note: string;
}

export function InvoiceWorkspace({ initialInvoice, clearInvoice, onSaveSuccess }: InvoiceWorkspaceProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [savedInvoice, setSavedInvoice] = useState<Invoice | null>(initialInvoice);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [activeTab, setActiveTab] = useState("details");

  // Email States
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // Subsidiary
  const [subsidiary, setSubsidiary] = useState<keyof typeof PRESETS>("aspom");

  // Company Details
  const [companyName, setCompanyName] = useState(PRESETS.aspom.company_name);
  const [companyEmail, setCompanyEmail] = useState(PRESETS.aspom.company_email);
  const [companyWebsite, setCompanyWebsite] = useState(PRESETS.aspom.company_website);
  const [companyPhone, setCompanyPhone] = useState(PRESETS.aspom.company_phone);
  const [companyAddress, setCompanyAddress] = useState(PRESETS.aspom.company_address);
  const [bankDetails, setBankDetails] = useState(PRESETS.aspom.bank_details);
  const [termsConditions, setTermsConditions] = useState(PRESETS.aspom.terms_conditions);

  const [currency, setCurrency] = useState<InvoiceCurrency>(initialInvoice?.currency ?? "NGN");
  const [pendingCurrency, setPendingCurrency] = useState<InvoiceCurrency | null>(null);
  const currencyLocked = !!savedInvoice && (!!savedInvoice.currency_locked || !!savedInvoice.last_sent_at || ["sending", "sent"].includes(savedInvoice.email_status ?? "") || Number(savedInvoice.deposit) > 0);

  // Metadata
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState("BANK TRANSFER");

  // CRM Search
  const [crmClientId, setCrmClientId] = useState<string | null>(null);
  const [assignedOfficerId, setAssignedOfficerId] = useState<string | null>(null);
  const [clientSearch, setClientSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Client[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Client Details
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");

  // Club / Membership
  const [hasMembership, setHasMembership] = useState(true);
  const [membershipWelcomeText, setMembershipWelcomeText] = useState(PRESETS.aspom.membership_welcome_text);
  const [membershipNumber, setMembershipNumber] = useState("");
  const [membershipPoints, setMembershipPoints] = useState("");

  // Financials / Items
  const [items, setItems] = useState<InvoiceItem[]>([
    {
      date: new Date().toISOString().split("T")[0],
      description: "Local Flight",
      qty: 1,
      rate: 0,
      amount: 0
    }
  ]);
  const [discountType, setDiscountType] = useState<"none" | "fixed" | "percentage">("none");
  const [discountValue, setDiscountValue] = useState(0);
  const subtotal = Math.round(items.reduce((sum, item) => sum + Math.round(Number(item.qty || 0) * Number(item.rate || 0) * 100) / 100, 0) * 100) / 100;
  const discountAmount = Math.round((discountType === "percentage" ? subtotal * discountValue / 100 : discountType === "fixed" ? discountValue : 0) * 100) / 100;
  const total = Math.round((subtotal - discountAmount) * 100) / 100;
  const invalidDiscount = !Number.isFinite(discountValue) || discountValue < 0 || (discountType === "percentage" && discountValue > 100) || discountAmount > subtotal;
  const [draftPayments, setDraftPayments] = useState<DraftInvoicePayment[]>([]);
  const paidAmount = savedInvoice
    ? Number(savedInvoice.deposit || 0)
    : draftPayments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const balanceDue = Math.round((total - paidAmount) * 100) / 100;
  const status: Invoice["status"] = subtotal > 0 && balanceDue === 0
    ? "paid"
    : (paidAmount > 0 ? "partially_paid" : "unpaid");

  const changeCurrency = (next: InvoiceCurrency) => {
    if (currencyLocked || next === currency) return;
    setCurrency(next);
    setDiscountType("none");
    setDiscountValue(0);
    setItems(current => current.map(item => ({ ...item, rate: 0, amount: 0 })));
    setDraftPayments([]);
    setBankDetails(next === "NGN" ? PRESETS[subsidiary].bank_details : "");
    setPendingCurrency(null);
  };

  // Apply subsidiary presets
  const applyPreset = useCallback((key: keyof typeof PRESETS) => {
    const p = PRESETS[key];
    setCompanyName(p.company_name);
    setCompanyEmail(p.company_email);
    setCompanyWebsite(p.company_website);
    setCompanyPhone(p.company_phone);
    setCompanyAddress(p.company_address);
    setBankDetails(currency === "NGN" ? p.bank_details : "");
    setTermsConditions(p.terms_conditions);
    setMembershipWelcomeText(p.membership_welcome_text);
  }, [currency]);

  // Sync loaded invoice from edit triggers
  useEffect(() => {
    setSavedInvoice(initialInvoice);
    setDiscountType(initialInvoice?.discount_type ?? "none");
    setDiscountValue(Number(initialInvoice?.discount_value ?? 0));
    setCurrency(initialInvoice?.currency ?? "NGN");
    setPendingCurrency(null);
    setActiveTab("details");
    if (initialInvoice) {
      setSubsidiary(initialInvoice.subsidiary as keyof typeof PRESETS);
      setCompanyName(initialInvoice.company_name);
      setCompanyEmail(initialInvoice.company_email || "");
      setCompanyWebsite(initialInvoice.company_website || "");
      setCompanyPhone(initialInvoice.company_phone || "");
      setCompanyAddress(initialInvoice.company_address || "");
      setBankDetails(initialInvoice.bank_details || "");
      setTermsConditions(initialInvoice.terms_conditions || "");
      setInvoiceNumber(initialInvoice.invoice_number);
      setIssueDate(initialInvoice.issue_date);
      setDueDate(initialInvoice.due_date);
      setPaymentMethod(initialInvoice.payment_method);
      setCrmClientId(initialInvoice.crm_client_id);
      const clientRecord = initialInvoice.client as (Client & { assigned_to?: string | null }) | undefined;
      setAssignedOfficerId(clientRecord?.assignedTo ?? clientRecord?.assigned_to ?? null);
      setClientName(initialInvoice.client_name);
      setClientEmail(initialInvoice.client_email || "");
      setClientPhone(initialInvoice.client_phone || "");
      setClientAddress(initialInvoice.client_address || "");
      
      if (initialInvoice.membership_number) {
        setHasMembership(true);
        setMembershipNumber(initialInvoice.membership_number);
        setMembershipPoints(initialInvoice.membership_points || "");
        setMembershipWelcomeText(initialInvoice.membership_welcome_text || "");
      } else {
        setHasMembership(false);
        setMembershipNumber("");
        setMembershipPoints("");
      }

      setItems(initialInvoice.items || []);
    } else {
      // Clear form back to defaults
      setDraftPayments([]);
      setSubsidiary("aspom");
      setCompanyName(PRESETS.aspom.company_name);
      setCompanyEmail(PRESETS.aspom.company_email);
      setCompanyWebsite(PRESETS.aspom.company_website);
      setCompanyPhone(PRESETS.aspom.company_phone);
      setCompanyAddress(PRESETS.aspom.company_address);
      setBankDetails(PRESETS.aspom.bank_details);
      setTermsConditions(PRESETS.aspom.terms_conditions);
      setMembershipWelcomeText(PRESETS.aspom.membership_welcome_text);

      setIssueDate(new Date().toISOString().split("T")[0]);
      setDueDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]);
      setPaymentMethod("BANK TRANSFER");

      setCrmClientId(null);
      setAssignedOfficerId(null);
      setClientName("");
      setClientEmail("");
      setClientPhone("");
      setClientAddress("");
      setClientSearch("");
      
      setHasMembership(true);
      setMembershipNumber("");
      setMembershipPoints("");
      
      setItems([
        {
          date: new Date().toISOString().split("T")[0],
          description: "Local Flight",
          qty: 1,
          rate: 0,
          amount: 0
        }
      ]);
      const date = new Date();
      const month = date.toLocaleString("default", { month: "short" }).toUpperCase();
      const code = Math.floor(100 + Math.random() * 900);
      setInvoiceNumber(`${month}${code}/${date.getFullYear()}`);
    }
  }, [initialInvoice]);



  // Debounced server-side CRM client lookup
  useEffect(() => {
    if (crmClientId !== null || !clientSearch.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const resp = await getClients({
          search: clientSearch.trim(),
          limit: 10,
          lookup: true,
        });
        if (active) {
          setSearchResults(resp.items || []);
        }
      } catch (err) {
        console.error("Failed to search CRM clients:", err);
        if (active) {
          setSearchResults([]);
        }
      } finally {
        if (active) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [clientSearch, crmClientId]);

  const handleClientSearchChange = (val: string) => {
    setClientSearch(val);
    setCrmClientId(null);
    setShowDropdown(true);
  };

  const handleSelectClient = (client: Client) => {
    setCrmClientId(client.id);
    setAssignedOfficerId(client.assignedTo ?? null);
    setClientName(client.name);
    setClientEmail(client.email || "");
    setClientPhone(client.phone || "");
    setClientAddress("");
    setClientSearch(client.name);
    setSearchResults([]);
    setShowDropdown(false);
    
    if (subsidiary === "travelatal" || subsidiary === "aspom" || subsidiary === "abs") {
      const loyaltyPoints = Math.floor(Math.random() * 30 + 5).toString().padStart(3, "0");
      const memberCode = `ASPLC${Math.floor(100 + Math.random() * 900)}`;
      setMembershipNumber(memberCode);
      setMembershipPoints(loyaltyPoints);
    }
    toast.info(`Filled details for client ${client.name}`);
  };

  // Add Item to breakdown
  const handleAddItem = () => {
    setItems([
      ...items,
      {
        date: new Date().toISOString().split("T")[0],
        description: "",
        qty: 1,
        rate: 0,
        amount: 0
      }
    ]);
  };

  // Remove Item
  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      toast.warning("Invoices must have at least one item");
      return;
    }
    const newItems = [...items];
    newItems.splice(index, 1);
    setItems(newItems);
  };

  // Update Item field
  const handleUpdateItem = (index: number, field: keyof InvoiceItem, value: string | number) => {
    const newItems = [...items];
    const item = { ...newItems[index], [field]: value };
    
    if (field === "qty" || field === "rate") {
      item.amount = Number(item.qty || 0) * Number(item.rate || 0);
    }
    
    newItems[index] = item;
    setItems(newItems);
  };

  // Save invoice details to DB
  const handleSaveToHistory = async (silent = false): Promise<Invoice | null> => {
    if (!invoiceNumber.trim()) {
      toast.error("Invoice number is required");
      return null;
    }
    if (!clientName.trim()) {
      toast.error("Client name is required");
      return null;
    }
    if (invalidDiscount) { toast.error("Enter a valid discount within the invoice subtotal (percentage: 0-100)."); return null; }
    if (paidAmount > total) {
      toast.error("Invoice total cannot be less than payments already recorded");
      return null;
    }

    setIsSaving(true);
    try {
      const postData = {
        invoice_number: invoiceNumber.trim(),
        currency,
        subsidiary,
        company_name: companyName,
        company_email: companyEmail || null,
        company_website: companyWebsite || null,
        company_phone: companyPhone || null,
        company_address: companyAddress || null,
        bank_details: bankDetails || null,
        crm_client_id: crmClientId,
        client_name: clientName,
        client_email: clientEmail || null,
        client_phone: clientPhone || null,
        client_address: clientAddress || null,
        issue_date: issueDate,
        due_date: dueDate,
        payment_method: paymentMethod,
        membership_number: hasMembership && membershipNumber ? membershipNumber : null,
        membership_points: hasMembership && membershipPoints ? membershipPoints : null,
        membership_welcome_text: hasMembership && membershipWelcomeText ? membershipWelcomeText : null,
        items,
        subtotal,
        discount_type: discountType,
        discount_value: discountValue,
        discount_amount: discountAmount,
        total,
        deposit: paidAmount,
        balance_due: balanceDue,
        status,
        terms_conditions: termsConditions || null,
        ...(!savedInvoice && draftPayments.length > 0 ? {
          payments: draftPayments.map((payment) => ({
            amount: Number(payment.amount),
            payment_date: payment.payment_date,
            payment_method: payment.payment_method,
            reference: payment.reference.trim() || null,
            note: payment.note.trim() || null,
          })),
        } : {}),
      };

      let response;
      if (savedInvoice && savedInvoice.id) {
        response = await updateInvoice(savedInvoice.id, postData);
      } else {
        response = await createInvoice(postData);
      }

      if (response.success) {
        const savedInvoiceNumber = response.data?.invoice_number || invoiceNumber;
        setInvoiceNumber(savedInvoiceNumber);
        if (response.data) {
          setSavedInvoice(response.data);
          setCrmClientId(response.data.crm_client_id ?? null);
        }
        if (!silent) toast.success(`Invoice ${savedInvoiceNumber} saved successfully!`);
        onSaveSuccess?.(response.data);
        return response.data || null;
      } else {
        toast.error(response.error || "Failed to save invoice");
        return null;
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save invoice record");
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  // Generate Base64 PDF in the background
  const generatePdfBase64 = async (): Promise<string | null> => {
    const element = document.getElementById("invoice-document");
    if (!element) {
      toast.error("Invoice document element not found");
      return null;
    }

    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const dataUrl = await toJpeg(element, {
        quality: 0.98,
        backgroundColor: "#ffffff",
        style: {
          borderRadius: "0",
          boxShadow: "none",
        },
      });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "px",
        format: [element.offsetWidth, element.offsetHeight],
      });
      pdf.addImage(dataUrl, "JPEG", 0, 0, element.offsetWidth, element.offsetHeight);
      return pdf.output("datauristring");
    } catch (err) {
      console.error("PDF generation failed", err);
      toast.error("Failed to generate PDF for attachment");
      return null;
    }
  };

  const handleSendEmailClick = () => {
    setEmailDialogOpen(true);
  };

  const handleSendEmail = async (recipient: string, customNote: string, bcc: string[]) => {
    setIsSendingEmail(true);
    try {
      // Save the current form first, including a new invoice and its initial
      // payments, then use the persisted record for the email request.
      const invoiceToSend = await handleSaveToHistory(true);
      if (!invoiceToSend?.id) return;

      const pdfBase64 = await generatePdfBase64();
      if (!pdfBase64) {
        setIsSendingEmail(false);
        return;
      }

      const response = await sendInvoiceEmail(invoiceToSend.id, {
        pdfBase64,
        currency: invoiceToSend.currency ?? "NGN",
        to: recipient,
        customNote,
        bcc: bcc.length > 0 ? bcc : undefined,
      });

      if (response.success) {
        toast.success(`Invoice sent successfully to ${recipient}!`);
        setEmailDialogOpen(false);
        if (response.data) setSavedInvoice(response.data);
        onSaveSuccess?.(response.data);
      } else {
        toast.error(response.error || "Failed to send invoice email");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to send invoice email");
    } finally {
      setIsSendingEmail(false);
    }
  };

  // Export PDF or JPG
  const handleExport = async (format: "jpg" | "pdf") => {
    const element = document.getElementById("invoice-document");
    if (!element) {
      toast.error("Invoice document element not found");
      return;
    }

    setIsExporting(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));

      const dataUrl = await toJpeg(element, {
        quality: 0.98,
        backgroundColor: "#ffffff",
        style: {
          borderRadius: "0",
          boxShadow: "none",
        },
      });

      const name = invoiceNumber.replace("/", "_");

      if (format === "jpg") {
        const link = document.createElement("a");
        link.download = `Invoice_${name}.jpg`;
        link.href = dataUrl;
        link.click();
        toast.success("Invoice exported as JPG successfully");
      } else {
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "px",
          format: [element.offsetWidth, element.offsetHeight],
        });
        pdf.addImage(dataUrl, "JPEG", 0, 0, element.offsetWidth, element.offsetHeight);
        pdf.save(`Invoice_${name}.pdf`);
        toast.success("Invoice exported as PDF successfully");
      }
    } catch (err) {
      console.error("Export failed", err);
      toast.error(`Failed to export invoice as ${format.toUpperCase()}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
      {/* Top Action Bar inside the Sheet */}
      <div className="flex flex-col sm:flex-row justify-between items-center bg-card p-3.5 rounded-xl border gap-4">
        <TabsList className="bg-muted/60 p-1 rounded-lg inline-flex w-full sm:w-auto h-auto gap-1">
          <TabsTrigger value="details" className="gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer">
            Details Form
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer">
            Document Preview
          </TabsTrigger>
        </TabsList>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {/* Save to History */}
          <Button
            variant="outline"
            disabled={isSaving || isExporting || isSendingEmail}
            onClick={() => void handleSaveToHistory()}
            className="bg-background transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer h-9 text-xs"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isSaving ? "Saving..." : "Save History"}
          </Button>

          {/* Send via Email */}
          <Button
            variant="outline"
            onClick={handleSendEmailClick}
            disabled={isSendingEmail}
            title="Save the invoice automatically before sending it by email"
            className="bg-background flex items-center gap-1.5 h-9 text-xs"
          >
            <Mail className="h-4 w-4" />
            Send Email
          </Button>

          {/* Export Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                className="bg-primary hover:bg-primary/95 text-primary-foreground font-semibold flex items-center gap-1 cursor-pointer h-9 text-xs"
                disabled={isExporting || isSaving}
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-1" />
                )}
                {isExporting ? "Exporting..." : "Export Invoice"}
                <ChevronDown className="h-3.5 w-3.5 ml-1 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36">
              <DropdownMenuItem onClick={() => handleExport("pdf")} className="cursor-pointer text-xs">
                📄 Export as PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("jpg")} className="cursor-pointer text-xs">
                🖼️ Export as JPG
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Tab: Form Details */}
      <TabsContent value="details" className="space-y-6 pt-1 outline-none mt-0 pb-12">
        {/* Subsidiary Preset Selector */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Subsidiary & Branding Presets
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-600">Select Subsidiary Brand</Label>
              <Select
                value={subsidiary}
                onValueChange={(val) => {
                  const key = val as keyof typeof PRESETS;
                  setSubsidiary(key);
                  applyPreset(key);
                  toast.success(`Applied preset for ${PRESETS[key].company_name}`);
                }}
              >
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Select Brand" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="aspom">Aspom Travel Agency LTD</SelectItem>
                  <SelectItem value="travelatal">Travelatal Ltd</SelectItem>
                  <SelectItem value="abs">ABS Health Connect</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Custom company branding override parameters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-slate-500">Company Name</Label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-slate-500">Website</Label>
                <Input
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-slate-500">Email Address</Label>
                <Input
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-slate-500">Phone</Label>
                <Input
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-[10px] uppercase font-bold text-slate-500">Office Address</Label>
                <Textarea
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  className="text-xs h-16 min-h-16"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoice Metadata */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Invoice Information
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-600">
                Invoice Number
              </Label>
              <Input
                value={invoiceNumber}
                placeholder="e.g. JUL021/2026"
                onChange={(event) => setInvoiceNumber(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="invoice-currency" className="text-xs font-bold text-slate-600">Currency</Label>
              <Select value={currency} disabled={currencyLocked || isSaving || isSendingEmail} onValueChange={(value: InvoiceCurrency) => {
                if (value === currency) return;
                if (items.some(item => Number(item.rate) > 0) || draftPayments.length > 0) setPendingCurrency(value);
                else changeCurrency(value);
              }}>
                <SelectTrigger id="invoice-currency" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="NGN">NGN — Nigerian naira</SelectItem><SelectItem value="USD">USD — US dollar</SelectItem></SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{currencyLocked ? "Locked after sending, payments or payment links." : "All prices and payments use this currency. No exchange conversion."}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-600">Payment Method</Label>
              <Select value={paymentMethod} onValueChange={(val) => setPaymentMethod(val)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select Payment Method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BANK TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CREDIT / DEBIT CARD">Credit / Debit Card</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="CHEQUE">Cheque</SelectItem>
                  <SelectItem value="POS / CARD TERMINAL">POS / Card Terminal</SelectItem>
                  <SelectItem value="ONLINE PAYMENT">Online Payment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-600">Issue Date</Label>
              <Input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-600">Due Date</Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* CRM Customer Autocomplete */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Client & Bill To Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search CRM client block */}
            <div className="space-y-1.5 relative">
              <Label className="text-xs font-bold text-slate-600 flex items-center gap-1">
                Prefetch from CRM Client Database
              </Label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Type client name to lookup..."
                  value={clientSearch}
                  onChange={(e) => handleClientSearchChange(e.target.value)}
                  className="pl-9 pr-8"
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                />
                {isSearching && (
                  <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
                )}
                {clientSearch && !isSearching && (
                  <button
                    type="button"
                    aria-label="Clear client search"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setClientSearch("");
                      setCrmClientId(null);
                      setAssignedOfficerId(null);
                      setSearchResults([]);
                    }}
                    className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Autocomplete dropdown overlay list */}
              {showDropdown && searchResults.length > 0 && (
                <div className="absolute z-10 w-full bg-popover text-popover-foreground border rounded-md shadow-lg max-h-60 overflow-y-auto mt-1 divide-y divide-border">
                  {searchResults.map((client) => (
                    <div
                      key={client.id}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectClient(client);
                      }}
                      className="px-4 py-2 text-xs hover:bg-muted cursor-pointer flex flex-col gap-0.5"
                    >
                      <span className="font-bold text-slate-800">{client.name}</span>
                      {(client.email || client.phone) && (
                        <span className="text-[10px] text-muted-foreground">
                          {[client.email, client.phone].filter(Boolean).join(" • ")}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {showDropdown && !isSearching && clientSearch.trim() && !crmClientId && searchResults.length === 0 && (
                <div className="absolute z-10 w-full bg-popover text-muted-foreground border rounded-md shadow-lg mt-1 px-4 py-3 text-xs">
                  No matching CRM clients found — a new client will be saved automatically when you save this invoice.
                </div>
              )}
            </div>

            {/* Editable Bill To Values */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t pt-4">
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-bold text-slate-600">Client Name</Label>
                <Input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Full name of client"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Client Email</Label>
                <Input
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="e.g. client@example.com"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Client Phone</Label>
                <Input
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="e.g. +234..."
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-bold text-slate-600">Client Address</Label>
                <Textarea
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Client billing address"
                  className="h-16 min-h-16"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoice items dynamic builder table */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Invoice Items Breakdown
            </CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddItem}
              className="text-xs gap-1 cursor-pointer h-8"
            >
              <Plus className="h-3.5 w-3.5" /> Add Row
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
              {items.map((item, index) => (
                <div key={index} className="grid grid-cols-12 gap-2 pb-4 border-b last:border-b-0 items-end">
                  <div className="col-span-3 space-y-1">
                    <Label className="text-[9px] uppercase font-bold text-slate-500">Date</Label>
                    <Input
                      type="date"
                      value={item.date}
                      onChange={(e) => handleUpdateItem(index, "date", e.target.value)}
                      className="text-xs h-9"
                    />
                  </div>
                  <div className="col-span-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[9px] uppercase font-bold text-slate-500">Description</Label>
                      <Select
                        value={INVOICE_ITEM_PRESETS.includes(item.description) ? item.description : "custom"}
                        onValueChange={(val) => {
                          if (val !== "custom") {
                            handleUpdateItem(index, "description", val);
                          }
                        }}
                      >
                        <SelectTrigger className="h-4 text-[9px] px-1.5 py-0 border-none bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold gap-1">
                          <SelectValue placeholder="Presets" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="custom" className="text-xs italic font-medium">-- Select Preset or Type Custom --</SelectItem>
                          {INVOICE_ITEM_PRESETS.map((preset) => (
                            <SelectItem key={preset} value={preset} className="text-xs font-semibold">
                              {preset}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Input
                      value={item.description}
                      onChange={(e) => handleUpdateItem(index, "description", e.target.value)}
                      placeholder="e.g. Flight Reservation"
                      className="text-xs h-9"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-[9px] uppercase font-bold text-slate-500 text-center">Qty</Label>
                    <Input
                      type="number"
                      value={item.qty}
                      min="1"
                      onChange={(e) => handleUpdateItem(index, "qty", parseInt(e.target.value) || 1)}
                      className="text-xs h-9 text-center tabular-nums"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-[9px] uppercase font-bold text-slate-500 text-right">Rate</Label>
                    <Input
                      type="number"
                      value={item.rate}
                      min="0"
                      onChange={(e) => handleUpdateItem(index, "rate", parseFloat(e.target.value) || 0)}
                      className="text-xs h-9 text-right tabular-nums"
                    />
                  </div>
                  <div className="col-span-1 text-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveItem(index)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive h-9 w-9 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Loyalty Membership Info */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Travel Club / Loyalty Program
            </CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="membership-toggle" className="text-xs cursor-pointer select-none font-medium">
                Include in Invoice
              </Label>
              <input
                id="membership-toggle"
                type="checkbox"
                checked={hasMembership}
                onChange={(e) => setHasMembership(e.target.checked)}
                className="w-4 h-4 cursor-pointer"
              />
            </div>
          </CardHeader>
          {hasMembership && (
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-in fade-in duration-200">
              <div className="space-y-1 md:col-span-3">
                <Label className="text-xs font-bold text-slate-600">Welcome Text</Label>
                <Textarea
                  value={membershipWelcomeText}
                  onChange={(e) => setMembershipWelcomeText(e.target.value)}
                  placeholder="e.g. WELCOME TO THE TRAVELATAL CLUB!"
                  className="h-16 min-h-16 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Member Number</Label>
                <Input
                  value={membershipNumber}
                  onChange={(e) => setMembershipNumber(e.target.value)}
                  placeholder="e.g. ASPLC843"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Loyalty Points</Label>
                <Input
                  value={membershipPoints}
                  onChange={(e) => setMembershipPoints(e.target.value)}
                  placeholder="e.g. 010"
                />
              </div>
            </CardContent>
          )}
        </Card>

        {/* Totals, Payments and Bank details config */}
        <Card className="shadow-xs border-slate-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-500">
              Totals, Payments & Bank Info
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2"><Label htmlFor="invoice-discount-type">Discount</Label><Select value={discountType} onValueChange={(value: "none" | "fixed" | "percentage") => { setDiscountType(value); setDiscountValue(0); }}><SelectTrigger id="invoice-discount-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No discount</SelectItem><SelectItem value="fixed">Fixed amount ({currency})</SelectItem><SelectItem value="percentage">Percentage (%)</SelectItem></SelectContent></Select></div>
              {discountType !== "none" && <div className="space-y-2"><Label htmlFor="invoice-discount-value">{discountType === "percentage" ? "Discount percentage" : `Discount amount (${currency})`}</Label><Input id="invoice-discount-value" type="number" min="0" max={discountType === "percentage" ? 100 : subtotal} step="0.01" value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} aria-invalid={invalidDiscount} /></div>}
            </div>
            {invalidDiscount && <p role="alert" className="text-sm text-destructive">Discount must be between zero and the subtotal; percentage discounts cannot exceed 100%.</p>}
            <dl className="space-y-2 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatInvoiceMoney(subtotal, currency)}</dd></div>{discountAmount > 0 && <div className="flex justify-between"><dt>Discount{discountType === "percentage" ? ` (${discountValue}%)` : ""}</dt><dd>-{formatInvoiceMoney(discountAmount, currency)}</dd></div>}<div className="flex justify-between font-semibold"><dt>Invoice total</dt><dd>{formatInvoiceMoney(total, currency)}</dd></div></dl>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Payments Received</Label>
                <div className="h-10 flex items-center rounded-md border bg-muted/40 px-3 text-sm font-semibold tabular-nums">
                  {formatInvoiceMoney(paidAmount, currency)}
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Invoice Status</Label>
                <div className="h-10 flex items-center rounded-md border bg-muted/40 px-3 text-sm font-medium capitalize">
                  {status.replace("_", " ")}
                </div>
              </div>

              <div className="space-y-1 text-right flex flex-col justify-end">
                <span className="text-[10px] uppercase font-bold text-slate-400">Balance Due</span>
                <span className="text-lg font-black text-slate-900 tabular-nums">
                  {formatInvoiceMoney(balanceDue, currency)}
                </span>
              </div>
            </div>
            {paidAmount > total && (
              <p className="text-xs font-medium text-destructive">
                Invoice total cannot be less than payments already recorded. Reduce the discount or increase the line items before saving.
              </p>
            )}

            {!savedInvoice && (
              <div className="space-y-3 pt-3 border-t">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label className="text-xs font-bold text-slate-600">Payments Received</Label>
                    <p className="text-[11px] text-muted-foreground">Add payments now and they’ll be recorded when you save the invoice.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDraftPayments((current) => [...current, {
                      amount: "",
                      payment_date: new Date().toISOString().slice(0, 10),
                      payment_method: "BANK TRANSFER",
                      reference: "",
                      note: "",
                    }])}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add payment
                  </Button>
                </div>
                {draftPayments.map((payment, index) => (
                  <div key={index} className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-md border p-3">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Amount ({currency})</Label>
                      <Input type="number" min="0.01" step="0.01" value={payment.amount} onChange={(event) => setDraftPayments((current) => current.map((item, i) => i === index ? { ...item, amount: event.target.value } : item))} placeholder="e.g. 50000" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Payment date</Label>
                      <Input type="date" value={payment.payment_date} onChange={(event) => setDraftPayments((current) => current.map((item, i) => i === index ? { ...item, payment_date: event.target.value } : item))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Payment method</Label>
                      <Input value={payment.payment_method} onChange={(event) => setDraftPayments((current) => current.map((item, i) => i === index ? { ...item, payment_method: event.target.value } : item))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Reference (optional)</Label>
                      <Input value={payment.reference} onChange={(event) => setDraftPayments((current) => current.map((item, i) => i === index ? { ...item, reference: event.target.value } : item))} placeholder="Transaction or receipt reference" />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-2">
                      <Input value={payment.note} onChange={(event) => setDraftPayments((current) => current.map((item, i) => i === index ? { ...item, note: event.target.value } : item))} placeholder="Note (optional)" />
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove payment" onClick={() => setDraftPayments((current) => current.filter((_, i) => i !== index))}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 pt-3 border-t">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Bank Account Details ({currency})</Label>
                <Textarea
                  placeholder={currency === "USD" ? "Enter the USD account or payment instructions" : "Bank account details"}
                  value={bankDetails}
                  onChange={(e) => setBankDetails(e.target.value)}
                  className="text-xs h-16 min-h-16 font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-600">Terms & Conditions</Label>
                <Textarea
                  value={termsConditions}
                  onChange={(e) => setTermsConditions(e.target.value)}
                  className="text-xs h-24 min-h-24 leading-relaxed"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {savedInvoice && currency !== (savedInvoice.currency ?? "NGN") && <p className="text-sm text-muted-foreground">Save the new currency before recording payments.</p>}
        {savedInvoice && currency === (savedInvoice.currency ?? "NGN") && (
          <InvoicePaymentTracker
            invoice={savedInvoice}
            onInvoiceUpdated={setSavedInvoice}
            onDataChanged={() => onSaveSuccess?.()}
          />
        )}
      </TabsContent>

      {/* Tab: Preview Sheet */}
      <div className={activeTab === "preview" ? "space-y-6 pt-1 outline-none mt-0 flex justify-center pb-12 animate-in fade-in" : "absolute -left-[9999px] -top-[9999px] pointer-events-none"}>
        <InvoicePreview
          invoice={{
            invoice_number: invoiceNumber,
            currency,
            subsidiary,
            company_name: companyName,
            company_email: companyEmail || null,
            company_website: companyWebsite || null,
            company_phone: companyPhone || null,
            company_address: companyAddress || null,
            bank_details: bankDetails || null,
            crm_client_id: crmClientId,
            client_name: clientName,
            client_email: clientEmail || null,
            client_phone: clientPhone || null,
            client_address: clientAddress || null,
            issue_date: issueDate,
            due_date: dueDate,
            payment_method: paymentMethod,
            membership_number: hasMembership && membershipNumber ? membershipNumber : null,
            membership_points: hasMembership && membershipPoints ? membershipPoints : null,
            membership_welcome_text: hasMembership && membershipWelcomeText ? membershipWelcomeText : null,
            items,
            subtotal,
        discount_type: discountType,
        discount_value: discountValue,
        discount_amount: discountAmount,
        total,
            deposit: paidAmount,
            balance_due: balanceDue,
            status,
            terms_conditions: termsConditions || null,
          }}
          ref={previewRef}
        />
      </div>

      <AlertDialog open={pendingCurrency !== null} onOpenChange={open => { if (!open) setPendingCurrency(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Change to {pendingCurrency}?</AlertDialogTitle><AlertDialogDescription>Existing prices and unsaved payments will be cleared. Enter new prices and payment instructions in {pendingCurrency}. Amounts are not converted.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep {currency}</AlertDialogCancel><AlertDialogAction onClick={() => { if (pendingCurrency) changeCurrency(pendingCurrency); }}>Change currency</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SendEmailDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        defaultRecipientEmail={clientEmail}
        defaultBccOfficerId={assignedOfficerId}
        subsidiaryEmail={PRESETS[subsidiary]?.company_email || ""}
        subsidiaryName={PRESETS[subsidiary]?.company_name || ""}
        onSend={handleSendEmail}
        isSending={isSendingEmail}
      />
    </Tabs>
  );
}
