// The editor's tools: record_edit, file_download, file_upload, file_promote (src/files.ts holds the rules).

import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { personalize } from "./owner.js";
import { CHUNK_DEFAULT, CHUNK_MAX, DOWNLOAD_MAX, PART_MAX, UPLOAD_MAX, UPLOAD_TYPES, fileDownload, filePromote, fileUpload, recordEdit } from "./files.js";
import { MAX_WRITE_BYTES, READ, WRITE, guard, refField, refOf } from "./toolkit.js";
import type { ToolDeps } from "./tools.js";

export const RECORD_TOOL_NAMES = ["record_edit", "file_download", "file_upload", "file_promote"] as const;

export function registerRecordTools(server: McpServer, deps: ToolDeps) {
  const repoAt = (ctx: ServerContext, ref?: string) => deps.repoFor(ctx).withBranch(refOf(ref));

  server.registerTool("record_edit", {
    title: "Edit a record",
    description: personalize(`Replace the text of one existing .md or .txt record, as one commit, only if it is still at the sha it was opened at (file_read): a stale sha fails with code "conflict" ("changed since you opened it") and nothing is written. It never creates a file (a missing one is "not_found"). Refused with code "forbidden": roles/, playbooks/, formats/, AGENTS.md, any README.md, office/settings, other file types and binary content. The text is checked like file_write (filing rules, secrets). Returns {sha, commit, warnings}. Writes to the repository.`),
    inputSchema: z.object({
      path: z.string().min(1).max(400).describe("Repo-relative path of an existing .md or .txt record"),
      text: z.string().max(MAX_WRITE_BYTES).describe("The record's full new text"),
      sha: z.string().min(1).max(64).describe("The sha file_read returned when the record was opened"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ path, text, sha, ref }, ctx) => guard(async () => ({ ...await recordEdit(repoAt(ctx, ref), { path, text, sha }) })));

  server.registerTool("file_download", {
    title: "Download a file",
    description: personalize(`Read any non-Markdown file in Harold's record folders (a PDF, a spreadsheet, an image, a .txt), up to ${DOWNLOAD_MAX / 1048576} MB, in chunks: ${CHUNK_DEFAULT / 1048576} MiB by default, at most ${CHUNK_MAX / 1048576} MiB. Returns {size, mime, sha, offset, length, data (base64), done}; call again with offset + length until done. Markdown records are read with file_read. Read-only.`),
    inputSchema: z.object({
      path: z.string().min(1).max(400).describe("Repo-relative path"),
      offset: z.number().int().min(0).optional().describe("Byte to start at (default 0)"),
      length: z.number().int().min(1).max(CHUNK_MAX).optional().describe(`Bytes to return (default ${CHUNK_DEFAULT}, at most ${CHUNK_MAX})`),
      ref: refField,
    }),
    annotations: READ,
  }, async ({ path, offset, length, ref }, ctx) => guard(async () => ({ ...await fileDownload(repoAt(ctx, ref), { path, offset, length }) })));

  server.registerTool("file_upload", {
    title: "Upload a file",
    description: personalize(`Upload a file for a recipient in base64 chunks of at most ${CHUNK_MAX / 1048576} MiB, index 0, 1, 2, ... in order. Each chunk is stored, create-only, as office/uploads/<recipient>/<YYYY-MM-DD HHmm> <name>.part<NNN>; the call with done: true joins the parts, checks the whole file (at most ${UPLOAD_MAX / 1048576} MiB; its bytes must match its type; text types are checked for secrets) and replaces the parts with the file in one commit. recipient is chief-of-staff or a project's slug from the map, as for memo_send. Allowed types: ${UPLOAD_TYPES.join(", ")}. A chunk returns {part, index, bytes, received, done: false}; the last returns {path, size, sha, commit}. Writes to the repository.`),
    inputSchema: z.object({
      recipient: z.string().min(1).max(100).describe("chief-of-staff, or a project's slug from the project map"),
      name: z.string().min(1).max(300).describe("The file's name with its extension, e.g. 'Lease draft.pdf'"),
      index: z.number().int().min(0).max(PART_MAX).describe("This chunk's number, from 0"),
      data: z.string().min(1).max(Math.ceil(CHUNK_MAX / 3) * 4 + 16).describe("This chunk's bytes, base64"),
      done: z.boolean().describe("true on the last chunk"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ recipient, name, index, data, done, ref }, ctx) => guard(async () => ({ ...await fileUpload(repoAt(ctx, ref), { recipient, name, index, data, done }) })));

  server.registerTool("file_promote", {
    title: "Promote an upload",
    description: personalize("Replace an existing file with a finished upload from office/uploads/, as one commit that also removes the upload. The target must already exist in Harold's record folders and have the same extension; a .md or .txt target follows record_edit's limits and checks. The commit message records the replaced blob's sha, so the old version is one checkout away. Returns {commit, old_sha, new_sha}. Writes to the repository."),
    inputSchema: z.object({
      staging_path: z.string().min(1).max(400).describe("The upload, under office/uploads/"),
      target_path: z.string().min(1).max(400).describe("The existing file it replaces"),
      ref: refField,
    }),
    annotations: WRITE,
  }, async ({ staging_path, target_path, ref }, ctx) => guard(async () => ({ ...await filePromote(repoAt(ctx, ref), { staging_path, target_path }) })));
}
