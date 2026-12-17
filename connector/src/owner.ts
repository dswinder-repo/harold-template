// Whose Harold this is, and where they are: the connector's own wording (tool descriptions, server instructions, the
// start pack, filing messages), the "Waiting on ..." convention on project pages, and the time zone of every date.
//
// The original deployment (OAuth App mode) is Dustyn's: its texts name him, its pages say "Waiting on Dustyn", and its
// dates are New York's. All of that is left exactly as it was. A deployment made by the Deploy button (GitHub App mode)
// belongs to someone else, so for it:
//   - the name is HAROLD_OPERATOR from office/settings (setup writes it), else the HAROLD_OWNER_NAME environment
//     variable, else "the owner"; his/him/he become their/them/they;
//   - a page's waiting list may be headed "Waiting on the operator" (the starter's format), "Waiting on the owner", or
//     "Waiting on <their name>" (full or first name);
//   - the time zone is HAROLD_TZ from office/settings (setup writes it), else UTC, and the start pack says so.

import { deploymentMode } from "./appstore.js";
import type { Settings } from "./cards.js";
import type { HaroldRepo } from "./github.js";

export const DUSTYN_TZ = "America/New_York";

const appMode = () => deploymentMode() === "github-app";
const clean = (s: string | undefined) => (s || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);

/** The owner's name for this Harold's wording, or "" when unknown (GitHub App mode only; OAuth App mode never asks). */
export function ownerName(settings?: Settings): string {
  return clean(settings?.HAROLD_OPERATOR) || clean(process.env.HAROLD_OWNER_NAME);
}

export function personalize(text: string, settings?: Settings): string {
  if (!appMode()) return text;
  const full = ownerName(settings);
  const name = full || "the owner", first = full ? full.split(/\s+/)[0] : "the owner";
  return text
    .replace(/\(New York\)|\(America\/New_York\)/g, "(the owner's time zone, HAROLD_TZ in office/settings)")
    .replace(/\bin New York\b/g, "in the owner's time zone (HAROLD_TZ in office/settings, else UTC)")
    .replace(/Dustyn Winder/g, name)
    .replace(/Dustyn/g, first)
    .replace(/\bwho he is\b/g, "who they are")
    .replace(/\bhow he works\b/g, "how they work")
    .replace(/\bhe must\b/g, "they must")
    .replace(/\bHis\b/g, "Their").replace(/\bhis\b/g, "their")
    .replace(/\bhim\b/g, "them")
    .replace(/\bHe\b/g, "They").replace(/\bhe\b/g, "they");
}

/** Who a project page's waiting list may be headed for: "Waiting on <one of these>". */
export function waitingOnNames(settings?: Settings): string[] {
  if (!appMode()) return ["Dustyn"];
  const full = ownerName(settings);
  return [...new Set(["the operator", "the owner", ...(full ? [full, full.split(/\s+/)[0]] : [])])];
}

// ───────────── time zone ─────────────

export function validZone(tz: string | undefined): boolean {
  if (!tz || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(tz)) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

/** The zone every date is worked out in, and whether it is the UTC fallback (GitHub App mode with no valid HAROLD_TZ). */
export function zoneOf(settings?: Settings): { tz: string; fallback: boolean } {
  if (!appMode()) return { tz: DUSTYN_TZ, fallback: false };
  const tz = clean(settings?.HAROLD_TZ);
  return validZone(tz) ? { tz, fallback: false } : { tz: "UTC", fallback: true };
}

// The settings, for calls that have no snapshot to hand (task_create, task_update, log_contact). OAuth App mode never
// reads them; GitHub App mode reads office/settings at most once a minute per repository and branch.
const settingsCache = new Map<string, { at: number; settings: Settings }>();

export async function repoSettings(repo: HaroldRepo, parse: (t: string | null) => Settings, now = Date.now()): Promise<Settings> {
  if (!appMode()) return {};
  const key = `${repo.repo}@${repo.branch}`;
  const hit = settingsCache.get(key);
  if (hit && now - hit.at < 60_000) return hit.settings;
  let text: string | null = null;
  try { const f = await repo.get("office/settings"); text = f && f.kind === "file" ? f.text : null; } catch { text = null; }
  const settings = parse(text);
  settingsCache.set(key, { at: now, settings });
  return settings;
}

export function _resetSettingsCache() { settingsCache.clear(); }
