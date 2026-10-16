import "server-only";

// Turns an uploaded document into plain text for the knowledge base.
// The text is extracted once at upload; the file itself isn't stored.

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB
export const MAX_DOCUMENT_CHARS = 150_000; // ≈ 37k tokens, sent with every AI reply
export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".csv"];

export type FileKind = "pdf" | "docx" | "txt";

export class ExtractError extends Error {}

export type Extracted = { text: string; fileType: FileKind; truncated: boolean; pages?: number };

export async function extractDocumentText(file: File): Promise<Extracted> {
  if (file.size === 0) throw new ExtractError("The file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new ExtractError("The file is larger than 4 MB. Split it or save a smaller version.");

  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  const buf = Buffer.from(await file.arrayBuffer());
  let raw: string;
  let fileType: FileKind;
  let pages: number | undefined;

  if (ext === "pdf") {
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ExtractError("This isn't a valid PDF file.");
    const { getDocumentProxy, extractText } = await import("unpdf");
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const result = await extractText(pdf, { mergePages: true });
      raw = result.text;
      pages = result.totalPages;
    } catch {
      throw new ExtractError("The PDF couldn't be read. It may be password-protected or damaged.");
    }
    fileType = "pdf";
  } else if (ext === "docx") {
    if (buf.subarray(0, 4).toString("latin1") !== "PK\u0003\u0004") throw new ExtractError("This isn't a valid Word (.docx) file.");
    const mammothModule = await import("mammoth");
    const mammoth = mammothModule.default ?? mammothModule;
    try {
      raw = (await mammoth.extractRawText({ buffer: buf })).value;
    } catch {
      throw new ExtractError("The Word document couldn't be read.");
    }
    fileType = "docx";
  } else if (ext === "txt" || ext === "md" || ext === "csv") {
    raw = new TextDecoder("utf-8").decode(buf).replace(/^﻿/, "");
    fileType = "txt";
  } else if (ext === "doc") {
    throw new ExtractError("Old .doc files aren't supported. Open it in Word and use Save As → Word Document (.docx).");
  } else {
    throw new ExtractError(`Unsupported file type. Use ${ACCEPTED_EXTENSIONS.join(", ")}.`);
  }

  const text = normalize(raw);
  if (!text) {
    throw new ExtractError(
      fileType === "pdf"
        ? "No text found in this PDF. Scanned PDFs (pictures of pages) can't be read. Use a PDF with selectable text."
        : "No text found in this file.",
    );
  }

  const truncated = text.length > MAX_DOCUMENT_CHARS;
  return { text: truncated ? text.slice(0, MAX_DOCUMENT_CHARS) : text, fileType, truncated, pages };
}

function normalize(s: string): string {
  return s
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
