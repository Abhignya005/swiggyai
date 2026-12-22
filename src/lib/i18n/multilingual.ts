export type SupportedLanguage = "en" | "hi" | "hinglish" | "te" | "te-en";

export function detectLanguage(text: string): SupportedLanguage {
  if (/[\u0C00-\u0C7F]/.test(text)) {
    return /[a-zA-Z]{2,}/.test(text) ? "te-en" : "te";
  }
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi";
  }
  if (
    /\b(bhai|dikhao|chahiye|barish|baarish|jaldi|batao|mera|meri|karo|nahi|pyaaz|lahsun|kitna|mast|kahan|pahuncha)\b/i.test(
      text
    )
  ) {
    return "hinglish";
  }
  if (
    /\b(annaya|anna|kavali|chupinchu|tiffin|bhojanam|varsham|twaraga|entha|naa|ekkada|karam|vaddhu|ullipayalu|vellulli)\b/i.test(
      text
    )
  ) {
    return "te-en";
  }
  return "en";
}

/**
 * Normalizes multilingual queries (Hindi, Hinglish, Telugu, Telugu-English) into
 * Unicode-safe canonical English search cues while preserving original tokens.
 */
export function normalizeMultilingualQuery(text: string): {
  language: SupportedLanguage;
  normalized: string;
  diet_hint?: "JAIN" | "VEG" | "VEGAN";
  fast_hint: boolean;
  rain_hint: boolean;
} {
  const language = detectLanguage(text);
  let extra: string[] = [];
  let diet_hint: "JAIN" | "VEG" | "VEGAN" | undefined;
  let fast_hint = false;
  let rain_hint = false;

  if (/jain|జైన్|जैन|bina\s*pyaaz|ullipayalu\s*vaddhu|no\s*onion/i.test(text)) {
    diet_hint = "JAIN";
    extra.push("jain");
  } else if (/vegan|dairy[\s-]?free|plant[\s-]?based|వీగన్|वीगन/i.test(text)) {
    diet_hint = "VEGAN";
    extra.push("vegan");
  } else if (/శాకాహారం|शाकाहारी|\bveg(?:etarian)?\b/i.test(text)) {
    diet_hint = "VEG";
    extra.push("veg");
  }

  if (/biryani|బిర్యానీ|बिरयानी/i.test(text)) extra.push("biryani");
  if (/dosa|దోశ|దోస|डोसा/i.test(text)) extra.push("dosa");
  if (/idli|ఇడ్లీ|इडली/i.test(text)) extra.push("idli");
  if (/paneer|పనీర్|पनीर/i.test(text)) extra.push("paneer");
  if (/spicy|karam|కారం|teekha|तीखा/i.test(text)) extra.push("spicy");
  if (/jaldi|twaraga|త్వరగా|जल्दी|fast|quick/i.test(text)) {
    fast_hint = true;
  }
  if (/barish|baarish|varsham|వర్షం|बारिश|rain/i.test(text)) {
    rain_hint = true;
  }

  return {
    language,
    normalized: `${text.normalize("NFKC")} ${extra.join(" ")}`.trim(),
    diet_hint,
    fast_hint,
    rain_hint,
  };
}

export function localizedGreetingPrefix(lang: SupportedLanguage): string {
  switch (lang) {
    case "te":
      return "మీ కోసం సురక్షితమైన ఎంపికలు ఇక్కడ ఉన్నాయి:";
    case "te-en":
      return "Meeku safe & tasty options ikkada unnai:";
    case "hi":
      return "आपके लिए सुरक्षित विकल्प यहाँ हैं:";
    case "hinglish":
      return "Aapke liye safe aur mast options ye rahe:";
    default:
      return "Here are your verified safe options:";
  }
}
