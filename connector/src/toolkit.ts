// Shared plumbing for the tool modules: error codes, result shapes, the guard that turns thrown errors into tool errors,
// and the read / write / remove annotations.

import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { cardsBranch } from "./config.js";
import { cleanPath, GithubError } from "./github.js";
import { Refused } from "./mutate.js";

export type FileErrorCode = "conflict" | "not_found" | "forbidden" | "invalid" | "secret" | "too_large" | "binary" | "filing";
export class FileToolError extends Error {
  constructor(public code: FileErrorCode, message: string, public details?: Record<string, unknown>) { super(message); }
}

export function refOf(ref: string | undefined): string {
  const r = (ref ?? "").trim() || cardsBranch();
  if (!/^[A-Za-z0-9._/-]{1,200}$/.test(r) || r.includes("..") || r.startsWith("-") || r.startsWith("/") || r.endsWith("/")) throw new FileToolError("invalid", `Invalid ref: ${r}`);
  return r;
}

export function safePath(p: string, what = "path"): string {
  let s: string;
  try { s = cleanPath(p); } catch (e) { throw new FileToolError("invalid", e instanceof Error ? e.message : String(e)); }
  if (/[\u0000-\u001f]/.test(s)) throw new FileToolError("invalid", `${what} contains control characters`);
  return s;
}

export const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
export const REMOVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;

export const ok = (data: Record<string, unknown>): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data });
export const fail = (code: string, message: string, details: Record<string, unknown> = {}): CallToolResult => ({ content: [{ type: "text", text: code === "filing" ? message : JSON.stringify({ code, message, ...details }) }], structuredContent: { code, message, ...details }, isError: true });

export async function guard(fn: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    const r = await fn();
    // A tool that returns __text answers with that text only (readable Markdown). No structuredContent: some clients
    // (Claude Code) show the model the structured content instead of the text when both are present.
    if (typeof r.__text === "string") return { content: [{ type: "text", text: r.__text }] };
    return ok(r);
  }
  catch (e) {
    if (e instanceof FileToolError) return fail(e.code, e.message, e.details);
    if (e instanceof Refused) return fail(e.code, e.message, e.details);
    if (e instanceof GithubError) return fail(e.status === 404 ? "not_found" : "github_error", e.message);
    return fail("error", e instanceof Error ? e.message : String(e));
  }
}

/** GitHub answers a stale or missing sha with 409, and a create over an existing file ("sha wasn't supplied") with 422. */
export function asConflict(e: unknown, path: string, shaGiven = false): never {
  if (e instanceof GithubError && ((e.status === 404 && shaGiven) || e.status === 409 || (e.status === 422 && /sha|already exists/i.test(e.message)))) {
    throw new FileToolError("conflict", `${path} changed since it was read (or already exists): re-read it and try again. ${e.message}`);
  }
  throw e;
}


export const refField = z.string().max(200).optional().describe("Branch to use; default: the configured cards branch (main in production)");
