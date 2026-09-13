import { Router, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";

const router: IRouter = Router();
const connectors = new ReplitConnectors();
const DEFAULT_MODEL_VERSION = "v3.1-20260211";

type TripoTaskData = {
  task_id?: string;
  status?: string;
  progress?: number;
  output?: unknown;
  message?: string;
  error?: unknown;
  [key: string]: unknown;
};

type TripoResponse = {
  code?: number;
  message?: string;
  suggestion?: string;
  data?: TripoTaskData;
  [key: string]: unknown;
};

type RigJob = {
  modelTaskId: string;
  rigTaskId?: string;
};

const rigTasksByModel = new Map<string, string>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTaskId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]{1,200}$/i.test(value);
}

function readError(data: TripoResponse, fallback: string) {
  if (typeof data.message === "string" && data.message.trim()) return data.message;
  if (typeof data.data?.message === "string" && data.data.message.trim()) return data.data.message;
  return fallback;
}

function encodeJob(job: RigJob) {
  return Buffer.from(JSON.stringify(job), "utf8").toString("base64url");
}

function decodeJob(value: string): RigJob | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    if (!isRecord(parsed) || !isTaskId(parsed.modelTaskId)) return null;
    if (typeof parsed.rigTaskId !== "undefined" && !isTaskId(parsed.rigTaskId)) return null;
    return {
      modelTaskId: parsed.modelTaskId,
      ...(typeof parsed.rigTaskId === "string" ? { rigTaskId: parsed.rigTaskId } : {}),
    };
  } catch {
    return null;
  }
}

async function readTripoResponse(response: Response): Promise<TripoResponse> {
  const payload = await response.json().catch(() => ({}));
  return isRecord(payload) ? payload as TripoResponse : {};
}

async function createTask(input: Record<string, unknown>) {
  const upstream = await connectors.proxy("tripo3d", "/task", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readTripoResponse(upstream);
  if (!upstream.ok || data.code !== 0 || !isTaskId(data.data?.task_id)) {
    throw new Error(readError(data, "Tripo3D could not start this task."));
  }
  return data.data.task_id;
}

async function readTask(taskId: string) {
  const upstream = await connectors.proxy("tripo3d", `/task/${encodeURIComponent(taskId)}`, {
    method: "GET",
  });
  const data = await readTripoResponse(upstream);
  if (!upstream.ok || data.code !== 0 || !data.data) {
    throw new Error(readError(data, "Tripo3D could not read this task."));
  }
  return data.data;
}

function publicStatus(status: unknown) {
  if (status === "success") return "succeeded";
  if (status === "failed" || status === "banned" || status === "expired" || status === "cancelled") {
    return "failed";
  }
  return typeof status === "string" && status ? status : "queued";
}

function taskResponse(id: string, stage: "model" | "rigging", task: TripoTaskData) {
  return {
    id,
    status: publicStatus(task.status),
    rawStatus: task.status,
    stage,
    progress: typeof task.progress === "number" ? task.progress : 0,
    output: task.output,
    error: task.error ?? (task.status === "failed" ? task.message : undefined),
  };
}

router.post("/tripo3d/rigs", async (request, response): Promise<void> => {
  const body = isRecord(request.body) ? request.body : {};
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const modelVersion = typeof body.modelVersion === "string" && body.modelVersion.trim()
    ? body.modelVersion.trim()
    : process.env.TRIPO3D_MODEL_VERSION || DEFAULT_MODEL_VERSION;
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";

  if (!prompt || prompt.length > 1024) {
    response.status(400).json({ error: "Prompt is required and must be 1024 characters or fewer." });
    return;
  }
  if (!/^[a-z0-9._-]{1,100}$/i.test(modelVersion)) {
    response.status(400).json({ error: "Model version must contain only letters, numbers, dots, underscores, or hyphens." });
    return;
  }
  if (imageUrl) {
    try {
      const parsed = new URL(imageUrl);
      if (parsed.protocol !== "https:") throw new Error("unsupported protocol");
    } catch {
      response.status(400).json({ error: "Reference image URL must be a valid HTTPS URL." });
      return;
    }
  }

  try {
    const taskInput = imageUrl
      ? {
          type: "image_to_model",
          model_version: modelVersion,
          file: { type: "image", url: imageUrl },
          texture: true,
          pbr: true,
        }
      : {
          type: "text_to_model",
          model_version: modelVersion,
          prompt,
          texture: true,
          pbr: true,
        };
    const modelTaskId = await createTask(taskInput);
    const id = encodeJob({ modelTaskId });
    response.status(201).json({
      id,
      status: "processing",
      rawStatus: "queued",
      stage: "model",
      progress: 0,
    });
  } catch (error) {
    request.log.error({ err: error, modelVersion }, "Tripo3D model task creation failed");
    response.status(502).json({ error: error instanceof Error ? error.message : "Tripo3D is temporarily unavailable." });
  }
});

router.get("/tripo3d/rigs/:id", async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  const job = decodeJob(id);
  if (!job) {
    response.status(400).json({ error: "Invalid Tripo3D rig job id." });
    return;
  }

  try {
    if (!job.rigTaskId) {
      const modelTask = await readTask(job.modelTaskId);
      if (modelTask.status === "success") {
        const existingRigTaskId = rigTasksByModel.get(job.modelTaskId);
        const rigTaskId = existingRigTaskId || await createTask({
          type: "animate_rig",
          original_model_task_id: job.modelTaskId,
          rig_type: "biped",
        });
        rigTasksByModel.set(job.modelTaskId, rigTaskId);
        const rigJobId = encodeJob({ modelTaskId: job.modelTaskId, rigTaskId });
        response.json({
          id: rigJobId,
          status: "processing",
          rawStatus: "queued",
          stage: "rigging",
          progress: 0,
        });
        return;
      }
      response.json(taskResponse(id, "model", modelTask));
      return;
    }

    const rigTask = await readTask(job.rigTaskId);
    response.json(taskResponse(id, "rigging", rigTask));
  } catch (error) {
    request.log.error({ err: error, jobId: id }, "Tripo3D rig task status request failed");
    response.status(502).json({ error: error instanceof Error ? error.message : "Tripo3D is temporarily unavailable." });
  }
});

export default router;