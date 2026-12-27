"use client";

import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Camera, Check, Copy, QrCode, ShieldCheck, X } from "lucide-react";

const SANDBOX_UPI_VPA = "twiggy.sandbox@okaxis";
const SANDBOX_PAYEE = "Twiggy Genie Sandbox";

export function UpiQrScanner({
  amountInr,
  restaurantName,
  onQrConfirmed,
  confirmed,
}: {
  amountInr: number;
  restaurantName?: string | null;
  onQrConfirmed: () => void;
  confirmed: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const note = restaurantName
    ? `Twiggy Sandbox - ${restaurantName.slice(0, 28)}`
    : "Twiggy Genie Sandbox Order";
  const upiUri = `upi://pay?pa=${encodeURIComponent(SANDBOX_UPI_VPA)}&pn=${encodeURIComponent(
    SANDBOX_PAYEE
  )}&am=${amountInr.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiUri, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 220,
      color: { dark: "#1C1917", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function toggleCamera() {
    if (cameraOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraOpen(false);
      setCameraError(null);
      return;
    }

    setCameraError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is unavailable on this device. Scan the QR code above with any UPI app or tap Confirm below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError("Camera permission denied. You can still scan the QR code displayed above or confirm in sandbox mode.");
    }
  }

  async function copyVpa() {
    try {
      await navigator.clipboard.writeText(SANDBOX_UPI_VPA);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="rounded-2xl border border-[#FF9F1C]/40 bg-white dark:bg-[#1E1917] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-900 dark:text-[#FFF8F0]">
          <QrCode className="w-4 h-4 text-[#FF5E2B]" />
          <span>UPI QR Scanner</span>
        </div>
        <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-500/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          Sandbox · ₹0 Real Charge
        </span>
      </div>

      {/* Real Scannable QR Code */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative rounded-2xl bg-white p-2 border border-stone-200 shadow-sm shrink-0">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`UPI payment QR code for ₹${amountInr}`}
              className="w-32 h-32 block rounded-lg"
            />
          ) : (
            <div className="w-32 h-32 flex items-center justify-center text-[10px] text-stone-400">
              Generating QR...
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-[11px] w-full">
          <div>
            <div className="text-[10px] text-stone-500 dark:text-stone-400 uppercase font-semibold">
              Payable Amount
            </div>
            <div className="font-display text-lg font-extrabold text-stone-900 dark:text-white">
              ₹{amountInr}
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-stone-100 dark:bg-white/5 px-2.5 py-1.5 border border-stone-200/70 dark:border-white/10">
            <span className="font-mono text-[10px] text-stone-700 dark:text-stone-200 truncate flex-1">
              {SANDBOX_UPI_VPA}
            </span>
            <button
              type="button"
              onClick={copyVpa}
              className="text-[#FF5E2B] hover:opacity-80 shrink-0"
              title="Copy UPI ID"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={toggleCamera}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-white/15 px-2.5 py-1.5 text-[10px] font-semibold text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50"
            >
              {cameraOpen ? <X className="w-3 h-3" /> : <Camera className="w-3 h-3 text-[#FF5E2B]" />}
              {cameraOpen ? "Close Camera" : "Open Scanner"}
            </button>
            <button
              type="button"
              onClick={onQrConfirmed}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold transition ${
                confirmed
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100"
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              {confirmed ? "QR Payment Marked" : "Mark Scanned (Test)"}
            </button>
          </div>
        </div>
      </div>

      {cameraOpen && (
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-36 h-36 rounded-2xl border-2 border-[#FF9F1C] shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
          </div>
          <button
            type="button"
            onClick={() => {
              onQrConfirmed();
              void toggleCamera();
            }}
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 btn-gradient rounded-full px-3.5 py-1 text-[10px] font-bold shadow-lg"
          >
            Simulate Scan Complete
          </button>
        </div>
      )}

      {cameraError && (
        <p className="text-[10px] text-amber-700 dark:text-amber-300">{cameraError}</p>
      )}
    </div>
  );
}
