"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export type ActivityGameResult = {
  activityId: string;
  score: number;
  maxScore: number;
  points: number;
  stars: number;
  passed: boolean;
  sessionId?: string;
};

export type HtmlActivityFrameHandle = {
  requestLatestResult: () => void;
};

type Props = {
  htmlUrl?: string;
  activityId?: string;
  title: string;
  className?: string;
  sandbox?: string;
  expectedActivityId?: string;
  sessionId?: string;
  resultRequestToken?: number;
  onGameResult?: (result: ActivityGameResult) => void;
};

const SOLVEAD_RESULT_TYPES = new Set(["solvead:activity-result", "solvead.activity.result"]);

const H5P_XAPI_VERB_PASSED = "http://adlnet.gov/expapi/verbs/passed";
const H5P_XAPI_VERB_FAILED = "http://adlnet.gov/expapi/verbs/failed";
const H5P_XAPI_VERB_COMPLETED = "http://adlnet.gov/expapi/verbs/completed";
const H5P_XAPI_VERB_ANSWERED = "http://adlnet.gov/expapi/verbs/answered";

const toFiniteNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const toOptionalString = (value: unknown) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const extractXapiScore = (statement: Record<string, unknown>) => {
  const result = (statement.result as Record<string, unknown> | undefined) ?? undefined;
  if (!result) return null;

  const score = result.score as Record<string, unknown> | undefined;
  const raw = score ? toFiniteNumber(score.raw) : null;
  const max = score ? toFiniteNumber(score.max) : null;
  const scaled = score ? toFiniteNumber(score.scaled) : null;

  if (raw !== null && max !== null && max > 0) {
    return { score: raw, maxScore: max };
  }
  // H5P often uses scaled scores (0-1) with implicit max of 100
  if (scaled !== null) {
    const impliedMax = 100;
    return { score: Math.round(scaled * impliedMax), maxScore: impliedMax };
  }
  return null;
};

const findContextActivityId = (statement: Record<string, unknown>) => {
  const context = statement.context as Record<string, unknown> | undefined;
  if (context) {
    const contextActivities = context.contextActivities as Record<string, unknown> | undefined;
    if (contextActivities) {
      const groups = [
        contextActivities.parent,
        contextActivities.grouping,
        contextActivities.category,
        contextActivities.other,
      ];
      for (const group of groups) {
        if (!Array.isArray(group) || group.length === 0) continue;
        const first = group[0] as Record<string, unknown> | undefined;
        const id = first ? toOptionalString(first.id) : null;
        if (id) return id;
      }
    }
  }
  // Fallback: use statement object id if available
  const objectId = toOptionalString((statement.object as Record<string, unknown> | undefined)?.id);
  if (objectId) return objectId;
  return null;
};

const parseXapiStatement = (
  payload: unknown,
): { activityId: string | null; score: number; maxScore: number; passed: boolean; terminal: boolean } | null => {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const statement = (obj.statement as Record<string, unknown> | undefined) ?? obj;
  if (!statement || typeof statement !== "object") return null;
  if (!statement.verb || typeof statement.verb !== "object") return null;

  const verb = statement.verb as Record<string, unknown>;
  const verbId = toOptionalString(verb.id) ?? "";
  if (!verbId) return null;

  const isTerminal = [
    H5P_XAPI_VERB_PASSED,
    H5P_XAPI_VERB_FAILED,
    H5P_XAPI_VERB_COMPLETED,
    H5P_XAPI_VERB_ANSWERED,
  ].some((candidate) => verbId === candidate);

  const scored = extractXapiScore(statement);
  if (!scored) return null;

  const result = statement.result as Record<string, unknown> | undefined;
  const success = result ? result.success : undefined;
  const completion = result ? result.completion : undefined;

  const passed =
    typeof success === "boolean"
      ? success
      : verbId === H5P_XAPI_VERB_PASSED ||
        verbId === H5P_XAPI_VERB_COMPLETED ||
        (typeof completion === "boolean" && completion);

  return {
    activityId: findContextActivityId(statement),
    score: scored.score,
    maxScore: scored.maxScore,
    passed,
    terminal: isTerminal,
  };
};

const parseSolveadResult = (raw: unknown): ActivityGameResult | null => {
  if (!raw || typeof raw !== "object") return null;
  const payload = raw as Record<string, unknown>;
  const typeValue = toOptionalString(payload.type);
  if (!typeValue || !SOLVEAD_RESULT_TYPES.has(typeValue)) return null;

  const activityId =
    toOptionalString(payload.activity_id) ??
    toOptionalString(payload.activityId) ??
    toOptionalString(payload.activity);
  if (!activityId) return null;

  const score = toFiniteNumber(payload.score);
  const maxScore = toFiniteNumber(payload.max_score ?? payload.maxScore);
  const points = toFiniteNumber(payload.points ?? score);
  if (score === null || maxScore === null || points === null) return null;

  const stars = toFiniteNumber(payload.stars) ?? 0;
  const passedValue = payload.passed;
  const passed =
    typeof passedValue === "boolean"
      ? passedValue
      : maxScore > 0 && score >= maxScore * 0.7;
  const sessionId = toOptionalString(payload.session_id ?? payload.sessionId) ?? undefined;

  return {
    activityId,
    score,
    maxScore,
    points,
    stars,
    passed,
    sessionId,
  };
};

/**
 * Activity content runs in an opaque-origin sandbox (no allow-same-origin), so it
 * cannot touch the app's cookies, storage or DOM. The server injects a bridge
 * script (src/lib/activity-bridge.ts) that forwards H5P xAPI events here with
 * postMessage as { type: "solvead:xapi", statement }. Custom games can post
 * { type: "solvead:activity-result", ... } directly.
 */
export const ACTIVITY_SANDBOX = "allow-scripts allow-popups allow-pointer-lock allow-modals";

export const HtmlActivityFrame = forwardRef<HtmlActivityFrameHandle, Props>(function HtmlActivityFrame({
  htmlUrl,
  activityId,
  title,
  className,
  sandbox = ACTIVITY_SANDBOX,
  expectedActivityId,
  sessionId,
  resultRequestToken,
  onGameResult,
}, ref) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const resolvedActivityId = expectedActivityId ?? activityId;
  const onGameResultRef = useRef(onGameResult);
  const sessionIdRef = useRef(sessionId);
  const resolvedActivityIdRef = useRef(resolvedActivityId);

  useEffect(() => {
    onGameResultRef.current = onGameResult;
  }, [onGameResult]);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    resolvedActivityIdRef.current = resolvedActivityId;
  }, [resolvedActivityId]);

  // The entry route redirects to a versioned URL, so no cache-busting is needed.
  const [frameSrc] = useState(() => (activityId ? `/api/activities/${activityId}/html` : htmlUrl ?? ""));

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frameWindow = iframeRef.current?.contentWindow;
      // Only trust messages from our own iframe.
      if (!frameWindow || event.source !== frameWindow) return;

      const data = event.data as unknown;
      if (!data || typeof data !== "object") return;
      const record = data as Record<string, unknown>;

      // H5P handshake: H5P asks the parent to confirm it's ready so that
      // xAPI events and resize messages can flow.
      if (record.context === "h5p") {
        frameWindow.postMessage({ context: "h5p", action: "ready" }, "*");
        return;
      }

      const solveadResult = parseSolveadResult(data);
      if (solveadResult) {
        if (resolvedActivityIdRef.current && solveadResult.activityId !== resolvedActivityIdRef.current) {
          return;
        }
        onGameResultRef.current?.({ ...solveadResult, sessionId: sessionIdRef.current });
        return;
      }

      // Bridge-forwarded H5P statements, or raw xAPI posted by the content.
      const candidate = record.type === "solvead:xapi" ? record.statement : data;
      const xapi = parseXapiStatement(candidate);
      if (xapi) {
        // The statement's object id is the H5P content id, not our activity id:
        // trust the parent context instead.
        onGameResultRef.current?.({
          activityId: resolvedActivityIdRef.current ?? xapi.activityId ?? "",
          score: xapi.score,
          maxScore: xapi.maxScore,
          points: xapi.score,
          stars: xapi.passed ? 3 : 1,
          passed: xapi.passed,
          sessionId: sessionIdRef.current,
        });
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const postToFrame = useCallback((message: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(message, "*");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!resolvedActivityId) return;
    postToFrame({ type: "solvead:session", activityId: resolvedActivityId, sessionId });
  }, [postToFrame, resolvedActivityId, sessionId]);

  const handleFrameLoad = () => {
    if (resolvedActivityId) {
      postToFrame({ type: "solvead:session", activityId: resolvedActivityId, sessionId });
    }
    postToFrame({ type: "solvead:request-result" });
  };

  useEffect(() => {
    if (!resultRequestToken) return;
    postToFrame({ type: "solvead:request-result" });
  }, [postToFrame, resultRequestToken]);

  useImperativeHandle(
    ref,
    () => ({
      // The bridge answers by reporting each H5P instance's current xAPI state.
      requestLatestResult: () => postToFrame({ type: "solvead:request-result" }),
    }),
    [postToFrame],
  );

  return (
    <iframe
      ref={iframeRef}
      title={title}
      src={frameSrc}
      className={className}
      sandbox={sandbox}
      allow="fullscreen; autoplay"
      referrerPolicy="no-referrer"
      onLoad={handleFrameLoad}
    />
  );
});
