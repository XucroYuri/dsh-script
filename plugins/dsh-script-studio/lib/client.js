window.__ModuleLoader__.load({id:"@script-studio/dsh-adapter",factory:(require)=>{var module={exports:{}};var exports=module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var import_react = require("react");

// src/dsh-adapter/locale.ts
var position = new Intl.NumberFormat("zh-CN", { useGrouping: false });
var zhCN = {
  entry: "\u5267\u672C\u5DE5\u4F5C\u5BA4",
  description: "\u672C\u5730\u793A\u4F8B\uFF0C\u5BBF\u4E3B\u91CD\u542F\u540E\u91CD\u7F6E",
  close: "\u5173\u95ED\u5267\u672C\u5DE5\u4F5C\u5BA4",
  loading: "\u6B63\u5728\u8BFB\u53D6\u793A\u4F8B\u9879\u76EE\u2026",
  retry: "\u91CD\u8BD5\u8BFB\u53D6",
  readError: "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u793A\u4F8B\u9879\u76EE\u3002",
  versionError: "\u5F53\u524D\u5BBF\u4E3B\u4E0E\u793A\u4F8B\u63A5\u53E3\u7684\u7248\u672C\u4E0D\u517C\u5BB9\u3002",
  unavailable: "\u5F53\u524D\u5BBF\u4E3B\u65E0\u6CD5\u8BFB\u53D6\u793A\u4F8B\u9879\u76EE\u3002",
  refreshing: "\u6B63\u5728\u540C\u6B65\u5206\u5B63\u2026",
  add: (next) => `\u6DFB\u52A0\u7B2C ${position.format(next)} \u5B63`,
  adding: "\u6B63\u5728\u6DFB\u52A0\u2026",
  firstEpisodeHint: "\u540C\u65F6\u6DFB\u52A0\u7B2C\u4E00\u96C6",
  retryAdd: "\u91CD\u8BD5\u6DFB\u52A0",
  addUnconfirmed: "\u8FD8\u672A\u786E\u8BA4\u6DFB\u52A0\u7ED3\u679C\u3002\u91CD\u8BD5\u4F1A\u7EE7\u7EED\u540C\u4E00\u6B21\u64CD\u4F5C\u3002",
  addError: "\u8FD9\u6B21\u672A\u80FD\u6DFB\u52A0\uFF0C\u6807\u9898\u5DF2\u4FDD\u7559\u3002",
  addConflict: "\u5206\u5B63\u6709\u66F4\u65B0\u3002\u540C\u6B65\u540E\u8BF7\u6838\u5BF9\uFF0C\u518D\u6DFB\u52A0\u3002",
  added: (title) => `\u5DF2\u6DFB\u52A0\u201C${title}\u201D\u53CA\u7B2C\u4E00\u96C6\u3002`,
  customTitles: "\u81EA\u5B9A\u4E49\u6807\u9898",
  seasonTitle: "\u5B63\u540D\u79F0",
  episodeTitle: "\u9996\u96C6\u540D\u79F0",
  firstEpisode: "\u7B2C\u4E00\u96C6",
  seasons: "\u5206\u5B63",
  episodeCount: (count) => `${position.format(count)} \u96C6`,
  earlierSeasons: "\u67E5\u770B\u66F4\u65E9\u7684\u5B63",
  moreEpisodes: "\u663E\u793A\u66F4\u591A\u5206\u96C6",
  structureLabel: (value, title, unit) => {
    const ordinal = `\u7B2C ${position.format(value)} ${unit}`;
    const defaultTitle = title.replace(/\s/g, "") === ordinal.replace(/\s/g, "") || value === 1 && title === `\u7B2C\u4E00${unit}`;
    return defaultTitle ? title : `${ordinal}\u3000${title}`;
  },
  filmScript: "\u4E3B\u5267\u672C",
  noEpisodes: "\u8FD8\u6CA1\u6709\u5206\u96C6",
  episodic: "\u5267\u96C6",
  film: "\u7535\u5F71",
  archived: "\u5DF2\u5F52\u6863",
  readOnly: "\u53EA\u8BFB",
  season: (value) => `\u7B2C ${position.format(value)} \u5B63`,
  collapse: "\u6536\u8D77\u5217\u8868"
};

// ../../packages/script-contracts/src/host-contract.ts
var HOST_CONTRACT_VERSION = "1.0.0";
var STAGE_2_CAPABILITIES = Object.freeze({
  hierarchyRead: true,
  commandCreateSeason: true,
  authSession: false,
  eventStream: false,
  hostModelGateway: false,
  interactiveAppSurface: false,
  telemetry: false
});

// package.json
var package_default = {
  name: "@script-studio/dsh-adapter",
  version: "0.1.1-preview.1",
  private: true,
  description: "Script Studio Stage 2 local development preview for DeepSeek Harness",
  keywords: ["deepseek-harness", "dsh-plugin", "screenwriting", "script-studio"],
  homepage: "https://github.com/XucroYuri/dsh-script#readme",
  bugs: { url: "https://github.com/XucroYuri/dsh-script/issues" },
  repository: { type: "git", url: "git+https://github.com/XucroYuri/dsh-script.git", directory: "plugins/dsh-script-studio" },
  type: "module",
  main: "./lib/index.js",
  types: "./lib/index.d.ts",
  exports: {
    ".": { types: "./lib/index.d.ts", default: "./lib/index.js" },
    "./adapter": { types: "./lib/adapter.d.ts", default: "./lib/adapter.js" },
    "./client": { types: "./lib/client.d.ts", default: "./lib/client.js" },
    "./package.json": "./package.json"
  },
  files: ["lib", "cordis.patch.yml", "README.md", "package.json"],
  dsh: {
    bundle: { patch: "./cordis.patch.yml" },
    client: {
      platform: "web",
      inject: ["@deepseek-ai/dsh-client-runtime", "@deepseek-ai/dsh-client-ui-layout", "@deepseek-ai/dsh-client-ui-sidebar"]
    }
  },
  scripts: {
    build: "node scripts/build.mjs",
    prepack: "node scripts/build.mjs",
    check: "tsc -p tsconfig.json",
    pretest: "pnpm -C ../../packages/script-domain run build && pnpm -C ../../packages/script-contracts run build && pnpm -C ../../packages/script-application run build",
    test: "vitest run",
    "test:composition": "node tests/composition-smoke.mjs",
    "test:browser": "node tests/browser-smoke.mjs",
    "pack:audit": "node scripts/pack-audit.mjs",
    "test:package-install": "node tests/package-install-smoke.mjs"
  },
  engines: { node: ">=24" },
  dependencies: {
    "@deepseek-ai/cordis": "4.0.1",
    "@deepseek-ai/dsh-client-runtime": "0.1.0-rc.7",
    "@deepseek-ai/dsh-client-ui-layout": "0.1.0-rc.7",
    "@deepseek-ai/dsh-client-ui-primitives": "0.1.0-rc.7",
    "@deepseek-ai/dsh-client-ui-sidebar": "0.1.0-rc.7",
    "@deepseek-ai/dsh-client-ui-slots": "0.1.0-rc.7",
    "@deepseek-ai/dsh-host-webserver": "0.1.0-rc.7",
    "@deepseek-ai/dsh-llm": "0.1.0-rc.7",
    "@deepseek-ai/dsh-tools": "0.1.0-rc.7",
    react: "^18.3.1"
  },
  devDependencies: {
    "react-dom": "18.3.1",
    jsdom: "26.1.0",
    "@types/react-dom": "18.3.7",
    "@types/jsdom": "21.1.7",
    "@script-studio/application": "workspace:*",
    "@script-studio/contracts": "workspace:*",
    "@script-studio/domain": "workspace:*",
    "@types/node": "^24.3.0",
    "@types/react": "^18.3.24",
    "axe-core": "4.11.1",
    esbuild: "^0.25.9",
    playwright: "1.65.1",
    typescript: "^5.9.2",
    vitest: "^3.2.4"
  },
  license: "MIT"
};

// src/dsh-adapter/dev-fixture.ts
var DEV_HOST = Object.freeze({
  kind: "dsh",
  name: "DeepSeek Harness",
  hostVersion: package_default.dependencies["@deepseek-ai/dsh-host-webserver"],
  hostInstanceId: "dsh-client",
  adapterVersion: package_default.version
});
var DEV_ACTOR = Object.freeze({ teamId: "team-1", memberId: "member-writer", role: "writer" });
var DEV_PROJECT_ID = "project-1";

// src/dsh-adapter/routes.ts
var HOST_ROUTE = "/api/script-studio/v1/host";

// src/dsh-adapter/studio-request.ts
var actor = DEV_ACTOR;
var projectId = DEV_PROJECT_ID;
var StudioRequestError = class extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
};
function requestId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, "0")).join("");
}
async function invokeStudio(command, signal) {
  const timeout = AbortSignal.timeout(12e3);
  const id = requestId();
  const response = await fetch(HOST_ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ contractVersion: HOST_CONTRACT_VERSION, host: DEV_HOST, invocation: { ...command, requestId: id } }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  const body = await response.json();
  if (body.contractVersion?.split(".")[0] !== HOST_CONTRACT_VERSION.split(".")[0]) throw new StudioRequestError("incompatible");
  if (body.requestId !== id) throw new Error("Unexpected Host response ID");
  if (body.ok === false) throw new StudioRequestError(body.error.code);
  if (body.ok !== true || !response.ok || body.result.operation !== command.operation) throw new Error("Unexpected Host response");
  return body.result;
}
async function readStudio(signal) {
  const negotiated = await invokeStudio({ operation: "capabilities" }, signal);
  if (negotiated.capabilities.hierarchyRead !== true) return { hierarchy: null, canCreate: false };
  const { hierarchy } = await invokeStudio({ operation: "get-project-hierarchy", actor, payload: { projectId } }, signal);
  if (hierarchy.project.id !== DEV_PROJECT_ID || hierarchy.team.id !== DEV_ACTOR.teamId || !Array.isArray(hierarchy.seasons) || !Array.isArray(hierarchy.episodes)) {
    throw new Error("Unexpected example project");
  }
  return {
    hierarchy,
    canCreate: negotiated.capabilities.commandCreateSeason === true && hierarchy.project.medium === "episodic" && [hierarchy.team, hierarchy.ip, hierarchy.project].every((item) => item.status === "active")
  };
}
function seasonCommand(hierarchy, title, firstEpisodeTitle) {
  const id = requestId();
  return {
    operation: "create-season",
    actor,
    payload: {
      projectId: hierarchy.project.id,
      seasonId: `season-${id}`,
      firstEpisodeId: `episode-${id}`,
      title,
      firstEpisodeTitle,
      expectedProjectRevision: hierarchy.project.revision,
      idempotencyKey: id,
      requestHash: id
    }
  };
}
function applyCreatedSeason(hierarchy, result, command) {
  const { payload } = command;
  const { season, episode, projectRevision } = result;
  if (season.id !== payload.seasonId || episode.id !== payload.firstEpisodeId || season.projectId !== payload.projectId || episode.projectId !== payload.projectId || episode.seasonId !== season.id || season.title !== payload.title || episode.title !== payload.firstEpisodeTitle || projectRevision !== payload.expectedProjectRevision + 1) {
    throw new Error("Unexpected created season");
  }
  if (hierarchy.seasons.some((row) => row.id === season.id)) return hierarchy;
  if (hierarchy.project.revision !== payload.expectedProjectRevision) return null;
  return {
    ...hierarchy,
    project: { ...hierarchy.project, revision: projectRevision },
    seasons: [...hierarchy.seasons, season],
    episodes: [...hierarchy.episodes, episode]
  };
}

// src/dsh-adapter/studio-style.ts
var studioStyle = `
[data-script-studio] {
  --studio-ink: var(--dsw-alias-label-primary, #22262e);
  --studio-muted: var(--dsw-alias-label-secondary, #555e6d);
  --studio-paper: var(--dsw-alias-bg-base, #fff);
  --studio-rule: var(--dsw-alias-border-l2, #d6dae0);
  --studio-blue: var(--dsw-alias-state-business-primary, #2b5ec9);
  --studio-hover: var(--dsw-specific-sidebar-nav-item-hover, #eff2f6);
  --studio-ease: cubic-bezier(.22, .8, .25, 1);
  --studio-quick: 100ms;
  --studio-enter: 220ms;
  --studio-exit: 160ms;
  --studio-gutter: clamp(16px, 5vw, 28px);
  color: var(--studio-ink);
  font: 400 .9375rem/1.5 var(--dsw-font-family, system-ui, sans-serif);
}
@media (prefers-color-scheme: dark) {
  [data-script-studio] {
    --studio-ink: var(--dsw-alias-label-primary, #f1f3f6);
    --studio-muted: var(--dsw-alias-label-secondary, #aeb7c4);
    --studio-paper: var(--dsw-alias-bg-base, #21242b);
    --studio-rule: var(--dsw-alias-border-l2, #454b55);
    --studio-blue: var(--dsw-alias-state-business-primary, #8db6ff);
    --studio-hover: var(--dsw-specific-sidebar-nav-item-hover, #343a45);
  }
}
.script-studio__button, .script-studio__titles > summary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-block-size: 44px;
  min-inline-size: 44px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  transition: opacity var(--studio-quick) var(--studio-ease);
}
.script-studio__button:active, .script-studio__titles > summary:active { opacity: .7; }
.script-studio__button[aria-disabled="true"] { cursor: default; opacity: .62; }
[data-script-studio] :is(button, input, summary):focus-visible {
  outline: 2px solid var(--studio-blue);
  outline-offset: 2px;
}
.script-studio__button:focus-visible { outline: 2px solid var(--studio-blue); outline-offset: -2px; }
@media (hover: hover) {
  .script-studio__button:not([aria-disabled="true"]):hover, .script-studio__titles > summary:hover { background: var(--studio-hover); }
}
.script-studio__entry {
  inline-size: 100%;
  font-size: .8125rem;
  min-inline-size: 0;
}
.script-studio__entry[data-wide="true"] { justify-content: flex-start; }
.script-studio__entry[aria-expanded="true"] { background: var(--studio-hover); }
.script-studio__entry svg, .script-studio__close svg { flex: none; }
.script-studio__layer {
  position: fixed;
  inset: 0;
  z-index: 100;
  overflow: clip;
  pointer-events: none;
}
.script-studio__drawer {
  position: absolute;
  inset: 0 0 0 auto;
  width: min(28rem, 100%);
  contain: strict;
  isolation: isolate;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  overflow-wrap: anywhere;
  background: var(--studio-paper);
  border-inline-start: 1px solid var(--studio-rule);
  box-shadow: -10px 0 36px rgb(0 0 0 / .14);
  opacity: 0;
  visibility: hidden;
  transform: translate3d(22px, 0, 0);
  transition: transform var(--studio-exit) var(--studio-ease), opacity var(--studio-exit) var(--studio-ease), visibility 0s var(--studio-exit);
  pointer-events: none;
}
.script-studio__drawer[data-open="true"] {
  opacity: 1;
  transform: translate3d(0, 0, 0);
  visibility: visible;
  transition-duration: var(--studio-enter), var(--studio-enter), 0s;
  transition-delay: 0s;
  pointer-events: auto;
}
.script-studio__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 12px var(--studio-gutter);
  border-bottom: 1px solid var(--studio-rule);
}
.script-studio__header h1, .script-studio__header p, .script-studio__body p, .script-studio__body h2, .script-studio__body h3 { margin: 0; }
.script-studio__header h1 { font-size: 1rem; font-weight: 650; }
.script-studio__header p, .script-studio__muted { color: var(--studio-muted); font-size: .8125rem; }
.script-studio__body {
  min-inline-size: 0;
  overflow: auto;
  transform: translateZ(0);
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: 24px max(var(--studio-gutter), env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(var(--studio-gutter), env(safe-area-inset-left));
}
.script-studio__project { display: grid; gap: 4px; margin-bottom: 18px; }
.script-studio__project h2 { font-size: 1.625rem; line-height: 1.2; text-wrap: pretty; }
.script-studio__body h3 { font-size: .9375rem; font-weight: 650; }
.script-studio__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.script-studio__primary {
  min-inline-size: min(9.5rem, 100%);
  background: var(--studio-ink);
  color: var(--studio-paper);
  font-weight: 600;
}
@media (hover: hover) {
  .script-studio__primary:not([aria-disabled="true"]):hover { background: var(--studio-ink); opacity: .86; }
}
.script-studio__retry { border-color: var(--studio-rule); margin-block-start: 8px; }
.script-studio__titles { margin-block-start: 6px; }
.script-studio__titles > summary { display: list-item; width: fit-content; line-height: 44px; }
.script-studio__title-fields { display: grid; gap: 12px; padding: 4px 0 8px; }
.script-studio__title-fields label { display: grid; gap: 4px; }
.script-studio__title-fields input {
  box-sizing: border-box;
  min-block-size: 44px;
  width: 100%;
  border: 1px solid var(--studio-rule);
  border-radius: 8px;
  background: var(--studio-paper);
  color: var(--studio-ink);
  font: inherit;
  font-size: 1rem;
  padding: 8px 12px;
}
.script-studio__title-fields input::placeholder { color: var(--studio-muted); opacity: 1; }
.script-studio__settings { margin-bottom: 16px; }
.script-studio__status { color: var(--studio-muted); font-size: .875rem; }
.script-studio__status:not(:empty) { margin-block: 8px 16px; }
.script-studio__status[data-error="true"] { color: var(--studio-ink); }
.script-studio__list, .script-studio__episodes { list-style: none; margin: 8px 0 0; padding: 0; }
.script-studio__list > li {
  border-top: 1px solid var(--studio-rule);
  padding: 12px 0;
  content-visibility: auto;
  contain-intrinsic-block-size: auto 54px;
}
.script-studio__list strong { font-weight: 650; }
.script-studio__season { width: 100%; justify-content: flex-start; text-align: start; padding-inline: 4px; }
.script-studio__season .script-studio__muted { flex: none; margin-inline-start: auto; }
.script-studio__season::after {
  content: ''; flex: none; width: 6px; height: 6px; margin-inline: 4px;
  border: solid currentColor; border-width: 0 1.5px 1.5px 0;
  transform: rotate(-45deg); transition: transform var(--studio-quick) var(--studio-ease);
}
.script-studio__season[aria-expanded="true"]::after { transform: rotate(45deg); }
@supports selector(::details-content) {
  .script-studio__titles::details-content { opacity: 0; transition: opacity var(--studio-quick), content-visibility var(--studio-quick) allow-discrete; }
  .script-studio__titles[open]::details-content { opacity: 1; }
}
.script-studio__episodes { margin-block-start: 4px; color: var(--studio-muted); }
.script-studio__list { font-variant-numeric: tabular-nums; }
@media (max-width: 30rem) {
  .script-studio__drawer {
    inset: max(3rem, 10dvh) 0 0;
    width: 100%;
    border: 1px solid var(--studio-rule);
    border-bottom: 0;
    border-radius: 16px 16px 0 0;
    transform: translate3d(0, 18px, 0);
    box-shadow: 0 -6px 28px rgb(0 0 0 / .14);
  }
  .script-studio__drawer[data-open="true"] { transform: translate3d(0, 0, 0); }
}
.script-studio__revealed { animation: script-studio-reveal var(--studio-quick) var(--studio-ease) both; }
@keyframes script-studio-reveal {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  [data-script-studio] { --studio-quick: 0s; --studio-enter: 0s; --studio-exit: 0s; }
  .script-studio__drawer, .script-studio__drawer[data-open="true"] { transform: none; }
  .script-studio__revealed { animation: none; }
}
`;

// src/client.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var drawerId = "script-studio-drawer";
function StudioIcon({ close = false }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { "aria-hidden": "true", width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round", children: close ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6 6 12 12M18 6 6 18" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4.5", y: "3.5", width: "15", height: "17", rx: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 8h8m-8 4h8m-8 4h4" })
  ] }) });
}
var pageSize = 24;
function ListControls({ total, limit, label, setLimit }) {
  const more = (0, import_react.useRef)(null);
  if (total <= pageSize) return null;
  const hasMore = limit < total;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "script-studio__actions", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "script-studio__button", ref: more, onClick: () => setLimit(hasMore ? limit + pageSize : pageSize), children: hasMore ? label : zhCN.collapse }),
    hasMore && limit > pageSize && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "script-studio__button", onClick: () => {
      more.current?.focus();
      setLimit(pageSize);
    }, children: zhCN.collapse })
  ] });
}
function EpisodeList({ episodes, film }) {
  const [limit, setLimit] = (0, import_react.useState)(pageSize);
  if (!episodes.length) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "script-studio__muted", children: zhCN.noEpisodes });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "script-studio__episodes", role: "list", children: episodes.slice(0, limit).map((episode) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
      film ? episode.title : zhCN.structureLabel(episode.position, episode.title, "\u96C6"),
      episode.status === "archived" && `\u3000${zhCN.archived}`
    ] }, episode.id)) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ListControls, { total: episodes.length, limit, label: zhCN.moreEpisodes, setLimit })
  ] });
}
function SeasonRow({ season, episodes, latest, film, added }) {
  const [expanded, setExpanded] = (0, import_react.useState)(latest);
  const id = (0, import_react.useId)();
  const multiple = !film && episodes.length > 1;
  const title = zhCN.structureLabel(season.position, season.title, "\u5B63") + (season.status === "archived" ? `\u3000${zhCN.archived}` : "");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: added ? "script-studio__revealed" : void 0, children: [
    multiple ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "script-studio__button script-studio__season", "aria-expanded": expanded, "aria-controls": id, onClick: () => setExpanded(!expanded), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "script-studio__muted", children: zhCN.episodeCount(episodes.length) })
    ] }) : !film && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { id, hidden: multiple && !expanded, children: (!multiple || expanded) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EpisodeList, { episodes, film }) })
  ] });
}
var ProjectStructure = (0, import_react.memo)(function ProjectStructure2({ hierarchy, addedId }) {
  const [limit, setLimit] = (0, import_react.useState)(pageSize);
  const episodesBySeason = (0, import_react.useMemo)(() => {
    const grouped = /* @__PURE__ */ new Map();
    for (const episode of hierarchy.episodes) {
      const group = grouped.get(episode.seasonId);
      if (group) group.push(episode);
      else grouped.set(episode.seasonId, [episode]);
    }
    for (const group of grouped.values()) group.sort((a, b) => a.position - b.position);
    return grouped;
  }, [hierarchy.episodes]);
  const seasons = (0, import_react.useMemo)(() => [...hierarchy.seasons].sort((a, b) => b.position - a.position), [hierarchy.seasons]);
  const film = hierarchy.project.medium === "feature-film";
  const headingId = (0, import_react.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { "aria-labelledby": headingId, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { id: headingId, children: film ? zhCN.filmScript : zhCN.seasons }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { className: "script-studio__list", role: "list", children: seasons.slice(0, limit).map((season, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeasonRow, { season, episodes: episodesBySeason.get(season.id) ?? [], latest: index === 0, film, added: season.id === addedId }, season.id)) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ListControls, { total: seasons.length, limit, label: zhCN.earlierSeasons, setLimit })
  ] });
});
function StudioDrawer({ open, close }) {
  const [studio, setStudio] = (0, import_react.useState)(null);
  const [reading, setReading] = (0, import_react.useState)(false);
  const [readError, setReadError] = (0, import_react.useState)(null);
  const [write, setWrite] = (0, import_react.useState)({ kind: "idle" });
  const [seasonTitle, setSeasonTitle] = (0, import_react.useState)("");
  const [episodeTitle, setEpisodeTitle] = (0, import_react.useState)("");
  const addedId = write.kind === "success" ? write.seasonId : null;
  const readController = (0, import_react.useRef)(null);
  const verifiedAt = (0, import_react.useRef)(-Infinity);
  const refreshTimer = (0, import_react.useRef)(void 0);
  const writing = (0, import_react.useRef)(false);
  const retryCommand = (0, import_react.useRef)(null);
  const mounted = (0, import_react.useRef)(false);
  const drawer = (0, import_react.useRef)(null);
  const closeButton = (0, import_react.useRef)(null);
  const readRetryButton = (0, import_react.useRef)(null);
  const focusRetry = (0, import_react.useRef)(false);
  const titleId = (0, import_react.useId)();
  const descriptionId = (0, import_react.useId)();
  const firstEpisodeHintId = (0, import_react.useId)();
  const confirm = (0, import_react.useCallback)((season) => {
    retryCommand.current = null;
    setSeasonTitle("");
    setEpisodeTitle("");
    setWrite({ kind: "success", seasonId: season.id, message: zhCN.added(season.title) });
  }, []);
  const refresh = (0, import_react.useCallback)(async () => {
    if (readController.current || writing.current) return;
    const controller = new AbortController();
    readController.current = controller;
    setReading(true);
    setReadError(null);
    try {
      const next = await readStudio(controller.signal);
      if (!controller.signal.aborted) {
        setStudio(next);
        verifiedAt.current = performance.now();
        const pending = retryCommand.current?.payload;
        const season = pending && next.hierarchy?.seasons.find((row) => row.id === pending.seasonId && row.title === pending.title);
        if (pending && season && next.hierarchy?.episodes.some((row) => row.id === pending.firstEpisodeId && row.seasonId === season.id && row.title === pending.firstEpisodeTitle)) {
          confirm(season);
        } else {
          setWrite((previous) => previous.kind === "success" && !next.hierarchy?.seasons.some((row) => row.id === previous.seasonId) ? { kind: "idle" } : previous);
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        verifiedAt.current = -Infinity;
        if (cause instanceof StudioRequestError) setStudio(null);
        setReadError(cause instanceof StudioRequestError && cause.code === "incompatible" ? zhCN.versionError : zhCN.readError);
      }
    } finally {
      if (readController.current === controller) {
        readController.current = null;
        setReading(false);
      }
    }
  }, [confirm]);
  (0, import_react.useEffect)(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      readController.current?.abort();
      readController.current = null;
    };
  }, []);
  (0, import_react.useEffect)(() => {
    if (!open || writing.current) return;
    const remaining = 1500 - (performance.now() - verifiedAt.current);
    if (!retryCommand.current && remaining > 0) {
      refreshTimer.current = window.setTimeout(() => {
        void refresh();
      }, remaining);
      return () => window.clearTimeout(refreshTimer.current);
    }
    void refresh();
  }, [open, refresh]);
  (0, import_react.useLayoutEffect)(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);
  (0, import_react.useLayoutEffect)(() => {
    if (readError && open && focusRetry.current) readRetryButton.current?.focus({ preventScroll: true });
    focusRetry.current = false;
  }, [open, readError]);
  const hierarchy = studio?.hierarchy;
  const isPending = write.kind === "pending";
  const isUncertain = write.kind === "uncertain";
  const closeDrawer = () => close(drawer.current?.contains(document.activeElement) === true);
  const retryRead = () => {
    if (readRetryButton.current === document.activeElement) closeButton.current?.focus({ preventScroll: true });
    void refresh();
  };
  const addSeason = async (event) => {
    event.preventDefault();
    if (writing.current || readController.current || readError || !studio?.canCreate || !hierarchy) return;
    const nextSeason2 = hierarchy.seasons.length + 1;
    const form = event.currentTarget;
    const command = retryCommand.current ?? seasonCommand(hierarchy, seasonTitle.trim() || zhCN.season(nextSeason2), episodeTitle.trim() || zhCN.firstEpisode);
    retryCommand.current = command;
    const wasRetry = write.kind === "uncertain";
    window.clearTimeout(refreshTimer.current);
    writing.current = true;
    setWrite({ kind: "pending" });
    let refreshAfterWrite = false;
    try {
      const result = await invokeStudio(command);
      if (!mounted.current) return;
      const updated = applyCreatedSeason(hierarchy, result, command);
      if (updated) setStudio({ ...studio, hierarchy: updated });
      refreshAfterWrite = wasRetry || !updated;
      confirm(result.season);
    } catch (cause) {
      if (!mounted.current) return;
      if (!(cause instanceof StudioRequestError)) {
        setWrite({ kind: "uncertain" });
      } else {
        retryCommand.current = null;
        if (cause.code === "incompatible") {
          focusRetry.current = form.contains(document.activeElement);
          verifiedAt.current = -Infinity;
          setStudio(null);
          setWrite({ kind: "idle" });
          setReadError(zhCN.versionError);
        } else {
          refreshAfterWrite = ["revision-conflict", "invalid-state", "forbidden"].includes(cause.code);
          setWrite({ kind: "error", message: cause.code === "revision-conflict" ? zhCN.addConflict : zhCN.addError });
        }
      }
    } finally {
      writing.current = false;
      if (mounted.current && refreshAfterWrite) void refresh();
    }
  };
  const nextSeason = (hierarchy?.seasons.length ?? 0) + 1;
  const busy = reading || isPending;
  const status = isUncertain ? zhCN.addUnconfirmed : write.kind === "success" || write.kind === "error" ? write.message : "";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { "data-script-studio": true, className: "script-studio__layer", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: studioStyle }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "section",
      {
        ref: drawer,
        id: drawerId,
        role: "dialog",
        "aria-labelledby": titleId,
        "aria-describedby": descriptionId,
        "aria-hidden": !open || void 0,
        ...!open && { inert: "" },
        "data-open": open,
        className: "script-studio__drawer",
        onKeyDown: (event) => {
          if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          closeDrawer();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "script-studio__header", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { id: titleId, children: zhCN.entry }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { id: descriptionId, children: zhCN.description })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", ref: closeButton, className: "script-studio__button script-studio__close", "aria-label": zhCN.close, onClick: closeDrawer, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StudioIcon, { close: true }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "script-studio__body", children: [
            readError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "alert", className: "script-studio__settings", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: readError }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", ref: readRetryButton, className: "script-studio__button script-studio__retry", onClick: retryRead, children: zhCN.retry })
            ] }),
            !readError && reading && !hierarchy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", className: "script-studio__status", children: zhCN.loading }),
            !reading && !readError && studio && !hierarchy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", children: zhCN.unavailable }),
            hierarchy && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "script-studio__project", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "script-studio__muted", children: [
                  hierarchy.team.name,
                  " / ",
                  hierarchy.ip.name
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: addedId === null ? "script-studio__revealed" : void 0, children: hierarchy.project.title }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "script-studio__muted", children: [
                  hierarchy.project.medium === "episodic" ? zhCN.episodic : zhCN.film,
                  !studio.canCreate && hierarchy.project.medium === "episodic" && ` \xB7 ${zhCN.readOnly}`
                ] })
              ] }),
              studio.canCreate && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { onSubmit: addSeason, className: "script-studio__settings", "aria-busy": isPending, children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "script-studio__actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "script-studio__button script-studio__primary", "aria-describedby": firstEpisodeHintId, "aria-disabled": busy || !!readError, children: isPending ? zhCN.adding : reading ? zhCN.refreshing : isUncertain ? zhCN.retryAdd : zhCN.add(nextSeason) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { id: firstEpisodeHintId, className: "script-studio__muted", children: zhCN.firstEpisodeHint })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "script-studio__titles", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: zhCN.customTitles }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "script-studio__title-fields script-studio__revealed", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                      zhCN.seasonTitle,
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { name: "seasonTitle", value: seasonTitle, onChange: (event) => setSeasonTitle(event.target.value), autoComplete: "off", placeholder: zhCN.season(nextSeason), readOnly: isPending || isUncertain })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                      zhCN.episodeTitle,
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { name: "episodeTitle", value: episodeTitle, onChange: (event) => setEpisodeTitle(event.target.value), autoComplete: "off", placeholder: zhCN.firstEpisode, readOnly: isPending || isUncertain })
                    ] })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { role: "status", className: "script-studio__status", "data-error": write.kind === "error" || isUncertain, children: status }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProjectStructure, { hierarchy, addedId })
            ] })
          ] })
        ]
      }
    )
  ] });
}
var inject = ["slots"];
function apply(ctx) {
  let open = false;
  let trigger;
  const listeners = /* @__PURE__ */ new Set();
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const visible = () => open;
  const setOpen = (value) => {
    open = value;
    listeners.forEach((listener) => listener());
  };
  const close = (restoreFocus) => {
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
    setOpen(false);
  };
  function SidebarEntry({ wide }) {
    const expanded = (0, import_react.useSyncExternalStore)(subscribe, visible);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        type: "button",
        "data-script-studio": true,
        "data-wide": wide,
        className: "script-studio__button script-studio__entry",
        "aria-label": zhCN.entry,
        "aria-expanded": expanded,
        "aria-controls": drawerId,
        title: wide ? void 0 : zhCN.entry,
        onClick: (event) => {
          trigger = event.currentTarget;
          if (open) close(true);
          else setOpen(true);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StudioIcon, {}),
          wide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: zhCN.entry })
        ]
      }
    );
  }
  function Overlay(_props) {
    const expanded = (0, import_react.useSyncExternalStore)(subscribe, visible);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StudioDrawer, { open: expanded, close });
  }
  ctx.effect(() => ctx.slots.register({ name: "sidebar.footer.action", id: "script-studio", order: -20, inject: () => ({}) }, SidebarEntry), "script-studio: sidebar entry");
  ctx.effect(() => ctx.slots.register({ name: "shell.overlay", id: "script-studio", order: 20, inject: () => ({}) }, Overlay), "script-studio: workspace overlay");
}
return module.exports;}});
//# sourceMappingURL=client.js.map
