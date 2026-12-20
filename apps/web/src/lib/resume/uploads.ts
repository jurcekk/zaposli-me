import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOADS_DIR } from "@/lib/paths";
import { detectKind, MAX_FILE_BYTES, ResumeFileError } from "./extract";

/**
 * Uploaded CV files, kept in data/uploads next to the database. The page sends the file to
 * /api/uploads, which stores it and returns its name; the AI task then reads it from there.
 */

/** An upload's name: "<random uuid>.<pdf|docx>" (never a path the browser chose). */
export const UPLOAD_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx)$/;

function uploadPath(name: string): string {
  if (!UPLOAD_NAME.test(name)) throw new Error(`Not an upload name: ${name}`);
  return path.join(UPLOADS_DIR, name);
}

/** Stores a PDF or DOCX file and returns its name. Throws ResumeFileError for anything else. */
export async function saveUpload(bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ResumeFileError("too_large");
  const kind = detectKind(bytes);
  if (!kind) throw new ResumeFileError("unsupported");
  const name = `${randomUUID()}.${kind}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(uploadPath(name), bytes, { flag: "wx" });
  return name;
}

export async function readUpload(name: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(uploadPath(name)));
}

export async function removeUpload(name: string): Promise<void> {
  if (UPLOAD_NAME.test(name)) await rm(uploadPath(name), { force: true });
}
