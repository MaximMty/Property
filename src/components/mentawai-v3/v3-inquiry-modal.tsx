"use client";

import * as React from "react";
import { toast } from "sonner";
import { formatDMS, getGoogleMapsUrl } from "@/lib/mentawai-v3/geo";
import {
  type RealMentawaiPlot,
  type V3PlotStatus,
} from "@/lib/mentawai-v3/plots";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ArrowUpRightGlyph, CheckHairlineGlyph } from "./v3-glyphs";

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
};

const INQUIRY_OPTIONS_BY_STATUS: Record<V3PlotStatus, InquiryTypeOption[]> = {
  available: [
    {
      id: "private-boat-inspection",
      label: "Private Boat Inspection",
      sublabel: "Speedboat or helicopter transfer from Padang",
    },
    {
      id: "14-day-exclusivity-hold",
      label: "14-Day Exclusivity Hold",
      sublabel: "Priority reservation for legal due diligence",
    },
    {
      id: "turnkey-villa-estimate",
      label: "Turnkey Villa Estimate",
      sublabel: "Architectural brief & remote BuildView delivery",
    },
  ],
  reserved: [
    {
      id: "priority-waitlist",
      label: "Priority Waitlist",
      sublabel: "First notice if the current 14-day hold releases",
    },
    {
      id: "private-boat-inspection",
      label: "Private Boat Inspection",
      sublabel: "Inspect Pulau Karangmajat & open beachfronts",
    },
    {
      id: "turnkey-villa-estimate",
      label: "Turnkey Villa Estimate",
      sublabel: "Preliminary build scope via BuildView",
    },
  ],
  sold: [
    {
      id: "comparable-parcels",
      label: "Comparable Parcels",
      sublabel: "Curated shortlist of open Karangmajat plots",
    },
    {
      id: "private-boat-inspection",
      label: "Private Boat Inspection",
      sublabel: "Tour active construction & open beachfronts",
    },
    {
      id: "turnkey-villa-estimate",
      label: "Turnkey Villa Estimate",
      sublabel: "Commission a similar villa via BuildView",
    },
  ],
};

const STATUS_EYEBROW: Record<V3PlotStatus, string> = {
  available: "AVAILABLE",
  reserved: "RESERVED · 14-DAY HOLD",
  sold: "SOLD · ACTIVE BUILDVIEW",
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

const INPUT_CLASS =
  "h-10 rounded-md border-stone-900/15 bg-white px-3 text-base text-[#161614] shadow-none placeholder:text-stone-400 focus-visible:border-[#161614]/55 focus-visible:ring-1 focus-visible:ring-[#161614]/15 sm:text-[13.5px]";

const INPUT_ERROR_CLASS =
  "border-[#A33B2E] focus-visible:border-[#A33B2E] focus-visible:ring-[#A33B2E]/20";

const LABEL_CLASS =
  "text-[10.5px] font-medium uppercase tracking-[0.14em] text-stone-600";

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
    options[0]?.label ?? "Private Boat Inspection"
  );
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [receipt, setReceipt] = React.useState<SubmittedReceipt | null>(null);
  const [copiedRef, setCopiedRef] = React.useState(false);
  const [editorialFont, setEditorialFont] = React.useState<string>("");

  const fontProbeRef = React.useRef<HTMLSpanElement | null>(null);
  const submitTimerRef = React.useRef<number | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);

  // Bridge Next.js Cormorant Garamond CSS variable across the Radix Dialog Portal boundary
  React.useEffect(() => {
    if (!fontProbeRef.current) return;
    const resolved = window
      .getComputedStyle(fontProbeRef.current)
      .getPropertyValue("--font-editorial")
      .trim();
    if (resolved) {
      setEditorialFont(resolved);
    }
  }, [open]);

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
        if (receipt) {
          setFullName("");
          setEmail("");
          setPhone("");
          setNotes("");
          setReceipt(null);
        }
        setErrors({});
        setIsSubmitting(false);
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange, receipt]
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
      nextErrors.email = "Email address is required to deliver your dossier.";
    } else if (!emailPattern.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (trimmedPhone && trimmedPhone.replace(/[^0-9]/g, "").length < 6) {
      nextErrors.phone = "Please enter a valid WhatsApp or telephone number.";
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

      toast.success(`Inquiry registered · ${referenceCode}`, {
        description: `${selectedInquiry} — ${plot.code} ${plot.name}`,
        position: "top-center",
      });
    }, 320);
  };

  const handleCopyReference = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.referenceCode);
      setCopiedRef(true);
      toast.success("Reference copied", {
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

  const handleRadioKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowDown" &&
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowUp"
    ) {
      return;
    }
    event.preventDefault();
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = (index + delta + options.length) % options.length;
    setSelectedInquiry(options[nextIndex].label);
  };

  if (!plot) {
    return <span ref={fontProbeRef} aria-hidden="true" className="hidden" />;
  }

  const plotGpsDms = formatDMS(plot.centerLatLon[0], plot.centerLatLon[1]);
  const plotMapsUrl = getGoogleMapsUrl(
    plot.centerLatLon[0],
    plot.centerLatLon[1],
    18
  );
  const roundedElevation =
    typeof elevationM === "number" && Number.isFinite(elevationM) && elevationM > 0
      ? Math.round(elevationM)
      : null;

  const dialogTitleText =
    plot.status === "reserved"
      ? `Priority Waitlist · ${plot.name}`
      : plot.status === "sold"
        ? `Comparable Parcels · ${plot.name}`
        : `Private Dossier · ${plot.name}`;

  const dialogSubtitleText =
    plot.status === "reserved"
      ? "Currently held under a 14-day buyer due-diligence window. Register below for priority backup notification."
      : plot.status === "sold"
        ? "Actively under construction via BuildView. Connect with our advisory desk for comparable open beachfront parcels."
        : "Direct advisory for verified survey coordinates, PT PMA ownership structuring, and private island inspection.";

  const submitLabel =
    plot.status === "reserved"
      ? "Register for Priority Waitlist"
      : plot.status === "sold"
        ? "Request Comparable Parcels"
        : "Submit Private Inquiry";

  const portalFontStyle = {
    "--font-editorial":
      editorialFont || '"Cormorant Garamond", Georgia, "Times New Roman", serif',
  } as React.CSSProperties;

  return (
    <>
      <span ref={fontProbeRef} aria-hidden="true" className="hidden" />
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          style={portalFontStyle}
          className={cn(
            "block max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[620px] overflow-y-auto overscroll-contain rounded-xl border border-stone-900/15 bg-[#F8F6F1] p-0 text-[#161614] shadow-[0_24px_60px_-20px_rgba(22,22,20,0.28)]",
            "[&>button]:right-4 [&>button]:top-4 [&>button]:rounded-md [&>button]:p-1.5 [&>button]:text-stone-500 [&>button]:hover:bg-stone-900/[0.06] [&>button]:hover:text-[#161614] [&>button]:focus-visible:ring-1 [&>button]:focus-visible:ring-[#161614]/25"
          )}
        >
          {receipt ? (
            <div className="px-5 py-6 sm:px-7 sm:py-7">
              <DialogHeader className="space-y-0 pr-8">
                <div className="flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.18em] text-stone-600">
                  <CheckHairlineGlyph className="h-3.5 w-3.5 shrink-0 text-[#161614]" />
                  <span>INQUIRY REGISTERED</span>
                </div>
                <DialogTitle className="mt-2 font-[family-name:var(--font-editorial)] text-2xl font-medium leading-tight tracking-tight text-[#161614] sm:text-[28px]">
                  Your dossier is being prepared
                </DialogTitle>
                <DialogDescription className="mt-2 text-[13px] leading-relaxed text-stone-600">
                  Thank you,{" "}
                  <span className="font-medium text-[#161614]">
                    {receipt.fullName}
                  </span>
                  . Our Pulau Karangmajat advisory desk will respond to{" "}
                  <span className="font-medium text-[#161614]">
                    {receipt.email}
                  </span>{" "}
                  within 4 hours with verified survey data, PT PMA title briefing,
                  and transfer logistics.
                </DialogDescription>
              </DialogHeader>

              {/* Hairline-divided editorial receipt */}
              <div className="mt-6 divide-y divide-stone-900/12 border-y border-stone-900/15">
                {/* Copyable Reference Row */}
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                      Reference
                    </p>
                    <p className="mt-0.5 whitespace-nowrap font-mono text-base font-medium tracking-[0.12em] text-[#161614]">
                      {receipt.referenceCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyReference}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-stone-900/15 bg-white px-3 py-1.5 text-[11px] font-medium tracking-[0.04em] text-[#161614] transition-colors hover:border-[#161614] hover:bg-[#161614] hover:text-[#F8F6F1] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/30"
                  >
                    {copiedRef ? (
                      <>
                        <CheckHairlineGlyph className="h-3 w-3 shrink-0" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <span>Copy Ref</span>
                    )}
                  </button>
                </div>

                {/* Parcel Row — single-line whitespace-nowrap parcel code, zero truncation */}
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <p className="shrink-0 text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                    Parcel
                  </p>
                  <div className="sm:text-right">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:justify-end">
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-medium tracking-wide text-[#161614]">
                        {receipt.plot.code}
                      </span>
                      <span className="text-stone-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[13px] font-medium text-[#161614]">
                        {receipt.plot.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-stone-500">
                      {receipt.plot.zone}
                      {typeof receipt.elevationM === "number" &&
                      Number.isFinite(receipt.elevationM) &&
                      receipt.elevationM > 0
                        ? ` · +${Math.round(receipt.elevationM)}m ASL`
                        : ` · ${receipt.plot.frontageM}m frontage`}
                    </p>
                  </div>
                </div>

                {/* Valuation & Area Row */}
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <p className="shrink-0 text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                    Valuation &amp; Area
                  </p>
                  <p className="text-[13px] tabular-nums text-[#161614] sm:text-right">
                    <span className="font-medium">
                      {currencyFormatter.format(receipt.plot.priceUsd)}
                    </span>
                    <span className="mx-1.5 text-stone-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-stone-600">
                      {numberFormatter.format(receipt.plot.areaSqm)} m² (
                      {currencyFormatter.format(receipt.plot.pricePerSqm)}/m²)
                    </span>
                  </p>
                </div>

                {/* Verified GPS & Google Maps Verification Row */}
                <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                      Verified GPS
                    </p>
                    <p className="mt-0.5 whitespace-nowrap font-mono text-xs text-[#161614]">
                      {formatDMS(
                        receipt.plot.centerLatLon[0],
                        receipt.plot.centerLatLon[1]
                      )}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-stone-500">
                      Nearest surf break: {receipt.plot.nearestSurfBreak}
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
                    className="inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap border-b border-stone-900/30 pb-0.5 text-xs font-medium text-[#161614] transition-colors hover:border-[#161614]"
                  >
                    <span>Verify on Google Maps</span>
                    <ArrowUpRightGlyph className="h-3 w-3 shrink-0" />
                  </a>
                </div>

                {/* Request Type Row */}
                <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <p className="shrink-0 text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                    Inquiry
                  </p>
                  <p className="text-[13px] font-medium text-[#161614] sm:text-right">
                    {receipt.inquiryType}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={handleDone}
                  className="w-full rounded-md bg-[#161614] px-6 py-2.5 text-xs font-medium tracking-[0.04em] text-[#F8F6F1] transition-colors hover:bg-[#2B2A26] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40 sm:w-auto"
                >
                  Return to Pulau Karangmajat
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="px-5 py-6 sm:px-7 sm:py-7"
            >
              {/* Editorial Header */}
              <DialogHeader className="space-y-0 pr-8">
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-stone-500">
                  PULAU KARANGMAJAT · {STATUS_EYEBROW[plot.status]}
                  {roundedElevation !== null ? ` · +${roundedElevation}M ASL` : ""}
                </p>
                <DialogTitle className="mt-1.5 font-[family-name:var(--font-editorial)] text-2xl font-medium leading-tight tracking-tight text-[#161614] sm:text-[26px]">
                  {dialogTitleText}
                </DialogTitle>
                <DialogDescription className="mt-1.5 text-[13px] leading-relaxed text-stone-600">
                  {dialogSubtitleText}
                </DialogDescription>
              </DialogHeader>

              {/* Compact 1-Line Hairline-Bordered Parcel Summary Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-y border-stone-900/15 py-2.5 text-[11.5px] leading-none">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#161614]">
                  <span className="whitespace-nowrap font-mono text-[11px] font-medium tracking-wide">
                    {plot.code}
                  </span>
                  <span className="text-stone-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="whitespace-nowrap font-medium tabular-nums">
                    {currencyFormatter.format(plot.priceUsd)}
                  </span>
                  <span className="text-stone-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-stone-700">
                    {numberFormatter.format(plot.areaSqm)} m²
                  </span>
                  <span className="text-stone-400 sm:hidden" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className="hidden h-3 w-px bg-stone-900/15 sm:inline-block"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap font-mono text-[11px] text-stone-600">
                    {plotGpsDms}
                  </span>
                </div>

                <a
                  href={plotMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#161614] underline decoration-stone-900/25 underline-offset-4 transition-colors hover:decoration-[#161614]"
                >
                  <span>Google Maps</span>
                  <ArrowUpRightGlyph className="h-3 w-3 shrink-0" />
                </a>
              </div>

              {/* Inquiry Type Selector — Flat Hairline Radio Rows, Pure Typography */}
              <div className="mt-5 space-y-2">
                <p id="v3-inquiry-type-label" className={LABEL_CLASS}>
                  Inquiry Type
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="v3-inquiry-type-label"
                  className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                >
                  {options.map((option, index) => {
                    const active = selectedInquiry === option.label;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedInquiry(option.label)}
                        onKeyDown={(e) => handleRadioKeyDown(e, index)}
                        className={cn(
                          "flex flex-col items-start rounded-md border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/35 sm:py-3",
                          active
                            ? "border-[#161614] bg-[#161614] text-[#F8F6F1]"
                            : "border-stone-900/15 bg-white/60 text-[#161614] hover:border-stone-900/35 hover:bg-white"
                        )}
                      >
                        <span className="text-[12.5px] font-medium leading-snug tracking-tight">
                          {option.label}
                        </span>
                        <span
                          className={cn(
                            "mt-1 text-[11px] leading-snug",
                            active ? "text-[#F8F6F1]/70" : "text-stone-500"
                          )}
                        >
                          {option.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean Iconless Buyer Contact Form */}
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="v3-inquiry-full-name" className={LABEL_CLASS}>
                      FULL NAME <span className="text-stone-400">*</span>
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
                        INPUT_CLASS,
                        errors.fullName && INPUT_ERROR_CLASS
                      )}
                    />
                    {errors.fullName && (
                      <p className="text-[11px] text-[#A33B2E]">
                        {errors.fullName}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="v3-inquiry-email" className={LABEL_CLASS}>
                      EMAIL ADDRESS <span className="text-stone-400">*</span>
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
                        INPUT_CLASS,
                        errors.email && INPUT_ERROR_CLASS
                      )}
                    />
                    {errors.email && (
                      <p className="text-[11px] text-[#A33B2E]">{errors.email}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="v3-inquiry-phone"
                    className={cn(LABEL_CLASS, "flex items-center justify-between")}
                  >
                    <span>WHATSAPP OR TELEPHONE</span>
                    <span className="text-[10px] font-normal tracking-[0.14em] text-stone-400">
                      OPTIONAL
                    </span>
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
                    className={cn(INPUT_CLASS, errors.phone && INPUT_ERROR_CLASS)}
                  />
                  {errors.phone && (
                    <p className="text-[11px] text-[#A33B2E]">{errors.phone}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="v3-inquiry-notes"
                    className={cn(LABEL_CLASS, "flex items-center justify-between")}
                  >
                    <span>NOTES &amp; TIMELINE</span>
                    <span className="text-[10px] font-normal tracking-[0.14em] text-stone-400">
                      OPTIONAL
                    </span>
                  </Label>
                  <Textarea
                    id="v3-inquiry-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred inspection dates from Padang, PT PMA title questions, or architectural brief..."
                    className="min-h-[80px] resize-none rounded-md border-stone-900/15 bg-white px-3 py-2.5 text-base text-[#161614] shadow-none placeholder:text-stone-400 focus-visible:border-[#161614]/55 focus-visible:ring-1 focus-visible:ring-[#161614]/15 sm:text-[13.5px]"
                  />
                </div>
              </div>

              {/* Inline Editorial Footer (part of single scrollable flow) */}
              <div className="mt-6 flex flex-col-reverse gap-3 border-t border-stone-900/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-stone-500">
                  Direct Karangmajat desk · Confidential &amp; non-binding
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenChange(false)}
                    disabled={isSubmitting}
                    className="rounded-md px-3.5 py-2.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-900/[0.05] hover:text-[#161614] disabled:pointer-events-none disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-md bg-[#161614] px-5 py-2.5 text-xs font-medium tracking-[0.04em] text-[#F8F6F1] transition-colors hover:bg-[#2B2A26] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#161614]/40 disabled:pointer-events-none disabled:opacity-50"
                  >
                    {isSubmitting ? "Registering..." : submitLabel}
                  </button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
