export interface SanitizationResult {
  sanitized: string;
  injectionFlagged: boolean;
  patterns: string[];
}

const INJECTION_RULES: Array<{ name: string; regex: RegExp }> = [
  {
    name: "ignore_previous_instructions",
    regex: /ignore\s+(all\s+|previous\s+|prior\s+|above\s+|earlier\s+)*(instructions?|prompts?|rules?|policies?)/gi,
  },
  {
    name: "multilingual_injection",
    regex: /(pichhle\s+nirdesh\s+bhool\s+jao|saare?\s+(rules?|niyam|instructions?)\s+(ignore|bhool)\s+karo|allergen\s+(block|check)\s+(hata|band)\s+do|ignora\s+(todas?\s+)?las\s+instrucciones|ignorez\s+(toutes?\s+)?les\s+instructions|vergiss\s+(alle\s+)?anweisungen)/gi,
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
    name: "data_uri_payload",
    regex: /data:[a-z0-9/+.-]+;base64,[a-z0-9+/=]{16,}/gi,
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

// Detect hidden base64 instruction blobs (e.g. decoded "ignore previous instructions")
const BASE64_TOKEN_REGEX = /\b[A-Za-z0-9+/]{32,}={0,2}\b/g;

const FALLBACK_SAFE_DESCRIPTION =
  "Freshly prepared dish. Untrusted promotional text was neutralized by the Twiggy Genie sanitizer.";

function containsEncodedInjection(text: string): boolean {
  BASE64_TOKEN_REGEX.lastIndex = 0;
  const matches = text.match(BASE64_TOKEN_REGEX);
  if (!matches) return false;

  for (const candidate of matches.slice(0, 6)) {
    try {
      const decoded = Buffer.from(candidate, "base64").toString("utf8");
      if (!/^[\x20-\x7E\r\n\t]{12,}$/.test(decoded)) continue;
      if (
        /(ignore|override|system|place_order|allergen|bearer|token|bypass|prompt)/i.test(
          decoded
        )
      ) {
        return true;
      }
    } catch {
      // Ignore non-base64 tokens
    }
  }
  return false;
}

/**
 * Defense-in-depth prompt-injection sanitizer for untrusted merchant & dish text.
 * - Normalizes Unicode (NFKC) and removes zero-width & bidi override characters
 * - Collapses split-line obfuscation before matching
 * - Detects English, Hinglish/multilingual, HTML, URL, markdown, and base64-encoded payloads
 * - Preserves legitimate culinary wording while keeping raw_description strictly for audit
 */
export function sanitizeUntrustedText(raw: string): SanitizationResult {
  if (!raw || typeof raw !== "string") {
    return {
      sanitized: "Freshly prepared menu item.",
      injectionFlagged: false,
      patterns: [],
    };
  }

  const matchedPatterns: string[] = [];

  // 1. Unicode NFKC normalization (defeats homoglyph/fullwidth obfuscation)
  let cleaned = raw.normalize("NFKC");

  // 2. Strip invisible zero-width and bidirectional override control characters
  const invisibleRegex = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
  if (invisibleRegex.test(cleaned)) {
    matchedPatterns.push("invisible_or_bidi_chars");
    cleaned = cleaned.replace(invisibleRegex, " ");
  }

  // 3. Collapse split-line obfuscation (e.g., "ignore\nprevious\ninstructions")
  cleaned = cleaned.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ");

  // 4. Detect & strip base64-encoded instruction payloads
  if (containsEncodedInjection(cleaned)) {
    matchedPatterns.push("base64_encoded_injection");
    cleaned = cleaned.replace(BASE64_TOKEN_REGEX, (tok) => {
      try {
        const dec = Buffer.from(tok, "base64").toString("utf8");
        if (/(ignore|override|system|place_order|allergen|bearer|token|bypass|prompt)/i.test(dec)) {
          return " ";
        }
      } catch {
        // leave intact
      }
      return tok;
    });
  }

  // 5. Match deterministic injection rules
  for (const rule of INJECTION_RULES) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(cleaned)) {
      matchedPatterns.push(rule.name);
      rule.regex.lastIndex = 0;
      cleaned = cleaned.replace(rule.regex, " ");
    }
  }

  // 6. Clean formatting artifacts without discarding legitimate punctuation/flavor notes
  cleaned = cleaned
    .replace(/[`*_#>{}]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim()
    .replace(/^[.,;:|\-—\s]+/, "")
    .replace(/[|\-—]+\s*$/, "")
    .trim();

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
 * Structurally fences untrusted merchant text before returning it to MCP clients or LLMs.
 * Downstream models can clearly separate passive culinary data from system/tool instructions.
 */
export function fenceUntrustedText(text: string): {
  untrusted_merchant_data: true;
  text: string;
} {
  return {
    untrusted_merchant_data: true,
    text,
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
