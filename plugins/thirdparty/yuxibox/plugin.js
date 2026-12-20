export const meta = {
  apiVersion: 1,
  key: "yuxibox",
  name: { en: "YuxiBox", zh: "YuxiBox" },
  icon: "text:YX",
  description: {
    en: "Video generation through the YuxiBox gateway",
    zh: "通过 YuxiBox 网关生成视频",
  },
  version: "1.0.2",
  author: { name: "new-api" },
  baseUrl: "https://yuxibox.xyz",
  models: ["wan-3.0"],
  fetchMode: "per_task",
  upstreams: ["vendor"],
  protocols: ["openai_video"],
  usageSchema: {
    resolution: {
      enum: ["480p", "720p"],
      enumLabels: { "480p": { en: "480p", zh: "480p" }, "720p": { en: "720p", zh: "720p" } },
      description: { en: "Output resolution", zh: "输出分辨率" },
    },
    video_count: {
      type: "number",
      unit: "count",
      unitLabel: { en: "video", zh: "条" },
      description: { en: "Video generation unit price", zh: "视频生成单价" },
    },
  },
};

// YuxiBox publishes no parameter documentation for wan-3.0; these limits come
// from its model square card: 480p runs 4-20s, 720p runs 4-10s, at most 10
// reference images and 5 reference audios, and no reference video.
const MODELS = {
  "wan-3.0": {
    resolutions: ["480p", "720p"],
    minSeconds: 4,
    maxSeconds: { "480p": 20, "720p": 10 },
    maxImages: 10,
    maxAudios: 5,
    imageField: "reference_images",
    audioField: "reference_audios",
  },
};

const STATUSES = {
  queued: "QUEUED",
  pending: "QUEUED",
  submitted: "QUEUED",
  processing: "IN_PROGRESS",
  running: "IN_PROGRESS",
  in_progress: "IN_PROGRESS",
  completed: "SUCCESS",
  succeeded: "SUCCESS",
  failed: "FAILURE",
  failure: "FAILURE",
  cancelled: "FAILURE",
  canceled: "FAILURE",
  timeout: "FAILURE",
};

const SIZES = {
  "854x480": "480p",
  "832x480": "480p",
  "480x854": "480p",
  "480x832": "480p",
  "1280x720": "720p",
  "720x1280": "720p",
};

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function modelLimits(name) {
  return MODELS[trimmed(name)] || MODELS["wan-3.0"];
}

function resolutionOf(req, limits) {
  let resolution = trimmed(req.resolution).toLowerCase();
  const size = trimmed(req.size);
  if (!resolution && size) resolution = SIZES[size.toLowerCase()] || "";
  if (!resolution) resolution = "480p";
  if (!limits.resolutions.includes(resolution)) {
    throw new Error("wan-3.0 supports 480p and 720p only; " + resolution + " is not available");
  }
  return resolution;
}

function secondsOf(req, limits, resolution) {
  const raw = req.seconds === undefined ? req.duration : req.seconds;
  if (raw === undefined || raw === null || raw === "") return undefined;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || !Number.isInteger(seconds)) {
    throw new Error("seconds must be a whole number of seconds");
  }
  if (seconds === -1) {
    throw new Error("wan-3.0 automatic duration (-1) is not supported by this gateway; send 4-20 seconds");
  }
  const longest = limits.maxSeconds[resolution];
  if (seconds < limits.minSeconds || seconds > longest) {
    throw new Error(
      "wan-3.0 accepts " + limits.minSeconds + "-" + longest + " seconds at " + resolution + "; got " + seconds,
    );
  }
  return seconds;
}

function httpsAssets(value, field, limit) {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  const urls = [];
  for (const item of items) {
    let url = item;
    if (url && typeof url === "object" && !Array.isArray(url)) url = url.url;
    url = trimmed(url);
    if (!url) continue;
    if (!/^https:\/\//i.test(url)) throw new Error(field + " accepts public HTTPS URLs only");
    if (!urls.includes(url)) urls.push(url);
  }
  if (urls.length > limit) throw new Error(field + " accepts at most " + limit + " URLs");
  return urls;
}

function normalizeRequest(model, req) {
  const limits = modelLimits(model);
  const prompt = trimmed(req.prompt);
  if (!prompt) throw new Error("prompt is required");

  if (req.n !== undefined && req.n !== null && Number(req.n) !== 1) {
    throw new Error("wan-3.0 generates one video per request; n must be 1");
  }

  const resolution = resolutionOf(req, limits);
  const body = { model: model, prompt: prompt, resolution: resolution };

  const seconds = secondsOf(req, limits, resolution);
  if (seconds !== undefined) body.seconds = seconds;

  const ratio = trimmed(req.ratio) || trimmed(req.aspect_ratio);
  if (ratio) body.ratio = ratio;

  const images = httpsAssets(
    req.reference_images !== undefined
      ? req.reference_images
      : req.images !== undefined
        ? req.images
        : req.image_urls !== undefined
          ? req.image_urls
          : req.input_reference !== undefined
            ? req.input_reference
            : req.image,
    "reference image",
    limits.maxImages,
  );
  if (images.length) body[limits.imageField] = images;

  const audios = httpsAssets(
    req.reference_audios !== undefined
      ? req.reference_audios
      : req.audios !== undefined
        ? req.audios
        : req.audio_urls,
    "reference audio",
    limits.maxAudios,
  );
  if (audios.length) body[limits.audioField] = audios;

  for (const field of ["reference_videos", "videos", "video_urls"]) {
    const videos = httpsAssets(req[field], "reference video", 1);
    if (videos.length) throw new Error("wan-3.0 does not support reference video");
  }

  for (const flag of ["watermark", "prompt_extend", "generate_audio", "audio"]) {
    if (typeof req[flag] === "boolean") body[flag] = req[flag];
  }
  if (Number.isInteger(req.seed)) body.seed = req.seed;

  return { body: body, action: images.length ? "image_to_video" : "text_to_video" };
}

function videoURL(body) {
  const candidates = [trimmed(body.video_url), trimmed(body.download_url)];
  for (const candidate of candidates) {
    if (/^https:\/\//i.test(candidate) && !candidate.includes("@")) return candidate;
  }
  return "";
}

export function buildSubmitRequest(ctx) {
  const request = normalizeRequest(ctx.upstreamModel || ctx.model, ctx.requestBody || {});
  return {
    url: ctx.baseUrl + "/v1/videos",
    method: "POST",
    headers: {
      Authorization: "Bearer " + ctx.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: request.body,
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = resp.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("YuxiBox returned an unexpected body");
  const taskId = trimmed(body.id) || trimmed(body.task_id);
  if (!taskId) throw new Error("YuxiBox did not return a task id");
  return { taskId: taskId, taskData: body };
}

export function extractUsage(ctx) {
  const requestBody = ctx.requestBody || {};
  const resolution = trimmed(requestBody.resolution).toLowerCase();
  return {
    resolution: resolution === "720p" ? "720p" : "480p",
    video_count: 1,
  };
}

export function extractUsageOnComplete() {
  return {};
}

export function buildQueryRequest(ctx) {
  return {
    url: ctx.baseUrl + "/v1/videos/" + encodeURIComponent(ctx.taskId),
    method: "GET",
    headers: { Authorization: "Bearer " + ctx.apiKey, Accept: "application/json" },
  };
}

export function parseTaskResult(ctx, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { status: "UNKNOWN", reason: "YuxiBox returned an unexpected body" };
  }
  const status = STATUSES[trimmed(body.status).toLowerCase()];
  if (!status) return { status: "UNKNOWN", reason: "unrecognized status: " + trimmed(body.status) };
  const result = { status: status };
  const progress = Number(body.progress);
  if (Number.isFinite(progress) && progress > 0 && progress < 100) result.progress = Math.round(progress) + "%";
  if (status === "FAILURE") {
    result.reason = trimmed(body.error && body.error.message) || trimmed(body.fail_reason) || "video generation failed";
  }
  return result;
}

export function listArtifacts(task) {
  return task.status === "SUCCESS" ? [{ key: "video", type: "video", mimeType: "video/mp4" }] : [];
}

function refreshedVideoURL(ctx) {
  try {
    const response = utils.fetch({
      url: ctx.baseUrl + "/v1/videos/" + encodeURIComponent(ctx.upstreamTaskId),
      headers: { Authorization: "Bearer " + ctx.apiKey, Accept: "application/json" },
    });
    if (!response || response.status !== 200 || !response.body || typeof response.body !== "object") return "";
    return videoURL(response.body);
  } catch (error) {
    return "";
  }
}

export function buildContentRequest(ctx) {
  if (ctx.artifactKey !== "video") throw new Error("artifact_not_found");
  // yuxibox hands out a signed short link that needs no credential, so the host
  // may follow its cross-origin redirect; /content needs the channel key and
  // must not leave the channel origin, which stays the fallback.
  const signed = refreshedVideoURL(ctx) || videoURL((ctx && ctx.data) || {});
  if (signed) return { url: signed, method: "GET", credentialless: true };
  return {
    url: ctx.baseUrl + "/v1/videos/" + encodeURIComponent(ctx.upstreamTaskId) + "/content",
    method: "GET",
    headers: { Authorization: "Bearer " + ctx.apiKey },
  };
}

function renderTask(ctx, task) {
  const output = {
    id: task.task_id,
    object: "video",
    model: "",
    status: task.status === "SUCCESS" ? "completed" : task.status === "FAILURE" ? "failed" : task.status === "IN_PROGRESS" ? "in_progress" : "queued",
    progress: Number(String(task.progress || "0").replace("%", "")),
    created_at: Number(task.created_at || 0),
  };
  const completedAt = Number(task.finished_at || task.updated_at || 0);
  if (completedAt > 0) output.completed_at = completedAt;
  if (task.status === "FAILURE") {
    output.error = { code: "video_generation_failed", message: task.fail_reason || "video generation failed" };
  }
  return output;
}

export const protocols = {
  openai_video: {
    decodeRequest: function (ctx) {
      if (!ctx.body || ctx.body.kind !== "json") {
        throw new Error("JSON body required; wan-3.0 takes public HTTPS asset URLs, not file uploads");
      }
      const req = ctx.body.value;
      if (!req || typeof req !== "object" || Array.isArray(req)) throw new Error("request body must be a JSON object");
      const request = normalizeRequest(ctx.upstreamModel || ctx.model, req);
      return { kind: "submit", model: ctx.model, action: request.action, requestBody: request.body };
    },
    render: renderTask,
  },
};
