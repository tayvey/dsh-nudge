window.__ModuleLoader__.load({ id: "dsh-nudge", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var React = __toESM(require("react"), 1);

// src/settings.ts
var entryId = "dsh-nudge";
var reminderPath = "/api/dsh-nudge/reminders";
var toneIds = ["soft", "wood", "rise", "fall", "drop", "harp", "classic"];
var toneLabels = {
  soft: "\u8F7B\u67D4\u53CC\u97F3",
  wood: "\u6728\u8D28\u53CC\u54CD",
  rise: "\u8F7B\u5FEB\u4E0A\u626C",
  fall: "\u4F4E\u97F3\u4E0B\u884C",
  drop: "\u6C34\u6EF4",
  harp: "\u4E09\u97F3\u8F7B\u62E8",
  classic: "\u539F\u7248\u5355\u97F3"
};
var categories = [
  { id: "success", label: "\u5B8C\u6210", hint: "\u672C\u8F6E\u56DE\u590D\u7ED3\u675F\u6216\u76EE\u6807\u5B8C\u6210" },
  { id: "approval", label: "\u5BA1\u6279", hint: "\u9700\u8981\u6388\u6743\u6216\u5BA1\u9605\u8BA1\u5212" },
  { id: "question", label: "\u63D0\u95EE", hint: "\u9700\u8981\u56DE\u7B54\u95EE\u9898\u6216\u9009\u62E9\u9009\u9879" },
  { id: "error", label: "\u5F02\u5E38", hint: "\u6267\u884C\u5931\u8D25\u3001\u53D7\u963B\u6216\u8FBE\u5230\u8F93\u51FA\u4E0A\u9650" }
];
var defaultTones = {
  success: "soft",
  approval: "wood",
  question: "rise",
  error: "fall"
};

// src/tones.ts
var rate = 22050;
var instruments = {
  felt: [[1, 1, 7.8], [2, 0.16, 14], [3, 0.035, 24]],
  wood: [[1, 1, 23], [1.49, 0.35, 32], [2.74, 0.38, 58], [4.15, 0.12, 70]],
  bell: [[1, 1, 8.6], [2.01, 0.22, 13], [3.99, 0.08, 19]],
  round: [[1, 1, 7], [2, 0.31, 10], [3.01, 0.09, 14]],
  water: [[1, 1, 12], [2, 0.08, 21]],
  pluck: [[1, 1, 10], [2, 0.35, 17], [3, 0.18, 29], [4, 0.1, 36]],
  classic: [[1, 0.8, 8], [1.5, 0.2, 8]]
};
var scores = {
  soft: { voice: "felt", attack: 0.014, duration: 0.79, notes: [[0, 659.26, 0.8], [0.165, 523.25, 1]] },
  wood: { voice: "wood", attack: 3e-3, duration: 0.44, notes: [[0, 493.88, 1], [0.18, 493.88, 0.84]] },
  rise: { voice: "bell", attack: 8e-3, duration: 0.68, notes: [[0, 523.25, 0.86], [0.135, 783.99, 0.85]] },
  fall: { voice: "round", attack: 0.01, duration: 0.87, notes: [[0, 392, 0.95], [0.205, 293.66, 1]] },
  drop: { voice: "water", attack: 6e-3, duration: 0.41, notes: [[0, 880, 1]] },
  harp: { voice: "pluck", attack: 4e-3, duration: 0.82, notes: [[0, 440, 1], [0.12, 554.37, 0.86], [0.24, 659.26, 0.83]] },
  classic: { voice: "classic", attack: 8e-3, duration: 0.45, notes: [[0, 880, 0.8]] }
};
function createChime(audio, tone) {
  const { voice, attack, duration, notes } = scores[tone];
  const buffer = audio.createBuffer(1, Math.round(rate * duration), rate);
  const samples = buffer.getChannelData(0);
  for (const [start, frequency, level] of notes) {
    const offset = Math.round(rate * start);
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate;
      const envelope = Math.min(1, t / attack, (samples.length - 1 - i) / 440);
      const cycles = frequency * t + (voice === "water" ? 8 * Math.expm1(-45 * t) : 0);
      let value = 0;
      for (const [ratio, weight, decay] of instruments[voice]) {
        value += weight * Math.sin(2 * Math.PI * cycles * ratio) * Math.exp(-decay * t);
      }
      samples[i] = samples[i] + value * level * envelope;
    }
  }
  if (tone !== "classic") {
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    const scale = (voice === "wood" ? 0.88 : 0.66) / peak;
    for (let i = 0; i < samples.length; i++) samples[i] = samples[i] * scale;
  }
  return buffer;
}

// src/delivery.ts
var toastHelp = "\u8BF7\u68C0\u67E5 Windows \u4E2D DSH NEXT \u7684\u901A\u77E5\u6A2A\u5E45\u6743\u9650\u548C\u514D\u6253\u6270\u8BBE\u7F6E\u3002";
function createDelivery() {
  const desktop = window.location.protocol === "dsh-app:";
  let audio;
  const chimes = /* @__PURE__ */ new Map();
  let resuming;
  let disposed = false;
  let status = {};
  const subscribers = /* @__PURE__ */ new Set();
  const notifications = /* @__PURE__ */ new Set();
  function report(channel, message) {
    if (disposed || status[channel] === message) return;
    status = { ...status, [channel]: message };
    for (const update of subscribers) update();
  }
  async function play(volume, tone, preview = false) {
    if (disposed || volume <= 0) return;
    try {
      audio ??= new window.AudioContext();
      if (audio.state === "suspended") {
        if (resuming && !preview) return;
        report("sound", "\u8BF7\u70B9\u51FB\u4EFB\u4E00\u884C\u7684\u8BD5\u542C\u6309\u94AE\u542F\u7528\u63D0\u793A\u97F3\u3002");
        const start = performance.now();
        const attempt = audio.resume();
        resuming = attempt;
        try {
          await attempt;
          if (disposed || attempt !== resuming) return;
          report("sound");
          if (performance.now() - start > 1500) return;
        } finally {
          if (resuming === attempt) resuming = void 0;
        }
      }
      if (audio.state !== "running") throw new Error("audio unavailable");
      let chime = chimes.get(tone);
      if (!chime) {
        chime = createChime(audio, tone);
        chimes.set(tone, chime);
      }
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      gain.gain.value = Math.min(volume, 100) / 100;
      source.buffer = chime;
      source.connect(gain);
      gain.connect(audio.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      report("sound");
    } catch {
      report("sound", "\u63D0\u793A\u97F3\u64AD\u653E\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u97F3\u9891\u8BBE\u5907\u548C\u5E94\u7528\u97F3\u91CF\u3002");
    }
  }
  async function show(toast, preview = false) {
    if (disposed) return;
    const NativeNotification = window.Notification;
    if (!NativeNotification) return report("toast", "\u5F53\u524D\u7A97\u53E3\u4E0D\u652F\u6301\u7CFB\u7EDF\u901A\u77E5\u3002");
    try {
      let permission = NativeNotification.permission;
      if (permission === "default" && (preview || desktop)) {
        permission = await NativeNotification.requestPermission();
      }
      if (disposed) return;
      if (permission === "default") return report("toast", "\u8BF7\u70B9\u51FB\u300C\u6D4B\u8BD5\u901A\u77E5\u300D\u5E76\u5141\u8BB8\u53D1\u9001\u901A\u77E5\u3002");
      if (permission !== "granted") return report("toast", "\u5F53\u524D\u7A97\u53E3\u672A\u83B7\u901A\u77E5\u6743\u9650\u3002" + toastHelp);
      const notification = new NativeNotification(toast.title, { body: toast.body, silent: true });
      notifications.add(notification);
      if (preview) notification.onshow = () => report("toast", "\u7CFB\u7EDF\u5DF2\u63A5\u6536\u6D4B\u8BD5\u901A\u77E5\u3002\u82E5\u672A\u770B\u5230\u6A2A\u5E45\uFF0C" + toastHelp);
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
      notification.onclose = () => notifications.delete(notification);
      notification.onerror = () => {
        notifications.delete(notification);
        report("toast", "\u7CFB\u7EDF\u672A\u80FD\u663E\u793A\u901A\u77E5\u3002" + toastHelp);
      };
      report("toast", preview ? "\u5DF2\u8BF7\u6C42\u53D1\u9001\u6D4B\u8BD5\u901A\u77E5\u3002\u82E5\u672A\u51FA\u73B0\uFF0C" + toastHelp : void 0);
    } catch {
      report("toast", "\u53D1\u9001\u901A\u77E5\u5931\u8D25\u3002" + toastHelp);
    }
  }
  function deliver(output) {
    if (output.toast) void show(output.toast);
    if (output.volume > 0) void play(output.volume, output.tone ?? "classic");
  }
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let retry;
  let delay = 1e3;
  async function connect() {
    try {
      const url = new URL(reminderPath.slice(1), document.baseURI);
      if (desktop) url.searchParams.set("desktop", "1");
      const response = await window.fetch(url, { signal, cache: "no-store", mode: "same-origin" });
      if (response.status === 403) return report("connection", "\u4EC5\u4F1A\u8BDD\u6240\u6709\u8005\u53EF\u4EE5\u63A5\u6536\u4EFB\u52A1\u63D0\u9192\u3002");
      if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
        throw new Error("reminder feed unavailable");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      try {
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (signal.aborted || done) break;
          delay = 1e3;
          report("connection");
          const lines = (pending + value).split("\n");
          pending = lines.pop();
          for (const line of lines) {
            if (line) deliver(JSON.parse(line));
          }
        }
      } finally {
        await reader.cancel().catch(() => {
        });
      }
    } catch {
    }
    if (signal.aborted) return;
    report("connection", "\u4EFB\u52A1\u63D0\u9192\u8FDE\u63A5\u5DF2\u65AD\u5F00\uFF0C\u6B63\u5728\u91CD\u8FDE\u3002");
    retry = window.setTimeout(connect, delay);
    delay = Math.min(15e3, 2 * delay);
  }
  return {
    start() {
      void connect();
      return () => {
        disposed = true;
        lifetime.abort();
        window.clearTimeout(retry);
        for (const notification of notifications) notification.close();
        notifications.clear();
        if (audio) void audio.close().catch(() => {
        });
      };
    },
    getSnapshot: () => status,
    subscribe(update) {
      subscribers.add(update);
      return () => subscribers.delete(update);
    },
    previewSound: (volume, tone) => play(volume, tone, true),
    testToast: () => show({ title: "dsh \xB7 \u4EFB\u52A1\u63D0\u9192", body: "\u8FD9\u662F\u4E00\u6761\u6D4B\u8BD5\u901A\u77E5\u3002" }, true)
  };
}

// src/updates.ts
var currentVersion = "0.3.1";
var repository = "tayvey/dsh-nudge";
var api = "https://api.github.com/repos/" + repository;
var commitPattern = /^[0-9a-f]{40}$/;
var versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
var sourcePattern = /^(?:github:|git@github\.com:|(?:git\+)?(?:https?|ssh|git):\/\/(?:git@)?github\.com\/)tayvey\/dsh-nudge(?:\.git)?#[0-9a-f]{40}$/i;
var CheckError = class extends Error {
};
function parts(version) {
  if (!versionPattern.test(version)) {
    throw new CheckError("\u6682\u65F6\u65E0\u6CD5\u8BC6\u522B GitHub \u4E0A\u7684\u7248\u672C\u53F7\u3002");
  }
  const values = version.split(".").map(Number);
  if (!values.every(Number.isSafeInteger)) throw new CheckError("\u7248\u672C\u53F7\u65E0\u6548\u3002");
  return values;
}
function compareVersions(version, installed) {
  const left = parts(version);
  const right = parts(installed);
  const first = left.findIndex((part, index) => part !== right[index]);
  return first === -1 ? 0 : left[first] - right[first];
}
async function github(path, signal, { raw = false, optional = false } = {}) {
  const response = await window.fetch(api + path, {
    signal,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" }
  });
  if (optional && response.status === 404) return null;
  if (response.status === 403 || response.status === 429) {
    throw new CheckError("GitHub \u6682\u65F6\u9650\u5236\u4E86\u8BBF\u95EE\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002");
  }
  if (!response.ok) throw new CheckError("GitHub \u8FD4\u56DE HTTP " + response.status + "\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002");
  return response.json();
}
async function stableTags(signal) {
  const versions = /* @__PURE__ */ new Map();
  for (let page = 1; ; page++) {
    const tags = await github("/tags?per_page=100&page=" + page, signal);
    if (!Array.isArray(tags)) throw new CheckError("\u65E0\u6CD5\u8BFB\u53D6 GitHub \u7248\u672C\u6807\u7B7E\u3002");
    for (const tag of tags) {
      if (typeof tag?.name !== "string") throw new CheckError("\u65E0\u6CD5\u8BC6\u522B GitHub \u7248\u672C\u6807\u7B7E\u3002");
      const version = tag.name.replace(/^v/, "");
      if (!versionPattern.test(version) || versions.has(version)) continue;
      versions.set(version, { name: tag.name, version, sha: tag.commit?.sha });
    }
    if (tags.length < 100) break;
  }
  return [...versions.values()].sort((a, b) => compareVersions(b.version, a.version));
}
async function readNotes(tag, signal) {
  const release = await github("/releases/tags/" + tag.name, signal, { optional: true });
  if (release && release.tag_name !== tag.name) throw new CheckError("\u66F4\u65B0\u8BF4\u660E\u4E0E\u6240\u9009\u7248\u672C\u4E0D\u4E00\u81F4\u3002");
  if (typeof release?.body === "string" && release.body.trim()) return release.body.trim();
  const ref = await github("/git/ref/tags/" + tag.name, signal);
  if (ref?.object?.type === "commit") return "";
  if (ref?.object?.type !== "tag" || !commitPattern.test(ref.object.sha)) {
    throw new CheckError("\u65E0\u6CD5\u8BFB\u53D6\u7248\u672C\u6807\u7B7E\u3002");
  }
  const annotation = await github("/git/tags/" + ref.object.sha, signal);
  if (annotation?.tag !== tag.name || annotation.object?.type !== "commit" || annotation.object.sha !== tag.sha) {
    throw new CheckError("\u7248\u672C\u6807\u7B7E\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u91CD\u65B0\u68C0\u67E5\u66F4\u65B0\u3002");
  }
  const text = typeof annotation.message === "string" ? annotation.message.trim() : "";
  const [title, ...body] = text.split(/\r?\n/);
  return title === entryId + " " + tag.name || title === tag.name ? body.join("\n").trim() : text;
}
var reinstall = "\u5F53\u524D\u5B89\u88C5\u65B9\u5F0F\u4E0D\u652F\u6301\u76F4\u63A5\u66F4\u65B0\u3002\u8BF7\u5148\u590D\u5236\u65B0\u7248\u5730\u5740\uFF0C\u5728\u300C\u63D2\u4EF6\u300D\u4E2D\u5378\u8F7D\u65E7\u7248\uFF0C\u518D\u7528\u6B64\u5730\u5740\u5B89\u88C5\u3002";
function createUpdates(manager) {
  let state = { phase: "idle", message: "" };
  const listeners = /* @__PURE__ */ new Set();
  const lifetime = new AbortController();
  let cached;
  function publish(next) {
    if (lifetime.signal.aborted) return;
    state = next;
    for (const listener of listeners) listener();
  }
  function message(text) {
    publish({ phase: "message", message: text });
  }
  async function latest() {
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(1e4)]);
    const tags = await stableTags(signal);
    const tag = tags[0];
    let sha = tag?.sha;
    if (!tag) {
      const ref = await github("/git/ref/heads/main", signal);
      if (ref?.object?.type === "commit") sha = ref.object.sha;
    }
    if (typeof sha !== "string" || !commitPattern.test(sha)) {
      throw new CheckError("\u65E0\u6CD5\u786E\u8BA4 GitHub \u4E0A\u7684\u6700\u65B0\u63D0\u4EA4\u3002");
    }
    const spec = "github:" + repository + "#" + sha;
    const source = tag ? "\u6B63\u5F0F\u7248" : "main";
    if (cached?.spec !== spec) {
      const pkg = await github("/contents/package.json?ref=" + sha, signal, { raw: true });
      if (pkg?.name !== entryId || typeof pkg.version !== "string" || !pkg.dsh?.bundle?.patch) {
        throw new CheckError("GitHub \u4E0A\u7684\u63D2\u4EF6\u4FE1\u606F\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002");
      }
      parts(pkg.version);
      cached = { spec, version: pkg.version };
    }
    if (tag && tag.version !== cached.version) throw new CheckError("\u7248\u672C\u6807\u7B7E\u4E0E\u63D2\u4EF6\u7248\u672C\u4E0D\u4E00\u81F4\uFF0C\u5DF2\u505C\u6B62\u66F4\u65B0\u3002");
    return { ...cached, source, tags };
  }
  async function loadNotes(tag, cancelled) {
    const signal = AbortSignal.any([lifetime.signal, cancelled, AbortSignal.timeout(1e4)]);
    try {
      return { text: await readNotes(tag, signal) };
    } catch (error) {
      return { error: error instanceof CheckError ? error.message : "\u8BFB\u53D6\u66F4\u65B0\u5185\u5BB9\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002" };
    }
  }
  async function check() {
    if (state.phase === "checking" || state.phase === "installing" || lifetime.signal.aborted) return;
    publish({ phase: "checking", message: "\u6B63\u5728\u68C0\u67E5\u66F4\u65B0\u2026" });
    let release;
    try {
      release = await latest();
      if (compareVersions(release.version, currentVersion) <= 0) {
        return publish({ phase: "current", release, message: release.version === currentVersion ? "\u5DF2\u662F\u6700\u65B0\u7248\u672C \xB7 " + release.source : "\u5F53\u524D\u7248\u672C\u9AD8\u4E8E " + release.source + " v" + release.version + "\uFF0C\u65E0\u9700\u66F4\u65B0\u3002" });
      }
    } catch (error) {
      return message(error instanceof CheckError ? error.message : "\u68C0\u67E5\u66F4\u65B0\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u548C GitHub \u4EE3\u7406\u540E\u91CD\u8BD5\u3002");
    }
    try {
      const service = manager();
      const result = await service?.listBundles({ names: [entryId] });
      const bundle = result?.ok && result.value.find((item) => item.name === entryId);
      if (bundle && bundle.version && bundle.version !== currentVersion) {
        return message("\u5DF2\u5B89\u88C5\u7684\u7248\u672C\u4E0E\u5F53\u524D\u8FD0\u884C\u7248\u672C\u4E0D\u540C\uFF0C\u8BF7\u91CD\u542F dsh \u540E\u518D\u68C0\u67E5\u3002");
      }
      if (service && bundle && bundle.update === "git" && sourcePattern.test(bundle.source ?? "") && typeof service.updateBundle === "function") {
        return publish({ phase: "available", release, message: "\u7531 dsh \u63D2\u4EF6\u7BA1\u7406\u5668\u5B89\u88C5\uFF0C\u8BBE\u7F6E\u9875\u53EF\u80FD\u4F1A\u6682\u65F6\u5173\u95ED\u3002" });
      }
      if (bundle) return publish({ phase: "manual", release, message: reinstall });
    } catch {
    }
    publish({ phase: "manual", release, message: "\u5F53\u524D\u65E0\u6CD5\u4F7F\u7528\u63D2\u4EF6\u7BA1\u7406\u5668\u66F4\u65B0\uFF0C\u8BF7\u5728\u6709\u7BA1\u7406\u6743\u9650\u7684 dsh \u4E2D\u7528\u4E0B\u65B9\u5730\u5740\u91CD\u65B0\u5B89\u88C5\u3002" });
  }
  async function install() {
    if (state.phase !== "available" || lifetime.signal.aborted) return;
    const { release } = state;
    publish({ phase: "installing", message: "\u6B63\u5728\u5B89\u88C5 v" + release.version + "\uFF0C\u8BF7\u7A0D\u5019\u2026" });
    try {
      const service = manager();
      if (!service) return publish({ phase: "manual", release, message: reinstall });
      const answer = await service.updateBundle(entryId, release.version, { spec: release.spec });
      if (!answer.ok) return message("\u672A\u80FD\u786E\u8BA4\u66F4\u65B0\u7ED3\u679C\uFF0C\u8BF7\u5728\u300C\u63D2\u4EF6\u300D\u4E2D\u67E5\u770B\u5B89\u88C5\u72B6\u6001\u3002");
      const { step, result, restore } = answer.value;
      if (step === "install" && result.application === "restart-required") {
        return message("\u5DF2\u5B89\u88C5 v" + release.version + "\uFF0C\u8BF7\u5B8C\u5168\u9000\u51FA\u5E76\u91CD\u542F dsh\u3002");
      }
      if (step === "install" && result.application === "applied") {
        return message("\u5DF2\u5B89\u88C5 v" + release.version + "\u3002\u82E5\u7248\u672C\u53F7\u672A\u5237\u65B0\uFF0C\u8BF7\u91CD\u542F dsh\u3002");
      }
      if (restore?.application === "applied" || restore?.application === "restart-required") {
        return message("\u66F4\u65B0\u5931\u8D25\uFF0Cdsh \u5DF2\u6062\u590D\u65E7\u7248\u3002\u8BF7\u91CD\u542F\u540E\u518D\u8BD5\u3002");
      }
      if (result.failedAt === "spec-host") return message("dsh \u65E0\u6CD5\u8BBF\u95EE GitHub\uFF0C\u8BF7\u68C0\u67E5 Git \u4EE3\u7406\u540E\u91CD\u8BD5\u3002");
      publish({ phase: "manual", release, message: "\u66F4\u65B0\u672A\u5B8C\u6210\uFF0C\u8BF7\u5148\u5728\u300C\u63D2\u4EF6\u300D\u4E2D\u68C0\u67E5\u5B89\u88C5\u72B6\u6001\uFF0C\u5FC5\u8981\u65F6\u7528\u4E0B\u65B9\u5730\u5740\u91CD\u65B0\u5B89\u88C5\u3002" });
    } catch {
      message("\u66F4\u65B0\u8FDE\u63A5\u4E2D\u65AD\uFF0C\u8BF7\u5728\u300C\u63D2\u4EF6\u300D\u4E2D\u67E5\u770B\u5B89\u88C5\u72B6\u6001\u3002");
    }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    check,
    install,
    loadNotes,
    dispose: () => lifetime.abort()
  };
}

// src/client.tsx
var secondary = "var(--dsw-alias-label-secondary, currentColor)";
var border = "1px solid var(--dsw-alias-border-l2, #8883)";
var card = {
  border: "1px solid var(--dsw-alias-settings-card-stroke, #8883)",
  borderRadius: "var(--dsw-radius-xl, 14px)",
  background: "var(--dsw-alias-settings-card-fill, transparent)",
  padding: "0 16px"
};
var muted = { fontSize: 12, lineHeight: "20px", color: secondary };
var accent = "var(--dsw-alias-accent-primary, #3569df)";
var sectionTitle = "\u4EFB\u52A1\u63D0\u9192";
var action = {
  font: "inherit",
  fontSize: 13,
  color: "inherit",
  border,
  padding: "4px 10px",
  borderRadius: 8,
  background: "transparent",
  cursor: "pointer"
};
function Bell({ size, active }) {
  return /* @__PURE__ */ React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: active ? 2 : 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true"
    },
    /* @__PURE__ */ React.createElement("path", { d: "M12 2v2m-7 7a7 7 0 0 1 14 0c0 3 1 4.2 2 5.5a1 1 0 0 1-.8 1.5H3.8a1 1 0 0 1-.8-1.5C4 15.2 5 14 5 11Z" }),
    /* @__PURE__ */ React.createElement("path", { d: "M9.8 21a3 3 0 0 0 4.4 0" })
  );
}
function Switch({ label, checked, disabled, onToggle }) {
  return /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-label": label,
      "aria-checked": checked,
      disabled,
      onClick: onToggle,
      style: {
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        width: 36,
        height: 21,
        padding: 3,
        borderRadius: 12,
        border: 0,
        background: checked ? accent : "rgba(128,128,128,.5)",
        verticalAlign: "middle"
      }
    },
    /* @__PURE__ */ React.createElement("span", { style: {
      display: "block",
      width: 15,
      height: 15,
      borderRadius: "50%",
      background: "white",
      transform: checked ? "translateX(15px)" : "none"
    } })
  );
}
function NotesPanel({ tags, updates }) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const [tag, setTag] = React.useState(tags[0]);
  const [cache, setCache] = React.useState({});
  const notes = cache[tag.name];
  React.useEffect(() => {
    if (!open || notes) return;
    const controller = new AbortController();
    void updates.loadNotes(tag, controller.signal).then((result) => {
      if (!controller.signal.aborted) setCache((previous) => ({ ...previous, [tag.name]: result }));
    });
    return () => controller.abort();
  }, [open, notes, tag, updates]);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      "aria-expanded": open,
      "aria-controls": id,
      onClick: () => setOpen(!open),
      style: { font: "inherit", color: accent, cursor: "pointer", padding: 0, border: 0, background: "none" }
    },
    open ? "\u6536\u8D77\u66F4\u65B0\u5185\u5BB9" : "\u67E5\u770B\u66F4\u65B0\u5185\u5BB9"
  ), /* @__PURE__ */ React.createElement("div", { id, hidden: !open, style: {
    ...card,
    padding: "10px 14px",
    flex: "0 0 100%",
    minWidth: 0,
    boxSizing: "border-box",
    color: "var(--dsw-alias-label-primary, inherit)",
    fontSize: 13
  } }, open && /* @__PURE__ */ React.createElement(React.Fragment, null, tags.length > 1 ? /* @__PURE__ */ React.createElement(
    "select",
    {
      "aria-label": "\u66F4\u65B0\u5185\u5BB9\u7248\u672C",
      value: tag.name,
      style: { ...action, padding: "2px 6px" },
      onChange: (event) => setTag(tags[event.currentTarget.selectedIndex])
    },
    tags.map((item) => /* @__PURE__ */ React.createElement("option", { key: item.name, value: item.name, style: { background: "Canvas", color: "CanvasText" } }, "v", item.version, item.version === currentVersion ? "\uFF08\u5F53\u524D\uFF09" : item === tags[0] ? "\uFF08\u6700\u65B0\uFF09" : ""))
  ) : /* @__PURE__ */ React.createElement("strong", null, "v", tag.version), /* @__PURE__ */ React.createElement("div", { role: "status", style: {
    marginTop: 6,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    maxHeight: 240,
    overflowY: "auto",
    userSelect: "text"
  } }, !notes ? "\u6B63\u5728\u8BFB\u53D6\u66F4\u65B0\u5185\u5BB9\u2026" : "error" in notes ? /* @__PURE__ */ React.createElement(React.Fragment, null, notes.error, " ", /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      style: action,
      onClick: () => setCache({ ...cache, [tag.name]: void 0 })
    },
    "\u91CD\u8BD5"
  )) : notes.text || "\u6B64\u7248\u672C\u6682\u65E0\u66F4\u65B0\u8BF4\u660E\u3002"))));
}
function UpdatePanel({ updates, delivery }) {
  const state = React.useSyncExternalStore(updates.subscribe, updates.getSnapshot);
  const [copyStatus, setCopyStatus] = React.useState("");
  const busy = state.phase === "checking" || state.phase === "installing";
  React.useEffect(() => {
    void updates.check();
  }, [updates]);
  const copy = async (spec) => {
    try {
      await window.navigator.clipboard.writeText(spec);
      setCopyStatus("\u5DF2\u590D\u5236");
    } catch {
      setCopyStatus("\u8BF7\u624B\u52A8\u590D\u5236\u4E0B\u65B9\u5730\u5740");
    }
  };
  return /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 14 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("h2", { style: { margin: 0, fontSize: 18, fontWeight: 500 } }, sectionTitle), /* @__PURE__ */ React.createElement("span", { style: { ...muted, marginRight: "auto" }, "aria-label": "\u5F53\u524D\u7248\u672C " + currentVersion }, "v", currentVersion), /* @__PURE__ */ React.createElement("button", { type: "button", style: action, onClick: () => void delivery.testToast() }, "\u6D4B\u8BD5\u901A\u77E5"), /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      disabled: busy,
      style: { ...action, opacity: busy ? 0.55 : 1 },
      onClick: () => {
        setCopyStatus("");
        void updates.check();
      }
    },
    "\u68C0\u67E5\u66F4\u65B0"
  )), /* @__PURE__ */ React.createElement("div", { style: { ...muted, marginTop: 5 } }, (state.phase === "available" || state.phase === "manual") && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "12px 0 5px" } }, /* @__PURE__ */ React.createElement("div", { role: "status", style: { flex: 1, color: "var(--dsw-alias-label-primary, inherit)", fontSize: 14, fontWeight: 600 } }, "\u53D1\u73B0\u65B0\u7248\u672C v", state.release.version, " \xB7 ", state.release.source), state.phase === "available" ? /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      style: { ...action, background: accent, color: "#fff", borderColor: "transparent" },
      onClick: () => void updates.install()
    },
    "\u66F4\u65B0\u81F3 v",
    state.release.version
  ) : /* @__PURE__ */ React.createElement("button", { type: "button", style: action, onClick: () => void copy(state.release.spec) }, copyStatus || "\u590D\u5236\u5B89\u88C5\u5730\u5740")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "baseline" } }, /* @__PURE__ */ React.createElement("span", { role: "status" }, state.message), "release" in state && state.release.tags.length > 0 && /* @__PURE__ */ React.createElement(NotesPanel, { tags: state.release.tags, updates })), state.phase === "manual" && /* @__PURE__ */ React.createElement("code", { style: {
    display: "block",
    userSelect: "all",
    overflowWrap: "anywhere",
    border,
    borderRadius: 6,
    padding: "4px 8px",
    marginTop: 5
  } }, state.release.spec)));
}
function SettingsPage({ form, delivery, updates }) {
  const messages = React.useSyncExternalStore(delivery.subscribe, delivery.getSnapshot);
  const subscribe = React.useCallback((notify) => form.subscribe(notify), [form]);
  const snapshot = React.useSyncExternalStore(subscribe, () => form.getSnapshot());
  const [draft, setDraft] = React.useState({});
  const [failed, setFailed] = React.useState(false);
  const pendingVolume = React.useRef(void 0);
  const timer = React.useRef(void 0);
  const save = React.useCallback(async (key, value) => {
    setFailed(false);
    try {
      if (!await form.set(key, value)) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setDraft((current) => {
        if (current[key] !== value) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }, [form]);
  const flushVolume = React.useCallback(() => {
    clearTimeout(timer.current);
    const volume = pendingVolume.current;
    pendingVolume.current = void 0;
    if (volume !== void 0) void save("volume", volume);
  }, [save]);
  React.useEffect(() => flushVolume, [flushVolume]);
  const header = /* @__PURE__ */ React.createElement(UpdatePanel, { updates, delivery });
  if (snapshot.status !== "ready" || !snapshot.value) {
    return /* @__PURE__ */ React.createElement("section", null, header, /* @__PURE__ */ React.createElement("p", { role: "status" }, snapshot.status === "loading" ? "\u6B63\u5728\u8BFB\u53D6\u63D0\u9192\u8BBE\u7F6E\u2026" : "\u5F53\u524D\u914D\u7F6E\u672A\u63D0\u4F9B\u63D0\u9192\u8BBE\u7F6E\u3002"));
  }
  const settings = { ...snapshot.value, ...draft };
  const readOnly = !snapshot.writable;
  function toggle(key) {
    const value = !settings[key];
    setDraft((current) => ({ ...current, [key]: value }));
    void save(key, value);
  }
  return /* @__PURE__ */ React.createElement("section", { style: {
    padding: "8px 0",
    minWidth: 0,
    fontSize: 14,
    color: "var(--dsw-alias-label-primary, inherit)"
  } }, header, /* @__PURE__ */ React.createElement("div", { role: "status", style: muted }, Object.entries(messages).map(([key, message]) => message && /* @__PURE__ */ React.createElement("div", { key, style: { marginBottom: 10 } }, message))), /* @__PURE__ */ React.createElement("div", { style: { ...card, overflowX: "auto" } }, /* @__PURE__ */ React.createElement("table", { "aria-label": "\u5404\u7C7B\u63D0\u9192\u65B9\u5F0F", style: {
    borderCollapse: "collapse",
    width: "100%",
    color: "inherit",
    fontSize: "inherit",
    tableLayout: "fixed",
    minWidth: 418
  } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { ...muted, height: 42 } }, /* @__PURE__ */ React.createElement("th", { scope: "col", style: { textAlign: "left", fontWeight: 500 } }, "\u63D0\u9192\u7C7B\u578B"), /* @__PURE__ */ React.createElement("th", { scope: "col", style: { width: 58, fontWeight: 500 } }, "\u63D0\u793A\u97F3"), /* @__PURE__ */ React.createElement("th", { scope: "col", style: { width: 144, fontWeight: 500 } }, "\u97F3\u6548\u4E0E\u8BD5\u542C"), /* @__PURE__ */ React.createElement("th", { scope: "col", style: { width: 96, fontWeight: 500 } }, "Windows \u901A\u77E5"))), /* @__PURE__ */ React.createElement("tbody", null, categories.map(({ id, label, hint }) => {
    const sound = `${id}Sound`;
    const toast = `${id}Toast`;
    const toneKey = `${id}Tone`;
    const tone = settings[toneKey] ?? defaultTones[id];
    return /* @__PURE__ */ React.createElement("tr", { key: id, style: { borderTop: border } }, /* @__PURE__ */ React.createElement("th", { scope: "row", style: { padding: "13px 0", textAlign: "left", fontWeight: 500 } }, label, /* @__PURE__ */ React.createElement("div", { style: { ...muted, marginTop: 3, fontWeight: 400 } }, hint)), /* @__PURE__ */ React.createElement("td", { style: { textAlign: "center" } }, /* @__PURE__ */ React.createElement(
      Switch,
      {
        label: label + "\u63D0\u793A\u97F3",
        checked: settings[sound],
        disabled: readOnly || draft[sound] !== void 0,
        onToggle: () => toggle(sound)
      }
    )), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", gap: 5 } }, /* @__PURE__ */ React.createElement(
      "select",
      {
        "aria-label": label + "\u97F3\u6548",
        value: tone,
        disabled: readOnly || draft[toneKey] !== void 0,
        style: { ...action, padding: "4px 5px", height: 30, width: 98, cursor: readOnly ? "default" : "pointer" },
        onChange: (event) => {
          const value = event.currentTarget.value;
          setDraft((current) => ({ ...current, [toneKey]: value }));
          void save(toneKey, value);
        }
      },
      toneIds.map((key) => /* @__PURE__ */ React.createElement("option", { key, value: key, style: { background: "Canvas", color: "CanvasText" } }, toneLabels[key]))
    ), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        "aria-label": "\u8BD5\u542C" + label + "\u63D0\u793A\u97F3",
        disabled: settings.volume === 0,
        title: settings.volume ? "\u8BD5\u542C" + toneLabels[tone] : "\u97F3\u91CF\u4E3A 0%\uFF0C\u8BF7\u5148\u8C03\u9AD8\u97F3\u91CF",
        style: {
          ...action,
          width: 30,
          height: 30,
          padding: 0,
          display: "grid",
          placeItems: "center",
          opacity: settings.volume ? 1 : 0.5,
          cursor: settings.volume ? "pointer" : "default"
        },
        onClick: () => void delivery.previewSound(settings.volume, tone)
      },
      /* @__PURE__ */ React.createElement("svg", { width: "15", height: "15", viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": "true" }, /* @__PURE__ */ React.createElement("path", { d: "M4 3.2a.9.9 0 0 1 1.36-.77l8 4.8a.9.9 0 0 1 0 1.54l-8 4.8A.9.9 0 0 1 4 12.8Z" }))
    ))), /* @__PURE__ */ React.createElement("td", { style: { textAlign: "center" } }, /* @__PURE__ */ React.createElement(
      Switch,
      {
        label: label + " Windows \u901A\u77E5",
        checked: settings[toast],
        disabled: readOnly || draft[toast] !== void 0,
        onToggle: () => toggle(toast)
      }
    )));
  })))), /* @__PURE__ */ React.createElement("div", { style: { ...card, marginTop: 20, padding: 16 } }, /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 14 } }, /* @__PURE__ */ React.createElement("span", null, "\u63D0\u793A\u97F3\u97F3\u91CF"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "range",
      min: 0,
      max: 100,
      step: 1,
      value: settings.volume,
      disabled: readOnly,
      "aria-label": "\u63D0\u793A\u97F3\u97F3\u91CF",
      "aria-valuetext": settings.volume + "%",
      style: { flex: 1, minWidth: 0, accentColor: accent },
      onChange: (event) => {
        const volume = event.currentTarget.valueAsNumber;
        setDraft((current) => ({ ...current, volume }));
        pendingVolume.current = volume;
        clearTimeout(timer.current);
        timer.current = setTimeout(flushVolume, 200);
      },
      onPointerUp: flushVolume,
      onBlur: flushVolume,
      onKeyUp: flushVolume
    }
  ), /* @__PURE__ */ React.createElement("span", { style: { minWidth: "4ch", textAlign: "right", fontVariantNumeric: "tabular-nums" } }, settings.volume, "%")), /* @__PURE__ */ React.createElement("div", { style: { ...muted, marginTop: 8 } }, "\u56DB\u7C7B\u63D0\u9192\u5171\u7528\u6B64\u97F3\u91CF\u3002\u8C03\u81F3 0% \u4F1A\u9759\u97F3\uFF0CWindows \u901A\u77E5\u4ECD\u6309\u4E0A\u65B9\u8BBE\u7F6E\u663E\u793A\u3002")), readOnly && /* @__PURE__ */ React.createElement("p", { role: "status" }, "\u5F53\u524D\u914D\u7F6E\u4E3A\u53EA\u8BFB\u3002"), failed && /* @__PURE__ */ React.createElement("p", { role: "alert" }, "\u672A\u80FD\u4FDD\u5B58\u66F4\u6539\uFF0C\u8BF7\u68C0\u67E5\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002"));
}
var inject = ["slots", "configForms"];
function apply(ctx) {
  const form = ctx.configForms.get(entryId);
  const delivery = createDelivery();
  const updates = createUpdates(() => ctx.get("remote.pluginManager"));
  ctx.effect(() => {
    const stop = delivery.start();
    return () => {
      updates.dispose();
      stop();
    };
  }, "dsh-nudge: client reminders");
  ctx.slots.inject("settings.section", () => ctx.slots.register({
    name: "settings.section",
    id: entryId,
    order: 65,
    label: sectionTitle
  }, () => /* @__PURE__ */ React.createElement(SettingsPage, { form, delivery, updates })));
  ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
    name: "settings.section.icon",
    id: entryId
  }, Bell));
}
return module.exports; } });
