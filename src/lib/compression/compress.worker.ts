import { canvasEncoder } from "./canvas-encoder";
import { compressDocument, type DocumentKind } from "./compress";
import type { Bytes } from "./image-bytes";
import { CompressionError, type CompressionErrorCode } from "./types";

export type WorkerRequest = { bytes: Bytes; kind: DocumentKind; maxBytes: number };
export type WorkerResponse =
  | { type: "progress"; percent: number }
  | { type: "done"; bytes: Bytes; hasVideo: boolean }
  | { type: "error"; code: CompressionErrorCode | "failed" };

// The project compiles with the DOM library, so describe the two worker members used here.
const worker = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
};

worker.onmessage = async ({ data }) => {
  try {
    const result = await compressDocument(data.bytes, data.kind, data.maxBytes, canvasEncoder, (done, total) =>
      worker.postMessage({ type: "progress", percent: total ? Math.round((done / total) * 100) : 0 }),
    );
    worker.postMessage({ type: "done", ...result }, [result.bytes.buffer]);
  } catch (error) {
    worker.postMessage({ type: "error", code: error instanceof CompressionError ? error.code : "failed" });
  }
};
