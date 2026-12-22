"use client";

import * as React from "react";
import {
  Anchor,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  PLOT_STATUS_STYLE,
  type MentawaiPlot,
  type PlotStatus,
} from "@/lib/mentawai/plots";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";

export interface PlotInquiryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plot: MentawaiPlot | null;
}

type InquiryTypeOption = {
  id: string;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
};

const INQUIRY_OPTIONS_BY_STATUS: Record<PlotStatus, InquiryTypeOption[]> = {
  available: [
    {
      id: "private-boat-tour",
      label: "Private Boat Tour",
      sublabel: "Speedboat transfer from Padang or Siberut",
      icon: Anchor,
    },
    {
      id: "14-day-hold",
      label: "14-Day Plot Hold",
      sublabel: "Priority exclusivity for legal due diligence",
      icon: Lock,
    },
    {
      id: "turnkey-villa-quote",
      label: "Turnkey Villa Quote",
      sublabel: "Architectural brief + BuildView delivery",
      icon: Building2,
    },
  ],
  reserved: [
    {
      id: "priority-waitlist",
      label: "Join Priority Waitlist",
      sublabel: "First notification if current hold releases",
      icon: Clock,
    },
    {
      id: "private-boat-tour",
      label: "Private Boat Tour",
      sublabel: "Tour the island & alternate oceanfront plots",
      icon: Anchor,
    },
    {
      id: "turnkey-villa-quote",
      label: "Turnkey Villa Quote",
      sublabel: "Estimate build scope with BuildView team",
      icon: Building2,
    },
  ],
  sold: [
    {
      id: "similar-plot-match",
      label: "Similar Oceanfront Plot",
      sublabel: "Curated shortlist of comparable parcels",
      icon: Sparkles,
    },
    {
      id: "private-boat-tour",
      label: "Private Boat Tour",
      sublabel: "Visit M-07 construction & open plots",
      icon: Anchor,
    },
    {
      id: "turnkey-villa-quote",
      label: "Turnkey Villa Quote",
      sublabel: "Build a similar residence via BuildView",
      icon: Building2,
    },
  ],
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");

function generateReferenceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BV-MTW-${suffix}`;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
}

interface SubmittedReceipt {
  referenceCode: string;
  inquiryType: string;
  fullName: string;
  email: string;
  phone: string;
  notes: string;
  plot: MentawaiPlot;
}

export function PlotInquiryModal({
  open,
  onOpenChange,
  plot,
}: PlotInquiryModalProps) {
  const options = React.useMemo<InquiryTypeOption[]>(() => {
    if (!plot) return INQUIRY_OPTIONS_BY_STATUS.available;
    return INQUIRY_OPTIONS_BY_STATUS[plot.status];
  }, [plot]);

  const [selectedInquiry, setSelectedInquiry] = React.useState<string>(
    options[0]?.label ?? "Private Boat Tour"
  );
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [receipt, setReceipt] = React.useState<SubmittedReceipt | null>(null);
  const [copiedRef, setCopiedRef] = React.useState(false);
  const submitTimerRef = React.useRef<number | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Sync default inquiry option whenever plot changes or modal opens fresh
  React.useEffect(() => {
    if (open && plot) {
      const nextOptions = INQUIRY_OPTIONS_BY_STATUS[plot.status];
      setSelectedInquiry(nextOptions[0].label);
      setErrors({});
      setReceipt(null);
      setCopiedRef(false);
    }
  }, [open, plot]);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        if (submitTimerRef.current !== null) {
          window.clearTimeout(submitTimerRef.current);
          submitTimerRef.current = null;
        }
        setErrors({});
        setIsSubmitting(false);
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      nextErrors.fullName = "Please enter your full name.";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!trimmedEmail) {
      nextErrors.email = "Email address is required so we can send the dossier.";
    } else if (!emailPattern.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (trimmedPhone && trimmedPhone.replace(/[^0-9]/g, "").length < 6) {
      nextErrors.phone = "Please enter a valid WhatsApp or phone number.";
    }

    return nextErrors;
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!plot || isSubmitting) return;

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    submitTimerRef.current = window.setTimeout(() => {
      submitTimerRef.current = null;
      const referenceCode = generateReferenceCode();
      const submission: SubmittedReceipt = {
        referenceCode,
        inquiryType: selectedInquiry,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        plot,
      };

      setReceipt(submission);
      setIsSubmitting(false);

      toast.success(`Inquiry received · ${referenceCode}`, {
        description: `${selectedInquiry} registered for ${plot.code} (${plot.name}).`,
        position: "top-center",
      });
    }, 380);
  };

  const handleCopyReference = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.referenceCode);
      setCopiedRef(true);
      toast.success("Reference code copied", {
        description: receipt.referenceCode,
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedRef(false);
      }, 2000);
    } catch {
      toast.error("Unable to copy reference code.");
    }
  };

  const handleDone = () => {
    setFullName("");
    setEmail("");
    setPhone("");
    setNotes("");
    setReceipt(null);
    onOpenChange(false);
  };

  if (!plot) {
    return null;
  }

  const statusMeta = PLOT_STATUS_STYLE[plot.status];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl rounded-3xl border border-white/70 bg-white/[0.96] p-0 shadow-elevated backdrop-blur-xl overflow-hidden">
        {receipt ? (
          <div className="p-6 sm:p-7">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/70">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <Badge variant="success" className="mb-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Private Advisory Request Confirmed
              </Badge>
              <DialogTitle className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                We have your parcel dossier ready
              </DialogTitle>
              <DialogDescription className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                Thank you, <span className="font-medium text-slate-800">{receipt.fullName}</span>.
                Our Mentawai Private Estates advisor will reach out to{" "}
                <span className="font-medium text-slate-800">{receipt.email}</span> within 4 hours
                with legal title documents and viewing logistics.
              </DialogDescription>
            </div>

            {/* Reference & Parcel Summary Card */}
            <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    Reference Code
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-slate-900">
                    {receipt.referenceCode}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyReference}
                  className="rounded-full bg-white text-xs"
                >
                  {copiedRef ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Ref
                    </>
                  )}
                </Button>
              </div>

              <div className="mt-3.5 grid gap-3 sm:grid-cols-12">
                <div className="rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 sm:col-span-7">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Selected Parcel
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {receipt.plot.code}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {receipt.plot.name}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {receipt.plot.zone} · +{receipt.plot.elevationM}m ASL
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 sm:col-span-5">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Valuation & Area
                  </p>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(receipt.plot.priceUsd)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {numberFormatter.format(receipt.plot.areaSqm)} m² ·{" "}
                    {currencyFormatter.format(receipt.plot.pricePerSqm)}/m²
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/60 bg-white/80 px-3.5 py-2 text-xs text-slate-600">
                <span className="text-slate-400">Request Type</span>
                <span className="font-medium text-slate-900">{receipt.inquiryType}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:justify-end">
              <Button
                type="button"
                size="lg"
                onClick={handleDone}
                className="w-full rounded-xl sm:w-auto sm:min-w-[190px]"
              >
                Done — Return to Island
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {/* Header + Parcel Context Banner */}
            <div className="border-b border-slate-200/80 bg-slate-50/70 px-6 pb-5 pt-6">
              <DialogHeader className="pr-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {plot.code}
                  </span>
                  <Badge className={cn("border", statusMeta.badgeClass)}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dotClass)} />
                    {statusMeta.label}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" />
                    {plot.zone}
                  </span>
                </div>
                <DialogTitle className="pt-2 font-display text-xl font-semibold tracking-tight text-slate-900">
                  {plot.status === "reserved"
                    ? `Priority Waitlist · ${plot.name}`
                    : plot.status === "sold"
                      ? `Inquire Similar Parcels · ${plot.name}`
                      : `Private Inquiry · ${plot.name}`}
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed text-slate-500">
                  {plot.status === "reserved"
                    ? "This beachfront parcel is currently under a 14-day due-diligence hold. Register below for priority backup release alerts."
                    : plot.status === "sold"
                      ? "This residence is actively being constructed via BuildView. Connect with our advisory desk for comparable available oceanfront parcels."
                      : "Connect directly with BuildView Mentawai Private Estates for legal title documentation, site transfers, or turnkey architectural feasibility."}
                </DialogDescription>
              </DialogHeader>

              {/* Compact Parcel Metric Strip */}
              <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white py-2.5 text-center shadow-card">
                <div className="px-2">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Guide Price
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(plot.priceUsd)}
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Land Area
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-slate-900">
                    {numberFormatter.format(plot.areaSqm)} m²
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Rate
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-slate-900">
                    {currencyFormatter.format(plot.pricePerSqm)}/m²
                  </p>
                </div>
              </div>
            </div>

            {/* Form Body */}
            <div className="space-y-4 px-6 py-5">
              {/* Inquiry Type Pills */}
              <div className="space-y-2">
                <Label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Inquiry Type
                </Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {options.map((option) => {
                    const Icon = option.icon;
                    const active = selectedInquiry === option.label;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setSelectedInquiry(option.label)}
                        className={cn(
                          "group flex flex-col items-start rounded-xl border p-3 text-left transition-all",
                          active
                            ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                            : "border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-emerald-400" : "text-slate-400 group-hover:text-slate-600"
                            )}
                          />
                          {active && (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          )}
                        </div>
                        <span className="mt-2 text-xs font-semibold leading-tight">
                          {option.label}
                        </span>
                        <span
                          className={cn(
                            "mt-0.5 text-[10px] leading-snug",
                            active ? "text-slate-300" : "text-slate-400"
                          )}
                        >
                          {option.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Buyer Contact Fields */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-full-name" className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    Full Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="inquiry-full-name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errors.fullName) {
                        setErrors((prev) => ({ ...prev, fullName: undefined }));
                      }
                    }}
                    placeholder="Henrik Lindqvist"
                    autoComplete="name"
                    aria-invalid={Boolean(errors.fullName)}
                    className={cn(
                      "h-10 rounded-xl",
                      errors.fullName && "border-rose-400 focus-visible:ring-rose-500/20"
                    )}
                  />
                  {errors.fullName && (
                    <p className="text-[11px] font-medium text-rose-600">{errors.fullName}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-email" className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    Email Address <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="inquiry-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) {
                        setErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="henrik@privateoffice.com"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    className={cn(
                      "h-10 rounded-xl",
                      errors.email && "border-rose-400 focus-visible:ring-rose-500/20"
                    )}
                  />
                  {errors.email && (
                    <p className="text-[11px] font-medium text-rose-600">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inquiry-phone" className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    WhatsApp / Phone
                  </span>
                  <span className="text-[10px] font-normal text-slate-400">Optional</span>
                </Label>
                <Input
                  id="inquiry-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) {
                      setErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  placeholder="+65 9123 4567"
                  autoComplete="tel"
                  aria-invalid={Boolean(errors.phone)}
                  className={cn(
                    "h-10 rounded-xl",
                    errors.phone && "border-rose-400 focus-visible:ring-rose-500/20"
                  )}
                />
                {errors.phone && (
                  <p className="text-[11px] font-medium text-rose-600">{errors.phone}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inquiry-notes" className="flex items-center justify-between">
                  <span>Preferred Timeline & Notes</span>
                  <span className="text-[10px] font-normal text-slate-400">Optional</span>
                </Label>
                <Textarea
                  id="inquiry-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share preferred inspection dates, PT PMA ownership questions, or villa bedroom & architectural brief..."
                  className="min-h-[82px] resize-none rounded-xl"
                />
              </div>
            </div>

            <DialogFooter className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-4 sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-400">
                Direct developer desk · Confidential & non-binding
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => handleOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  disabled={isSubmitting}
                  className="rounded-xl px-5"
                >
                  {isSubmitting ? "Submitting..." : "Submit Private Inquiry"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
