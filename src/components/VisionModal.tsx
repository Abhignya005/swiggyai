"use client";

import React, { useState } from "react";
import { Camera, ShieldAlert, Sparkles, Upload, X } from "lucide-react";
import type { VisionAnalysisResult, VisionMode } from "@/lib/cognitive/perception/vision";

export function VisionModal({
  open,
  onClose,
  token,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [mode, setMode] = useState<VisionMode>("FOOD_PHOTO");
  const [hint, setHint] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mime, setMime] = useState<"image/jpeg" | "image/png" | "image/webp">("image/jpeg");
  const [base64Data, setBase64Data] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VisionAnalysisResult | null>(null);

  if (!open) return null;

  function onFileChange(file: File | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      onToast("Please upload a JPEG, PNG, or WebP image.", "error");
      return;
    }
    setMime(file.type as "image/jpeg" | "image/png" | "image/webp");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setPreviewUrl(dataUrl);
      setBase64Data(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  async function analyze() {
    setBusy(true);
    try {
      const res = await fetch("/api/cognitive/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          mode,
          mime_type: mime,
          base64_data: base64Data,
          ocr_or_caption_hint: hint,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.error || "Vision analysis failed", "error");
        return;
      }
      setResult(json);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl glass-premium surface-readable shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 border-b border-stone-200/70 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-brand-500" />
            <div>
              <h2 className="text-sm font-semibold">GenieVision — Multimodal Food Intelligence</h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                OCR & image text is fenced as untrusted data; kernel allergen checks always apply.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-900 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            {(["FOOD_PHOTO", "MENU_SCAN", "INGREDIENT_LABEL", "RECEIPT"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-xl px-3 py-1.5 font-semibold border ${
                  mode === m
                    ? "btn-gradient text-white border-transparent"
                    : "border-stone-200 dark:border-white/15"
                }`}
              >
                {m.replace("_", " ")}
              </button>
            ))}
          </div>

          <label className="block rounded-2xl border-2 border-dashed border-stone-300 dark:border-white/20 p-5 text-center cursor-pointer hover:border-brand-400 transition">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => onFileChange(e.target.files?.[0] || null)}
            />
            {previewUrl ? (
              <img src={previewUrl} alt="Uploaded preview" className="max-h-40 mx-auto rounded-xl object-contain" />
            ) : (
              <div className="space-y-1 text-stone-500">
                <Upload className="w-6 h-6 mx-auto text-brand-500" />
                <div>Click to upload food photo, menu, label, or receipt (max 5 MB)</div>
              </div>
            )}
          </label>

          <input
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="Optional dish caption / OCR snippet (e.g. Paneer Tikka ₹260)..."
            className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2"
          />

          <button
            onClick={() => void analyze()}
            disabled={busy}
            className="w-full btn-gradient rounded-xl py-2.5 font-semibold text-white inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            {busy ? "Analyzing safely..." : "Analyze & Match Safe Menu"}
          </button>

          {result && (
            <div className="rounded-2xl border border-stone-200 dark:border-white/15 p-4 space-y-2.5">
              <div className="text-[11px] font-mono text-stone-500">
                Provider: {result.provider} • {result.uncertainty_note}
              </div>
              {result.security_flagged && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 p-2.5 flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>GenieGuard stripped untrusted instruction patterns from OCR text.</span>
                </div>
              )}
              <div>
                <strong>Likely Ingredients:</strong> {result.likely_ingredients.join(", ")}
              </div>
              <div className="text-red-700 dark:text-red-300 text-[11px]">
                {result.allergen_notices[0]}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {result.matching_dishes.map((d) => (
                  <div key={d.dish_id} className="rounded-xl border border-stone-200 dark:border-white/15 p-2.5">
                    <div className="font-semibold">{d.name}</div>
                    <div className="text-[11px] text-stone-500">{d.restaurant_name} · ₹{d.price_inr} · {d.diet_tag}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
