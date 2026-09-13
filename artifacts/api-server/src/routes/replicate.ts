import { Router, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";

const router: IRouter = Router();
const connectors = new ReplitConnectors();

type ReplicateResponse = {
  id?: string;
  status?: string;
  output?: unknown;
  error?: unknown;
  detail?: unknown;
  urls?: { get?: string; cancel?: string };
  [key: string]: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isModelName(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);
}

function isPredictionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]+$/i.test(value) && value.length <= 160;
}

async function readReplicateResponse(response: Response): Promise<ReplicateResponse> {
  const payload = await response.json().catch(() => ({}));
  return isRecord(payload) ? payload as ReplicateResponse : { detail: payload };
}

function modelPredictionPath(model: string) {
  return `/v1/models/${model}/predictions`;
}

router.post("/replicate/predictions", async (request, response): Promise<void> => {
  const body = isRecord(request.body) ? request.body : {};
  const model = body.model || process.env.REPLICATE_3D_MODEL || "tripo3d/tripo";
  const input = body.input;
  const version = body.version;
  const wait = body.wait;

  if (!isModelName(model) && typeof version !== "string") {
    response.status(400).json({ error: "Provide a valid model such as tripo3d/tripo." });
    return;
  }
  if (!isRecord(input)) {
    response.status(400).json({ error: "Prediction input must be a JSON object." });
    return;
  }
  if (typeof version !== "undefined" && (typeof version !== "string" || version.length > 200)) {
    response.status(400).json({ error: "Prediction version must be a valid Replicate version string." });
    return;
  }
  if (typeof wait !== "undefined" && (!Number.isInteger(wait) || Number(wait) < 1 || Number(wait) > 60)) {
    response.status(400).json({ error: "wait must be an integer between 1 and 60 seconds." });
    return;
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof wait === "number") {
    headers.Prefer = `wait=${wait}`;
  }

  const endpoint = typeof version === "string" && version
    ? "/v1/predictions"
    : modelPredictionPath(model as string);
  const payload = typeof version === "string" && version
    ? { version, input }
    : { input };

  try {
    const upstream = await connectors.proxy("replicate", endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const data = await readReplicateResponse(upstream);
    if (!upstream.ok) {
      request.log.warn({ status: upstream.status, model }, "Replicate prediction creation failed");
      response.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: typeof data.detail === "string" ? data.detail : "Replicate could not start this prediction.",
        provider: data,
      });
      return;
    }
    response.status(201).json(data);
  } catch (error) {
    request.log.error({ err: error, model }, "Replicate prediction request failed");
    response.status(502).json({ error: "Replicate is temporarily unavailable." });
  }
});

router.get("/replicate/search", async (request, response): Promise<void> => {
  const query = typeof request.query.query === "string" ? request.query.query.trim() : "";
  const limitValue = typeof request.query.limit === "string" ? Number(request.query.limit) : 20;
  const limit = Number.isInteger(limitValue) ? Math.max(1, Math.min(50, limitValue)) : 20;
  if (!query || query.length > 120) {
    response.status(400).json({ error: "Provide a search query up to 120 characters." });
    return;
  }

  try {
    const searchParams = new URLSearchParams({ query, limit: String(limit) });
    const upstream = await connectors.proxy("replicate", `/v1/search?${searchParams.toString()}`, {
      method: "GET",
    });
    const data = await readReplicateResponse(upstream);
    if (!upstream.ok) {
      response.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: "Replicate model search failed.",
        provider: data,
      });
      return;
    }
    response.json(data);
  } catch (error) {
    request.log.error({ err: error, query }, "Replicate model search failed");
    response.status(502).json({ error: "Replicate is temporarily unavailable." });
  }
});

router.get("/replicate/models/:owner/:name", async (request, response): Promise<void> => {
  const owner = Array.isArray(request.params.owner) ? request.params.owner[0] : request.params.owner;
  const name = Array.isArray(request.params.name) ? request.params.name[0] : request.params.name;
  if (!isModelName(`${owner}/${name}`)) {
    response.status(400).json({ error: "Invalid Replicate model name." });
    return;
  }

  try {
    const upstream = await connectors.proxy(
      "replicate",
      `/v1/models/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
      { method: "GET" },
    );
    const data = await readReplicateResponse(upstream);
    if (!upstream.ok) {
      response.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: "Replicate model lookup failed.",
        provider: data,
      });
      return;
    }
    response.json(data);
  } catch (error) {
    request.log.error({ err: error, owner, name }, "Replicate model lookup failed");
    response.status(502).json({ error: "Replicate is temporarily unavailable." });
  }
});

router.get("/replicate/predictions/:id", async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  if (!isPredictionId(id)) {
    response.status(400).json({ error: "Invalid Replicate prediction id." });
    return;
  }

  try {
    const upstream = await connectors.proxy("replicate", `/v1/predictions/${encodeURIComponent(id)}`, {
      method: "GET",
    });
    const data = await readReplicateResponse(upstream);
    if (!upstream.ok) {
      response.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: typeof data.detail === "string" ? data.detail : "Replicate could not read this prediction.",
        provider: data,
      });
      return;
    }
    response.json(data);
  } catch (error) {
    request.log.error({ err: error, predictionId: id }, "Replicate prediction status request failed");
    response.status(502).json({ error: "Replicate is temporarily unavailable." });
  }
});

router.post("/replicate/predictions/:id/cancel", async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  if (!isPredictionId(id)) {
    response.status(400).json({ error: "Invalid Replicate prediction id." });
    return;
  }

  try {
    const upstream = await connectors.proxy("replicate", `/v1/predictions/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    });
    const data = await readReplicateResponse(upstream);
    if (!upstream.ok) {
      response.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: typeof data.detail === "string" ? data.detail : "Replicate could not cancel this prediction.",
        provider: data,
      });
      return;
    }
    response.json(data);
  } catch (error) {
    request.log.error({ err: error, predictionId: id }, "Replicate prediction cancellation failed");
    response.status(502).json({ error: "Replicate is temporarily unavailable." });
  }
});

export default router;