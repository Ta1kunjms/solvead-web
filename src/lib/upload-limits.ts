/** Upload rules shared by the browser and the server (no I/O). */

export const LESSON_RESOURCE_BUCKET = "lesson-resources";

/** Biggest lesson file that may be stored, after compression. Students download the whole file. */
export const MAX_LESSON_FILE_BYTES = 25 * 1024 * 1024;

/** Biggest student file or photo, after compression. Vercel rejects requests above 4.5 MB. */
export const MAX_STUDENT_UPLOAD_BYTES = 4 * 1024 * 1024;

export const LESSON_FILE_EXTENSIONS = [".pptx", ".pdf", ".docx", ".xlsx", ".csv", ".zip", ".h5p", ".lumi"];
export const LESSON_FILE_ACCEPT = LESSON_FILE_EXTENSIONS.join(",");

/** Old Office formats cannot be compressed safely; the teacher re-saves them in the new format. */
const OLD_OFFICE: Record<string, string> = { ".ppt": "PPTX or PDF", ".doc": "DOCX or PDF", ".xls": "XLSX or PDF" };

export function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index === -1 ? "" : fileName.slice(index).toLowerCase();
}

/** Returns a message for the teacher when the file type is not accepted, otherwise null. */
export function lessonFileTypeError(fileName: string): string | null {
  const extension = getFileExtension(fileName);
  if (LESSON_FILE_EXTENSIONS.includes(extension)) return null;
  const newer = OLD_OFFICE[extension];
  return newer
    ? `Old ${extension.slice(1).toUpperCase()} files cannot be compressed. Open the file, choose "Save As" ${newer}, then upload that file.`
    : "This file type is not supported. Use PPTX, PDF, DOCX, XLSX, CSV, ZIP, H5P or Lumi.";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
