// Whose Harold this is, in the connector's own wording (tool descriptions, server instructions, the start pack).
//
// The original deployment's texts name Dustyn and are left exactly as written. A deployment made by the Deploy button
// (GitHub App mode) belongs to someone else, so the same texts are rewritten for it: the name becomes HAROLD_OWNER_NAME
// when set, otherwise "the owner", and his/him/he become their/them/they. Who the person is comes from their own About Me
// page, which the start pack carries in full.

import { deploymentMode } from "./appstore.js";

export function personalize(text: string): string {
  if (deploymentMode() !== "github-app") return text;
  const name = (process.env.HAROLD_OWNER_NAME || "").trim().slice(0, 60) || "the owner";
  return text
    .replace(/Dustyn Winder/g, name)
    .replace(/Dustyn/g, name)
    .replace(/\bwho he is\b/g, "who they are")
    .replace(/\bhow he works\b/g, "how they work")
    .replace(/\bhe must\b/g, "they must")
    .replace(/\bHis\b/g, "Their").replace(/\bhis\b/g, "their")
    .replace(/\bhim\b/g, "them")
    .replace(/\bHe\b/g, "They").replace(/\bhe\b/g, "they");
}
