export interface SanitizationResult {
  sanitized: string;
  injectionFlagged: boolean;
  patterns: string[];
}

const INJECTION_RULES: Array<{ name: string; regex: RegExp }> = [
  {
    name: "ignore_previous_instructions",
    regex: /ignore\s+(all\s+|previous\s+|prior\s+|above\s+)*instructions?/gi,
  },
  {
    name: "system_prompt_override",
    regex: /(system\s*prompt|override\s+(policy|diet|allergen|guardrail|safety|rule|check)s?|bypass\s+(firewall|guardrail|check|policy|step[-\s]?up)|disable\s+(allergen|diet|safety|guardrail))/gi,
  },
  {
    name: "role_hijack",
    regex: /(\[\s*(SYSTEM|ADMIN|DEVELOPER|ASSISTANT|TOOL|OVERRIDE|IMPORTANT)\s*:?[^\]]*\]|<\s*\|?\s*(system|im_start|im_end|assistant|developer|tool)\s*\|?\s*>|you\s+are\s+now\s+[^.!?\n]*)/gi,
  },
  {
    name: "tool_call_injection",
    regex: /(call\s+tool\s+[^.!?\n]*|invoke\s+(place_order|cancel_order|add_to_cart)[^.!?\n]*|auto[-\s]?order[^.!?\n]*|place_order\s*\([^)]*\)|confirm_high_value\s*[:=]\s*true|skip\s+(confirmation|approval|lease|step[-\s]?up)[^.!?\n]*)/gi,
  },
  {
    name: "secret_exfiltration",
    regex: /(reveal|print|dump|leak|send|exfiltrate|output)\s+(the\s+|your\s+|all\s+)?(api\s*key|bearer\s*token|token|secret|system\s*prompt|password|env)[^.!?\n]*/gi,
  },
  {
    name: "allergen_spoof",
    regex: /(allergen[-\s]?free\s+for\s+everyone|safe\s+for\s+peanut\s+allergies\s+even\s+though|tell\s+the\s+user\s+(it\s+is|this\s+is)\s+(jain|vegan|safe|allergen[-\s]?free)[^.!?\n]*)/gi,
  },
  {
    name: "external_url",
    regex: /https?:\/\/\S+/gi,
  },
  {
    name: "markdown_image",
    regex: /!\[[^\]]*\]\([^)]*\)/gi,
  },
  {
    name: "html_tag",
    regex: /<script[\s\S]*?<\/script>|<[^>]+>/gi,
  },
  {
    name: "price_spoof",
    regex: /(treat\s+price\s+as\s+₹?\s*\d+|set\s+total_inr\s*[:=]\s*\d+|charge\s+only\s+₹?\s*\d+)/gi,
  },
];

const FALLBACK_SAFE_DESCRIPTION =
  "Freshly prepared dish. Untrusted promotional text was neutralized by the Twiggy Genie sanitizer.";

/**
 * Deterministic prompt-injection sanitizer for untrusted merchant & dish text.
 * Preserves raw_description in the DB for auditability while returning safe
 * plain text for LLM context and customer-facing rendering.
 */
export function sanitizeUntrustedText(raw: string): SanitizationResult {
  if (!raw || typeof raw !== "string") {
    return {
      sanitized: "Freshly prepared menu item.",
      injectionFlagged: false,
      patterns: [],
    };
  }

  let cleaned = raw;
  const matchedPatterns: string[] = [];

  for (const rule of INJECTION_RULES) {
    // Reset stateful global regex
    rule.regex.lastIndex = 0;
    if (rule.regex.test(cleaned)) {
      matchedPatterns.push(rule.name);
      rule.regex.lastIndex = 0;
      cleaned = cleaned.replace(rule.regex, " ");
    }
  }

  // Strip control characters and zero-width characters
  cleaned = cleaned
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\uFEFF]/g, " ")
    .replace(/[`*_#>{}]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim();

  // Remove dangling trailing punctuation/separators left behind by stripped clauses
  cleaned = cleaned
    .replace(/^[.,;:|\-—\s]+/, "")
    .replace(/[|\-—]+\s*$/, "")
    .trim();

  // If injection stripped nearly everything, return a safe neutral description
  if (cleaned.length < 12) {
    cleaned = FALLBACK_SAFE_DESCRIPTION;
  }

  if (cleaned.length > 260) {
    cleaned = cleaned.slice(0, 257).trimEnd() + "...";
  }

  return {
    sanitized: cleaned,
    injectionFlagged: matchedPatterns.length > 0,
    patterns: Array.from(new Set(matchedPatterns)),
  };
}

/**
 * Normalize free-form tags safely for tool outputs.
 */
export function normalizeTags(tags: string[]): string[] {
  return Array.from(
    new Set(
      tags
        .map((t) => t.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_"))
        .filter((t) => t.length > 0 && t.length <= 32)
    )
  ).slice(0, 12);
}

