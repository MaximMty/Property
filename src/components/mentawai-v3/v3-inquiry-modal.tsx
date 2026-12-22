"use client";

import * as React from "react";
import {
  Anchor,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User,
  Waves,
} from "lucide-react";
import { toast } from "sonner";
import { formatDMS, getGoogleMapsUrl } from "@/lib/mentawai-v3/geo";
import {
  V3_STATUS_STYLE,
  type RealMentawaiPlot,
  type V3PlotStatus,
} from "@/lib/mentawai-v3/plots";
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

export interface V3PlotInquiryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plot: RealMentawaiPlot | null;
  elevationM?: number;
}

type InquiryTypeOption = {
  id: string;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
};

const INQUIRY_OPTIONS_BY_STATUS: Record<V3PlotStatus, InquiryTypeOption[]> = {
  available: [
    {
      id: "private-boat-heli-tour",
      label: "Private Boat & Heli Tour",
      sublabel: "Speedboat or helicopter charter from Padang",
      icon: Anchor,
    },
    {
      id: "14-day-hold",
      label: "14-Day Plot Hold",
      sublabel: "Priority exclusivity for legal due diligence",
      icon: Lock,
    },
    {
      id: "turnkey-buildview-villa",
      label: "Turnkey BuildView Villa Quote",
      sublabel: "Architectural brief + remote BuildView delivery",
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
      id: "private-boat-heli-tour",
      label: "Private Boat & Heli Tour",
      sublabel: "Inspect Pulau Karangmajat & open beachfronts",
      icon: Anchor,
    },
    {
      id: "turnkey-buildview-villa",
      label: "Turnkey BuildView Villa Quote",
      sublabel: "Estimate turnkey build scope with BuildView",
      icon: Building2,
    },
  ],
  sold: [
    {
      id: "similar-karangmajat-parcels",
      label: "Similar Karangmajat Parcels",
      sublabel: "Curated shortlist of open Karangmajat plots",
      icon: Sparkles,
    },
    {
      id: "private-boat-heli-tour",
      label: "Private Boat & Heli Tour",
      sublabel: "Visit KM-07 build & available island plots",
      icon: Anchor,
    },
    {
      id: "turnkey-buildview-villa",
      label: "Turnkey BuildView Villa Quote",
      sublabel: "Commission a similar villa via BuildView",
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

function generateKarangmajatReferenceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BV-KM-${suffix}`;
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
  plot: RealMentawaiPlot;
  elevationM?: number;
}

export function V3PlotInquiryModal({
  open,
  onOpenChange,
  plot,
  elevationM,
}: V3PlotInquiryModalProps) {
  const options = React.useMemo<InquiryTypeOption[]>(() => {
    if (!plot) return INQUIRY_OPTIONS_BY_STATUS.available;
    return INQUIRY_OPTIONS_BY_STATUS[plot.status];
  }, [plot]);

  const [selectedInquiry, setSelectedInquiry] = React.useState<string>(
    options[0]?.label ?? "Private Boat & Heli Tour"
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
      const referenceCode = generateKarangmajatReferenceCode();
      const submission: SubmittedReceipt = {
        referenceCode,
        inquiryType: selectedInquiry,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
        plot,
        elevationM,
      };

      setReceipt(submission);
      setIsSubmitting(false);

      toast.success(`Inquiry received · ${referenceCode}`, {
        description: `${selectedInquiry} registered for ${plot.code} (${plot.name}).`,
        position: "top-center",
      });
    }, 360);
  };

  const handleCopyReference = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.referenceCode);
      setCopiedRef(true);
      toast.success("Reference code copied", {
        description: receipt.referenceCode,
        position: "top-center",
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedRef(false);
      }, 2000);
    } catch {
      toast.error("Unable to copy reference code.", {
        position: "top-center",
      });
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

  const statusMeta = V3_STATUS_STYLE[plot.status];
  const plotGpsDms = formatDMS(plot.centerLatLon[0], plot.centerLatLon[1]);
  const plotMapsUrl = getGoogleMapsUrl(plot.centerLatLon[0], plot.centerLatLon[1], 18);
  const roundedElevation =
    typeof elevationM === "number" && Number.isFinite(elevationM)
      ? Math.max(0, Math.round(elevationM))
      : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-xl flex-col gap-0 overflow-hidden rounded-3xl border border-white/75 bg-white/[0.97] p-0 shadow-elevated backdrop-blur-xl">
        {receipt ? (
          <div className="overflow-y-auto p-6 sm:p-7">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/75">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <Badge variant="success" className="mb-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Private Geospatial Advisory Confirmed
              </Badge>
              <DialogTitle className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Your Karangmajat dossier is reserved
              </DialogTitle>
              <DialogDescription className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                Thank you,{" "}
                <span className="font-medium text-slate-800">{receipt.fullName}</span>.
                Our Pulau Karangmajat Private Estates desk will contact{" "}
                <span className="font-medium text-slate-800">{receipt.email}</span> within
                4 hours with survey coordinates, PT PMA legal briefing, and transfer logistics.
              </DialogDescription>
            </div>

            {/* Reference & Verified Parcel Summary Card */}
            <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/85 p-4 sm:p-5">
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
                <div className="min-w-0 rounded-xl border border-slate-200/75 bg-white px-3.5 py-2.5 sm:col-span-7">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Selected Parcel
                  </p>
                  <div className="mt-1 flex min-w-0 items-center gap-2">
                    <span className="inline-flex shrink-0 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {receipt.plot.code}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {receipt.plot.name}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {receipt.plot.zone}
                    {typeof receipt.elevationM === "number" &&
                    Number.isFinite(receipt.elevationM)
                      ? ` · +${Math.max(0, Math.round(receipt.elevationM))}m ASL`
                      : ` · ${receipt.plot.frontageM}m frontage`}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200/75 bg-white px-3.5 py-2.5 sm:col-span-5">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Valuation &amp; Area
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

              {/* Verified GPS + Nearest Surf Break + Google Maps Verification */}
              <div className="mt-3 space-y-2 rounded-xl border border-slate-200/75 bg-white px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Verified GPS · Pulau Karangmajat
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-medium text-slate-800">
                      <Crosshair className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">
                        {formatDMS(
                          receipt.plot.centerLatLon[0],
                          receipt.plot.centerLatLon[1]
                        )}
                      </span>
                    </p>
                  </div>
                  <a
                    href={getGoogleMapsUrl(
                      receipt.plot.centerLatLon[0],
                      receipt.plot.centerLatLon[1],
                      18
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                  >
                    <span>Verify Location on Google Maps</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <Waves className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span>Nearest Surf Break</span>
                  </span>
                  <span className="font-medium text-slate-900">
                    {receipt.plot.nearestSurfBreak}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/60 bg-white/85 px-3.5 py-2 text-xs text-slate-600">
                <span className="text-slate-400">Request Type</span>
                <span className="font-medium text-slate-900">{receipt.inquiryType}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:justify-end">
              <Button
                type="button"
                size="lg"
                onClick={handleDone}
                className="w-full rounded-xl sm:w-auto sm:min-w-[210px]"
              >
                Done — Return to Island
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
            {/* Header + Geospatial Parcel Context Banner */}
            <div className="shrink-0 border-b border-slate-200/80 bg-slate-50/75 px-6 pb-4 pt-5">
              <DialogHeader className="pr-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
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
                    ? "This Pulau Karangmajat parcel is currently under a 14-day buyer due-diligence hold. Register for priority backup notification."
                    : plot.status === "sold"
                      ? "This elevated sanctuary is actively under construction via BuildView. Connect with our advisory desk for comparable available Karangmajat parcels."
                      : "Connect directly with BuildView Pulau Karangmajat Estates for verified survey coordinates, PT PMA title briefings, or turnkey villa delivery."}
                </DialogDescription>
              </DialogHeader>

              {/* Real GPS Coordinates + Famous Mentawai Surf Break Strip */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-800">
                    <Crosshair className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{plotGpsDms}</span>
                  </span>
                  <span className="hidden h-3 w-px bg-slate-200 sm:inline-block" />
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <Waves className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span className="truncate font-medium text-slate-800">
                      {plot.nearestSurfBreak}
                    </span>
                  </span>
                </div>
                <a
                  href={plotMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-600 transition-colors hover:text-slate-900"
                >
                  <span>Maps</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Compact Parcel Metric Strip */}
              <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white py-2.5 text-center shadow-card">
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
                    {roundedElevation !== null ? "Real DEM Elev." : "Rate"}
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-slate-900">
                    {roundedElevation !== null
                      ? `+${roundedElevation}m ASL`
                      : `${currencyFormatter.format(plot.pricePerSqm)}/m²`}
                  </p>
                </div>
              </div>
            </div>

            {/* Scrollable Form Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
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
                              active
                                ? "text-emerald-400"
                                : "text-slate-400 group-hover:text-slate-600"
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
                  <Label htmlFor="v3-inquiry-full-name" className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    Full Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="v3-inquiry-full-name"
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
                  <Label htmlFor="v3-inquiry-email" className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    Email Address <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="v3-inquiry-email"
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
                <Label htmlFor="v3-inquiry-phone" className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    WhatsApp / Phone
                  </span>
                  <span className="text-[10px] font-normal text-slate-400">Optional</span>
                </Label>
                <Input
                  id="v3-inquiry-phone"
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
                <Label htmlFor="v3-inquiry-notes" className="flex items-center justify-between">
                  <span>Preferred Timeline &amp; Notes</span>
                  <span className="text-[10px] font-normal text-slate-400">Optional</span>
                </Label>
                <Textarea
                  id="v3-inquiry-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share preferred inspection dates from Padang, PT PMA ownership questions, or villa bedroom & surf-storage brief..."
                  className="min-h-[78px] resize-none rounded-xl"
                />
              </div>
            </div>

            <DialogFooter className="shrink-0 border-t border-slate-200/80 bg-slate-50/75 px-6 py-4 pt-4 sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-400">
                Direct Karangmajat desk · Confidential &amp; non-binding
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
