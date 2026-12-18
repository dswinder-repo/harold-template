// Text helpers: secret scanning and binary detection.

// ───────────── secrets ─────────────

/** What looks like a secret (keys, tokens, private keys), plus plain password assignments. */
export const SECRET_PATTERNS: RegExp[] = [
  /sb_secret_[A-Za-z0-9_-]{10,}/, /sk-or-v1-[a-f0-9]{20,}/, /sk-ant-[A-Za-z0-9_-]{20,}/,
  /eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, /ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/,
  /AKIA[0-9A-Z]{16}/, /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/, /xox[bp]-[A-Za-z0-9-]{20,}/, /lin_api_[A-Za-z0-9]{20,}/,
  /OPENROUTER_API_KEY\s*[=:]\s*["']?sk-/,
  // Added for the connector: GitHub OAuth/app tokens and plain passwords written into a note.
  /gh[ousr]_[A-Za-z0-9]{30,}/,
  // This connector's own personal access tokens (src/pat.ts).
  /harold_pat_[A-Za-z0-9_-]{40,}/,
  /\b(?:password|passwd|passcode|pwd)\b\s*(?:is|was|=|:)\s*["'`]?[^\s"'`]{4,}/i,
];

export function secretScan(content: string): string | null {
  for (const re of SECRET_PATTERNS) if (re.test(content)) return re.source.slice(0, 40);
  return null;
}

// ───────────── misc ─────────────

export function isProbablyBinary(buf: Uint8Array): boolean {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

export const BINARY_EXT = /\.(png|jpe?g|gif|webp|heic|ico|pdf|zip|gz|tgz|dmg|mp[34]|mov|webm|wav|m4a|xlsx?|docx?|pptx?|key|numbers|pages|sqlite|db|woff2?|ttf|otf|eot|psd|ai|sketch|fig|bin|exe|so|dylib|class|jar|pyc)$/i;

/** "Nothing" as a value's first word, in the languages records are commonly written in (English, Spanish, French,
 *  German, Italian, Portuguese), so "Waiting on ...: nada" or "Just finished: rien" reads as empty, not as an item. */
export const NOTHING_WORDS = "nothing|none|nada|ninguno|ninguna|rien|aucun|aucune|néant|nichts|keine|keiner|niente|nessuno|nessuna|nenhum|nenhuma";
