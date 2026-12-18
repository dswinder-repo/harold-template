// Whose Harold this is, and where they are: the connector's own wording (tool descriptions, server instructions, the
// start pack, filing messages), the "Waiting on ..." convention on project pages, and the time zone of every date.
//
// The texts are written about "the owner" with they/their, and work the same in both sign-in modes:
//   - the name is HAROLD_OPERATOR from office/settings (setup writes it), else the HAROLD_OWNER_NAME environment
//     variable, else the name in the About Me page's opening line ("_Who <name> is and how to work with them"), else
//     none, and the texts keep "the owner";
//   - a page's waiting list may be headed "Waiting on the operator" (the starter's format), "Waiting on the owner", or
//     "Waiting on <their name>" (full or first name);
//   - the time zone is HAROLD_TZ from office/settings, else UTC, and the start pack says so.

import type { Settings } from "./cards.js";
import type { HaroldRepo } from "./github.js";

/** Not a settings line: where the loaders keep the name found in office/about-me.md. */
export const ABOUT_ME_NAME = "__about_me_name";

const clean = (s: string | undefined) => (s || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);

/** The name in the About Me page's opening line, or "" (a template's "<the operator>" is not a name). */
export function aboutMeName(text: string | null | undefined): string {
  const m = (text || "").match(/^_?Who ([^\n<>_]{1,60}?) is and how to work with\b/m);
  return m ? clean(m[1]) : "";
}

/** The settings with the About Me name added, for ownerName. */
export function withAboutMe(settings: Settings, aboutMe: string | null | undefined): Settings {
  const n = aboutMeName(aboutMe);
  return n ? { ...settings, [ABOUT_ME_NAME]: n } : settings;
}

// The settings last read in this instance, for texts made with no settings to hand (tool descriptions).
let known: Settings | undefined;
export function rememberSettings(s: Settings): Settings { known = s; return s; }
export function _forgetSettings() { known = undefined; }

/** The owner's name for this Harold's wording, or "" when unknown. */
export function ownerName(settings: Settings | undefined = known): string {
  return clean(settings?.HAROLD_OPERATOR) || clean(process.env.HAROLD_OWNER_NAME) || clean(settings?.[ABOUT_ME_NAME]);
}

/** Text written about "the owner", with the owner's first name in place of it when the name is known. */
export function personalize(text: string, settings: Settings | undefined = known): string {
  const full = ownerName(settings);
  if (!full) return text;
  const first = full.split(/\s+/)[0];
  return text.replace(/\b[Tt]he owner\b/g, first);
}

/** Who a project page's waiting list may be headed for: "Waiting on <one of these>". */
export function waitingOnNames(settings: Settings | undefined = known): string[] {
  const full = ownerName(settings);
  return [...new Set(["the operator", "the owner", ...(full ? [full, full.split(/\s+/)[0]] : [])])];
}

// ───────────── time zone ─────────────

export function validZone(tz: string | undefined): boolean {
  if (!tz || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(tz)) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

/** The zone every date is worked out in, and whether it is the UTC fallback (no valid HAROLD_TZ in office/settings). */
export function zoneOf(settings: Settings | undefined = known): { tz: string; fallback: boolean } {
  const tz = clean(settings?.HAROLD_TZ);
  return validZone(tz) ? { tz, fallback: false } : { tz: "UTC", fallback: true };
}

// The settings, for calls that have no snapshot to hand (task_create, task_update, log_contact, the server
// instructions): office/settings and the About Me name, read at most once a minute per repository and branch.
const settingsCache = new Map<string, { at: number; settings: Settings }>();

export async function repoSettings(repo: HaroldRepo, parse: (t: string | null) => Settings, now = Date.now()): Promise<Settings> {
  const key = `${repo.repo}@${repo.branch}`;
  const hit = settingsCache.get(key);
  if (hit && now - hit.at < 60_000) return hit.settings;
  const text = async (path: string) => { try { const f = await repo.get(path); return f && f.kind === "file" ? f.text : null; } catch { return null; } };
  const [settingsText, aboutMe] = await Promise.all([text("office/settings"), text("office/about-me.md")]);
  const settings = rememberSettings(withAboutMe(parse(settingsText), aboutMe));
  settingsCache.set(key, { at: now, settings });
  return settings;
}

export function _resetSettingsCache() { settingsCache.clear(); known = undefined; }
