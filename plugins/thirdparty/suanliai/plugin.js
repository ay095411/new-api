// Map each public channel model to a billing profile in model_mapping.
// The public name doubles as the vendor ID unless upstreamModels overrides it.
const perVideo = "suanliai-video";
const perSecond = "suanliai-video-second";
const perResolution = "suanliai-video-resolution";
const perSecondResolution = "suanliai-video-second-resolution";
const profiles = [perVideo, perSecond, perResolution, perSecondResolution];

const priceLabel = { en: "Video generation unit price", zh: "视频生成单价" };
const videoCount = { type: "number", unit: "count", unitLabel: { en: "video", zh: "条" }, description: priceLabel };
const seconds = { type: "number", unit: "second", description: priceLabel };
const resolution = {
  enum: ["480p", "720p", "1080p", "1440p", "2160p", "2k", "4k", "540p", "768p", "8k"],
  description: { en: "Output video resolution", zh: "输出视频分辨率" },
};
const resolutionPattern = "(" + resolution.enum.join("|").replace(/p/g, "[pP]").replace(/k/g, "[kK]") + ")";

export const meta = {
  apiVersion: 1,
  key: "suanliai",
  name: { en: "Suanli AI", zh: "算力 AI" },
  description: { en: "Generate videos through Suanli AI", zh: "通过算力 AI 生成视频" },
  icon: "text:SL",
  version: "2.1.1",
  author: { name: "Community" },
  baseUrl: "https://suanliai.top",
  models: profiles,
  channelConfig: {
    type: "object",
    properties: {
      upstreamModels: {
        type: "object",
        title: { en: "Upstream model by public name", zh: "按对外名称配置上游模型" },
        additionalProperties: { type: "string", minLength: 1, title: { en: "Upstream model ID", zh: "上游模型 ID" } },
      },
      resolutions: {
        type: "object",
        title: { en: "Allowed resolutions by public model name", zh: "按对外模型名称配置可用分辨率" },
        description: { en: "Comma-separated resolutions for resolution pricing, first value is the default", zh: "分辨率计费时可用的分辨率，用英文逗号分隔，首项为默认值" },
        additionalProperties: {
          type: "string",
          title: { en: "Allowed resolutions", zh: "可用分辨率" },
          examples: ["480p,720p,768p"],
          pattern: "^\\s*" + resolutionPattern + "(\\s*,\\s*" + resolutionPattern + ")*\\s*$",
        },
      },
    },
  },
  fetchMode: "per_task",
  upstreams: ["vendor"],
  protocols: ["openai_video"],
  usageSchema: { video_count: videoCount },
  usageProfiles: [
    { models: [perResolution], schema: { resolution, video_count: videoCount } },
    { models: [perSecond], schema: { seconds } },
    { models: [perSecondResolution], schema: { resolution, seconds } },
  ],
};

const fields = ["model", "prompt", "seconds", "duration", "size", "aspect_ratio", "resolution", "images", "videos", "audios", "prompt_extend", "n", "stream"];

function httpsURL(value) {
  return typeof value === "string" && /^https:\/\/[a-z0-9.-]+(:[0-9]+)?([/?][^\s\\#]*)?$/i.test(value);
}

function secondsOf(value) {
  const seconds = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : value;
  // Plugin API v1 second facts are capped at relaycommon.MaxTaskDurationSeconds.
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600 ? seconds : null;
}

function billedBySecond(profile) {
  return profile === perSecond || profile === perSecondResolution;
}

function pricedByResolution(profile) {
  return profile === perResolution || profile === perSecondResolution;
}

function videoRequest(profile, req) {
  if (!profiles.includes(profile)) throw new Error("map the channel model to a Suanli AI video billing profile");
  if (!req || typeof req !== "object" || Array.isArray(req)) throw new Error("JSON object required");
  for (const field of Object.keys(req)) {
    if (!fields.includes(field)) throw new Error("unsupported video request field: " + field);
  }
  if (req.n !== undefined && req.n !== 1) throw new Error("only one video per task is supported");
  if (req.stream !== undefined && req.stream !== false) throw new Error("streaming is not supported");
  if (typeof req.prompt !== "string" || !req.prompt.trim()) throw new Error("prompt is required");
  if (req.seconds !== undefined && req.duration !== undefined) throw new Error("use either seconds or duration");
  const raw = req.seconds === undefined ? req.duration : req.seconds;
  const body = { prompt: req.prompt.trim() };
  if (raw !== undefined || billedBySecond(profile)) {
    body.seconds = secondsOf(raw === undefined ? 5 : raw);
    if (body.seconds === null) throw new Error("seconds must be an integer from 1 to 3600");
  }
  if (req.resolution !== undefined) {
    if (typeof req.resolution !== "string" || !/^[1-9]\d{0,4}[pk]$/i.test(req.resolution)) throw new Error("invalid resolution");
    body.resolution = req.resolution.toLowerCase();
    if (pricedByResolution(profile) && !resolution.enum.includes(body.resolution)) {
      throw new Error("unpriced resolution");
    }
  }
  if (req.size !== undefined && req.aspect_ratio !== undefined) throw new Error("use either size or aspect_ratio");
  const ratio = req.aspect_ratio === undefined ? req.size : req.aspect_ratio;
  if (ratio !== undefined) {
    if (typeof ratio !== "string" || !/^[1-9]\d*:[1-9]\d*$/.test(ratio)) throw new Error("invalid aspect ratio");
    body.aspect_ratio = ratio;
  }
  for (const key of ["images", "videos", "audios"]) {
    const refs = req[key];
    if (refs === undefined) continue;
    if (!Array.isArray(refs) || !refs.every(httpsURL)) {
      throw new Error(key + " must be an array of HTTPS URLs");
    }
    if (refs.length) body[key] = refs;
  }
  if (req.prompt_extend !== undefined) {
    if (typeof req.prompt_extend !== "boolean") throw new Error("prompt_extend must be a boolean");
    body.prompt_extend = req.prompt_extend;
  }
  return body;
}

// Decode precedes channel selection. Apply the selected model's default only
// here so billing and the vendor request always use the same resolution.
function channelVideoRequest(ctx) {
  const profile = ctx.upstreamModel || ctx.model;
  const body = videoRequest(profile, ctx.requestBody);
  if (!pricedByResolution(profile)) return body;
  const lists = ctx.config && ctx.config.resolutions;
  if (lists !== undefined && (!lists || typeof lists !== "object" || Array.isArray(lists))) {
    throw new Error("invalid channel resolutions");
  }
  let allowed = resolution.enum;
  if (lists && Object.prototype.hasOwnProperty.call(lists, ctx.model)) {
    const list = lists[ctx.model];
    if (typeof list !== "string") throw new Error("invalid channel resolutions");
    allowed = list.split(",").map(value => value.trim().toLowerCase());
    if (!allowed.every(value => resolution.enum.includes(value))) throw new Error("invalid channel resolutions");
  }
  if (!body.resolution) body.resolution = allowed[0];
  if (!allowed.includes(body.resolution)) throw new Error("resolution must be one of " + allowed.join(", "));
  return body;
}

function vendorRequest(ctx, method, path) {
  if (!httpsURL(ctx.baseUrl) || /[?]/.test(ctx.baseUrl)) throw new Error("an HTTPS channel base URL is required");
  if (!ctx.apiKey) throw new Error("missing Suanli AI channel key");
  return {
    url: ctx.baseUrl.replace(/\/+$/, "") + "/v1/videos" + path,
    method,
    headers: { Authorization: "Bearer " + ctx.apiKey },
  };
}

export function buildSubmitRequest(ctx) {
  if (ctx.files && ctx.files.length) throw new Error("use HTTPS reference URLs instead of file uploads");
  // Decode runs before channel selection. Only the selected channel can supply
  // a vendor ID. Keep the mapped profile for the host's pricing and polling.
  const ids = ctx.config && ctx.config.upstreamModels;
  const id = ids && Object.prototype.hasOwnProperty.call(ids, ctx.model) ? ids[ctx.model] : ctx.model;
  if (typeof id !== "string" || !id.trim() || profiles.includes(id.trim())) throw new Error("configure an upstream video model ID");
  const request = vendorRequest(ctx, "POST", "");
  request.headers["Content-Type"] = "application/json";
  request.body = channelVideoRequest(ctx);
  request.body.model = id.trim();
  return request;
}

export function extractUsage(ctx) {
  const profile = ctx.upstreamModel || ctx.model;
  const body = channelVideoRequest(ctx);
  const facts = billedBySecond(profile) ? { seconds: body.seconds } : { video_count: 1 };
  if (pricedByResolution(profile)) facts.resolution = body.resolution;
  return facts;
}

export function extractUsageOnComplete(ctx, result, body) {
  // Keep the submission facts unless a successful per-second task reports a
  // valid output duration. Reference media lengths are not output usage.
  if (!billedBySecond(ctx.upstreamModel || ctx.model) || result.status !== "SUCCESS" || !body) return {};
  const seconds = secondsOf(body.seconds === undefined ? body.duration : body.seconds);
  return seconds === null ? {} : { seconds };
}

function taskPath(id) {
  if (typeof id !== "string" || !/^[a-z0-9_-]+$/i.test(id)) throw new Error("invalid Suanli AI task id");
  return "/" + id;
}

export function parseSubmitResponse(ctx, resp) {
  const taskId = resp.body && (resp.body.task_id || resp.body.id);
  taskPath(taskId);
  return { taskId, taskData: {} };
}

export function buildQueryRequest(ctx) {
  return vendorRequest(ctx, "GET", taskPath(ctx.taskId));
}

export function parseTaskResult(ctx, body) {
  if (!body || typeof body.status !== "string" || (body.task_id && body.task_id !== ctx.taskId)) return { status: "UNKNOWN" };
  const status = body.status.trim().toLowerCase();
  if (["failed", "failure", "cancelled", "canceled", "error", "rejected"].includes(status)) {
    return { status: "FAILURE", reason: "Video generation failed" };
  }
  if (status === "completed" || status === "success" || status === "succeeded") {
    const delivery = typeof body.delivery_status === "string" ? body.delivery_status.trim().toLowerCase() : "";
    if (["archiving", "pending", "downloading", "uploading"].includes(delivery)) {
      return { status: "IN_PROGRESS", progress: "99%" };
    }
    if (delivery && delivery !== "ready" && !delivery.endsWith("_ready") && delivery !== "direct") {
      return { status: "UNKNOWN" };
    }
    return { status: "SUCCESS" };
  }
  const queued = ["queued", "not_start", "pending", "submitted"].includes(status);
  const running = ["in_progress", "processing", "running"].includes(status);
  if (!queued && !running) return { status: "UNKNOWN" };
  const result = { status: queued ? "QUEUED" : "IN_PROGRESS" };
  const progress = Number(body.progress);
  if (Number.isFinite(progress) && progress > 0) result.progress = Math.min(99, Math.round(progress)) + "%";
  return result;
}

export function listArtifacts(task) {
  return task.status === "SUCCESS" ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

export function buildContentRequest(ctx) {
  if (ctx.artifactKey !== "video") throw new Error("artifact_not_found");
  const method = ctx.clientRequest && ctx.clientRequest.method === "HEAD" ? "HEAD" : "GET";
  const data = ctx.data || {};
  for (const url of [data.download_url, data.video_url, data.result_url, data.url]) {
    if (httpsURL(url)) return { url, method, credentialless: true };
  }
  return vendorRequest(ctx, method, taskPath(ctx.upstreamTaskId) + "/content");
}

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body with HTTPS references required");
      const req = videoRequest(ctx.upstreamModel || ctx.model, ctx.body.value);
      const action = req.videos ? "video_to_video" : req.images ? "image_to_video" : "text_to_video";
      return { kind: "submit", model: ctx.model, action, requestBody: req };
    },
    render(ctx, task) {
      // The host adds the public OpenAI fields. Never expose the raw poll body.
      if (task.status === "FAILURE") return { error: { code: "video_generation_failed", message: "Video generation failed" } };
      return {};
    },
  },
};
