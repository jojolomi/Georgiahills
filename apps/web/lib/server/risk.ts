export type RiskProfile = {
  score: number;
  level: "low" | "medium" | "high";
  reasons: string[];
  reviewRequired: boolean;
  hardBlock: boolean;
};

export function looksLikeBotUserAgent(userAgent: string = "") {
  const ua = userAgent.toLowerCase();
  if (!ua || ua === "unknown") return true;
  const suspiciousSignals = [
    "headless",
    "selenium",
    "puppeteer",
    "playwright",
    "phantomjs",
    "python-requests",
    "curl/",
    "wget/",
    "scrapy",
    "bot/",
    "spider"
  ];
  return suspiciousSignals.some((signal) => ua.includes(signal));
}

export function hasSuspiciousText(fields: (string | undefined)[]) {
  const combined = fields
    .map((value) => (value || "").toLowerCase().trim())
    .filter(Boolean)
    .join(" ");
  if (!combined) return false;

  const urlMatches = combined.match(/https?:\/\//g) || [];
  if (urlMatches.length >= 2) return true;

  const spamTokens = [
    "casino",
    "crypto",
    "forex",
    "loan",
    "viagra",
    "porn",
    "telegram.me",
    "bit.ly",
    "tinyurl",
    "free money"
  ];

  return spamTokens.some((token) => combined.includes(token));
}

export function computeLeadRiskProfile(input: {
  fullName: string;
  notes?: string;
  userAgent?: string;
  phone?: string;
}): RiskProfile {
  let score = 0;
  const reasons: string[] = [];

  const userAgent = input.userAgent || "";
  const notes = input.notes || "";
  const phone = input.phone || "";

  if (looksLikeBotUserAgent(userAgent)) {
    score += 95;
    reasons.push("bot_user_agent");
  }

  if (hasSuspiciousText([input.fullName, notes])) {
    score += 45;
    reasons.push("suspicious_text");
  }

  const urlMatches = (notes.match(/https?:\/\//g) || []).length;
  if (urlMatches >= 2) {
    score += 20;
    reasons.push("multi_url_notes");
  }

  if (notes.length >= 900) {
    score += 10;
    reasons.push("oversized_notes");
  }

  if (phone && phone.length < 8) {
    score += 10;
    reasons.push("short_phone");
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const level = finalScore >= 70 ? "high" : finalScore >= 40 ? "medium" : "low";

  return {
    score: finalScore,
    level,
    reasons,
    reviewRequired: level === "medium" || level === "high",
    hardBlock: reasons.includes("bot_user_agent")
  };
}
