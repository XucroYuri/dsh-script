// src/dsh-adapter/host.ts
import { Service } from "@deepseek-ai/cordis";
import { CallId } from "@deepseek-ai/dsh-llm";
import { defineTool } from "@deepseek-ai/dsh-tools";

// ../../packages/script-domain/src/errors.ts
var DomainError = class extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
    this.name = "DomainError";
  }
};

// ../../packages/script-domain/src/hierarchy.ts
function invalid(message) {
  throw new DomainError("validation", message);
}
function assertPositive(value, field) {
  if (!Number.isSafeInteger(value) || value < 1) invalid(`${field} must be a positive safe integer.`);
}
function assertContiguous(rows, field) {
  if (!rows?.length) return;
  const positions = [...rows].map((row) => row.position).sort((left, right) => left - right);
  const positionField = `${field}.position`;
  for (let index = 0; index < positions.length; index++) {
    const position = positions[index];
    assertPositive(position, positionField);
    if (position !== index + 1) invalid(`${field} positions must be contiguous and one-based.`);
  }
}
function groupByParent(rows, key) {
  const groups = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const parentId = row[key];
    const group = groups.get(parentId);
    if (group) group.push(row);
    else groups.set(parentId, [row]);
  }
  return groups;
}
function assertProjectHierarchy(hierarchy2) {
  const { team, ip, project } = hierarchy2;
  if (ip.teamId !== team.id) invalid("IP must belong to the hierarchy Team.");
  if (project.teamId !== team.id || project.ipId !== ip.id) invalid("Project must belong to the hierarchy Team and IP.");
  if (hierarchy2.seasons.length === 0) invalid("Project must contain at least one Season.");
  assertContiguous(hierarchy2.seasons, "Season");
  const seasonPositions = new Map(hierarchy2.seasons.map((season) => [season.id, season.position]));
  if (seasonPositions.size !== hierarchy2.seasons.length) invalid("Season IDs must be unique.");
  for (const season of hierarchy2.seasons) if (season.projectId !== project.id) invalid("Season must belong to the hierarchy Project.");
  const episodeIds = new Set(hierarchy2.episodes.map((episode) => episode.id));
  if (episodeIds.size !== hierarchy2.episodes.length) invalid("Episode IDs must be unique.");
  for (const episode of hierarchy2.episodes) {
    if (episode.projectId !== project.id || !seasonPositions.has(episode.seasonId)) invalid("Episode must belong to a Season in the hierarchy Project.");
  }
  const episodesBySeason = groupByParent(hierarchy2.episodes, "seasonId");
  const episodesPerSeason = [];
  for (const season of hierarchy2.seasons) {
    const episodes = episodesBySeason.get(season.id);
    assertContiguous(episodes, `Episode in Season ${season.id}`);
    episodesPerSeason[season.position - 1] = episodes?.length ?? 0;
  }
  if (project.medium === "episodic" && episodesBySeason.size !== hierarchy2.seasons.length) {
    invalid("Every episodic Season must contain at least one Episode.");
  }
  let precedingEpisodes = 0;
  const episodeOffsets = episodesPerSeason.map((count) => {
    const offset = precedingEpisodes;
    precedingEpisodes += count;
    return offset;
  });
  for (const episode of hierarchy2.episodes) {
    assertPositive(episode.storyOrder, "Episode.storyOrder");
    const seasonPosition = seasonPositions.get(episode.seasonId);
    if (episode.storyOrder !== episodeOffsets[seasonPosition - 1] + episode.position) invalid("Episode storyOrder must follow Season and Episode positions.");
  }
  if (project.medium === "feature-film") {
    if (hierarchy2.seasons.length !== 1 || hierarchy2.seasons[0]?.system !== true) invalid("Feature film must have exactly one system Season.");
    if (hierarchy2.episodes.length !== 1 || hierarchy2.episodes[0]?.primary !== true) invalid("Feature film must have exactly one primary Episode.");
  }
  const sequencesById = new Map(hierarchy2.sequences.map((sequence) => [sequence.id, sequence]));
  if (sequencesById.size !== hierarchy2.sequences.length) invalid("Sequence IDs must be unique.");
  for (const sequence of hierarchy2.sequences) {
    if (sequence.projectId !== project.id || !episodeIds.has(sequence.episodeId)) invalid("Sequence must belong to an Episode in the hierarchy Project.");
  }
  const sequencesByEpisode = groupByParent(hierarchy2.sequences, "episodeId");
  for (const episode of hierarchy2.episodes) assertContiguous(sequencesByEpisode.get(episode.id), `Sequence in Episode ${episode.id}`);
  const scenesById = new Map(hierarchy2.scenes.map((scene) => [scene.id, scene]));
  if (scenesById.size !== hierarchy2.scenes.length) invalid("Scene IDs must be unique.");
  for (const scene of hierarchy2.scenes) {
    if (scene.projectId !== project.id || !episodeIds.has(scene.episodeId)) invalid("Scene must belong to an Episode in the hierarchy Project.");
    if (scene.sequenceId !== null) {
      const sequence = sequencesById.get(scene.sequenceId);
      if (!sequence) invalid("Scene sequence must belong to the hierarchy.");
      if (sequence.episodeId !== scene.episodeId) invalid("Scene and Sequence must belong to the same Episode.");
    }
  }
  const scenesByEpisode = groupByParent(hierarchy2.scenes, "episodeId");
  for (const episode of hierarchy2.episodes) assertContiguous(scenesByEpisode.get(episode.id), `Scene in Episode ${episode.id}`);
  const beatIds = new Set(hierarchy2.beats.map((beat) => beat.id));
  if (beatIds.size !== hierarchy2.beats.length) invalid("Beat IDs must be unique.");
  for (const beat of hierarchy2.beats) {
    const scene = scenesById.get(beat.sceneId);
    if (beat.projectId !== project.id || !episodeIds.has(beat.episodeId) || !scene) invalid("Beat must belong to a Scene in the hierarchy Project.");
    if (scene.episodeId !== beat.episodeId) invalid("Beat and Scene must belong to the same Episode.");
  }
  const beatsByScene = groupByParent(hierarchy2.beats, "sceneId");
  for (const scene of hierarchy2.scenes) assertContiguous(beatsByScene.get(scene.id), `Beat in Scene ${scene.id}`);
}
function createSeason(input) {
  if (input.project.revision !== input.expectedProjectRevision) throw new DomainError("revision-conflict", "Project revision changed before Season creation.");
  if (input.project.status !== "active") throw new DomainError("invalid-state", "Archived Project cannot create a Season.");
  if (input.project.medium !== "episodic") throw new DomainError("invalid-state", "Feature film cannot create another Season.");
  assertContiguous(input.existingSeasons, "Season");
  if (input.existingSeasons.some((season) => season.projectId !== input.project.id)) invalid("Every existing Season must belong to the Project.");
  if (input.existingSeasons.some((season) => season.id === input.seasonId)) invalid("Season ID already exists.");
  if (input.existingEpisodes.some((episode) => episode.id === input.firstEpisodeId)) invalid("Episode ID already exists.");
  const title = input.title.trim();
  if (!title) invalid("Season title is required.");
  const episodeTitle = input.firstEpisodeTitle.trim();
  if (!episodeTitle) invalid("First Episode title is required.");
  const seasonPosition = input.existingSeasons.length + 1;
  return {
    project: { ...input.project, revision: input.project.revision + 1 },
    season: {
      id: input.seasonId,
      projectId: input.project.id,
      title,
      position: seasonPosition,
      status: "active",
      revision: 1,
      system: false
    },
    episode: {
      id: input.firstEpisodeId,
      projectId: input.project.id,
      seasonId: input.seasonId,
      title: episodeTitle,
      position: 1,
      storyOrder: input.existingEpisodes.length + 1,
      status: "draft",
      revision: 1,
      primary: false,
      currentDraftVersionId: null,
      currentApprovedVersionId: null
    }
  };
}

// ../../packages/script-domain/src/authorization.ts
var ROLE_ACTIONS = {
  owner: ["read", "write", "approve", "promote-ip-canon", "approve-ip-promotion", "manage-ip-grants", "manage-members"],
  admin: ["read", "write", "approve", "promote-ip-canon", "approve-ip-promotion", "manage-ip-grants", "manage-members"],
  editor: ["read", "write", "approve", "promote-ip-canon"],
  writer: ["read", "write"],
  reviewer: ["read", "approve"],
  viewer: ["read"]
};
function isArchived(status) {
  return status === "archived";
}
function authorize(member, requiredTeamId, action, statuses, revision) {
  if (!member) return { allowed: false, reason: "not-a-member" };
  if (member.status !== "active") return { allowed: false, reason: "member-suspended" };
  if (member.teamId !== requiredTeamId) return { allowed: false, reason: "not-a-member" };
  if (action !== "read" && statuses.some(isArchived)) return { allowed: false, reason: "archived" };
  if (revision && revision.expected !== revision.actual) return { allowed: false, reason: "revision-conflict" };
  if (!ROLE_ACTIONS[member.role].includes(action)) return { allowed: false, reason: "role-denied" };
  return { allowed: true, reason: "allowed" };
}

// ../../packages/script-domain/src/ids.ts
function identifier(value, field) {
  const normalized = value.trim();
  if (!normalized || normalized.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9:_-]*$/.test(normalized)) {
    throw new DomainError("validation", `${field} must be a stable identifier.`);
  }
  return normalized;
}
var asTeamId = (value) => identifier(value, "teamId");
var asIpId = (value) => identifier(value, "ipId");
var asProjectId = (value) => identifier(value, "projectId");
var asSeasonId = (value) => identifier(value, "seasonId");
var asEpisodeId = (value) => identifier(value, "episodeId");
var asMemberId = (value) => identifier(value, "memberId");
var asIdempotencyKey = (value) => identifier(value, "idempotencyKey");
var asRequestHash = (value) => identifier(value, "requestHash");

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

// ../../packages/script-application/src/dev-host-api.ts
function scopeKey(...parts) {
  return JSON.stringify(parts);
}
var DevHostApi = class {
  hierarchies = /* @__PURE__ */ new Map();
  members = /* @__PURE__ */ new Map();
  completed = /* @__PURE__ */ new Map();
  inProgress = /* @__PURE__ */ new Set();
  constructor(input) {
    for (const hierarchy2 of input.hierarchies) {
      assertProjectHierarchy(hierarchy2);
      this.hierarchies.set(scopeKey(hierarchy2.team.id, hierarchy2.project.id), structuredClone(hierarchy2));
    }
    for (const member of input.members) this.members.set(scopeKey(member.teamId, member.memberId), structuredClone(member));
  }
  async handle(request) {
    const requestId = request.invocation.requestId;
    try {
      if (request.contractVersion.split(".")[0] !== HOST_CONTRACT_VERSION.split(".")[0]) {
        throw new DomainError("validation", `Unsupported Host Contract ${request.contractVersion}.`);
      }
      const result = this.execute(request);
      return { requestId, contractVersion: HOST_CONTRACT_VERSION, ok: true, result };
    } catch (cause) {
      const error = cause instanceof DomainError ? cause : new DomainError("invalid-state", cause instanceof Error ? cause.message : String(cause));
      return {
        requestId,
        contractVersion: HOST_CONTRACT_VERSION,
        ok: false,
        error: { code: error.code, message: error.message, requestId, details: error.details }
      };
    }
  }
  execute(request) {
    const { invocation } = request;
    if (invocation.operation === "capabilities") {
      return { operation: "capabilities", capabilities: STAGE_2_CAPABILITIES, host: request.host };
    }
    const member = this.members.get(scopeKey(invocation.actor.teamId, invocation.actor.memberId));
    if (!member || member.status !== "active" || member.role !== invocation.actor.role) {
      throw new DomainError("forbidden", "Host actor is not an active Team member.", { permissionReason: "not-a-member" });
    }
    const hierarchy2 = this.hierarchies.get(scopeKey(invocation.actor.teamId, invocation.payload.projectId));
    if (!hierarchy2) throw new DomainError("not-found", "Project hierarchy was not found.");
    if (invocation.operation === "get-project-hierarchy") {
      const decision2 = authorize(member, hierarchy2.team.id, "read", [hierarchy2.team.status, hierarchy2.ip.status, hierarchy2.project.status]);
      if (!decision2.allowed) throw new DomainError("forbidden", `Hierarchy read denied: ${decision2.reason}.`, { permissionReason: decision2.reason });
      return { operation: "get-project-hierarchy", hierarchy: structuredClone(hierarchy2) };
    }
    const decision = authorize(member, hierarchy2.team.id, "write", [hierarchy2.team.status, hierarchy2.ip.status, hierarchy2.project.status]);
    if (!decision.allowed) {
      const code = decision.reason === "archived" ? "invalid-state" : "forbidden";
      throw new DomainError(code, `Create Season denied: ${decision.reason}.`, { permissionReason: decision.reason });
    }
    return this.createSeason(hierarchy2, invocation.payload);
  }
  createSeason(hierarchy2, payload) {
    const scope = scopeKey(hierarchy2.team.id, hierarchy2.project.id, "create-season", payload.idempotencyKey);
    const command = {
      seasonId: payload.seasonId,
      title: payload.title.trim(),
      firstEpisodeId: payload.firstEpisodeId,
      firstEpisodeTitle: payload.firstEpisodeTitle.trim(),
      expectedProjectRevision: payload.expectedProjectRevision
    };
    const canonicalCommand = JSON.stringify(command);
    const replay = this.completed.get(scope);
    if (replay) {
      if (replay.requestHash !== payload.requestHash || replay.command !== canonicalCommand) {
        throw new DomainError("revision-conflict", "Idempotency key was already used with another request.");
      }
      return structuredClone(replay.result);
    }
    if (this.inProgress.has(scope)) throw new DomainError("invalid-state", "Create Season is already in progress.");
    this.inProgress.add(scope);
    try {
      const created = createSeason({
        ...command,
        project: hierarchy2.project,
        existingSeasons: hierarchy2.seasons,
        existingEpisodes: hierarchy2.episodes
      });
      const updated = {
        ...hierarchy2,
        project: created.project,
        seasons: [...hierarchy2.seasons, created.season],
        episodes: [...hierarchy2.episodes, created.episode]
      };
      assertProjectHierarchy(updated);
      const result = { operation: "create-season", season: created.season, episode: created.episode, projectRevision: created.project.revision };
      const response = structuredClone(result);
      this.hierarchies.set(scopeKey(hierarchy2.team.id, hierarchy2.project.id), updated);
      this.completed.set(scope, { requestHash: payload.requestHash, command: canonicalCommand, result });
      return response;
    } finally {
      this.inProgress.delete(scope);
    }
  }
};

// ../../packages/script-application/src/dev-host-fixture.ts
var STAGE_2_DEV_PROJECT_ID = asProjectId("project-1");
var STAGE_2_DEV_ACTOR = {
  teamId: asTeamId("team-1"),
  memberId: asMemberId("member-writer"),
  role: "writer"
};
function hierarchy() {
  const teamId = STAGE_2_DEV_ACTOR.teamId;
  const ipId = asIpId("ip-1");
  const seasonId = asSeasonId("season-1");
  const episodeId = asEpisodeId("episode-1");
  return {
    team: { id: teamId, name: "\u7B2C\u4E00\u5DE5\u4F5C\u5BA4", status: "active", revision: 1 },
    ip: { id: ipId, teamId, name: "\u6F6E\u6C50 IP", status: "active", revision: 1 },
    project: { id: STAGE_2_DEV_PROJECT_ID, teamId, ipId, title: "\u6F6E\u6C50\u5C3D\u5934", medium: "episodic", status: "active", revision: 1 },
    seasons: [{ id: seasonId, projectId: STAGE_2_DEV_PROJECT_ID, title: "\u7B2C\u4E00\u5B63", position: 1, status: "active", revision: 1, system: false }],
    episodes: [{ id: episodeId, projectId: STAGE_2_DEV_PROJECT_ID, seasonId, title: "\u7B2C\u4E00\u96C6", position: 1, storyOrder: 1, status: "draft", revision: 1, primary: false, currentDraftVersionId: null, currentApprovedVersionId: null }],
    sequences: [],
    scenes: [],
    beats: []
  };
}
function createStage2DevHostFixture() {
  const member = { ...STAGE_2_DEV_ACTOR, status: "active" };
  return {
    api: new DevHostApi({ hierarchies: [hierarchy()], members: [member] }),
    actor: STAGE_2_DEV_ACTOR,
    projectId: STAGE_2_DEV_PROJECT_ID
  };
}

// ../../packages/script-application/src/dev-host-tools.ts
var seasonFields = ["title", "firstEpisodeTitle", "expectedProjectRevision", "seasonId", "firstEpisodeId", "idempotencyKey"];
var allowed = {
  capabilities: [],
  "get-project-hierarchy": ["projectId"],
  "create-season": ["projectId", ...seasonFields, "requestHash"]
};
function parseArguments(operation, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new DomainError("validation", "Arguments must be an object.");
  for (const [key, field] of Object.entries(value)) {
    if (!allowed[operation].includes(key)) throw new DomainError("validation", `Unexpected argument: ${key}.`);
    if (key === "expectedProjectRevision") {
      if (typeof field !== "number" || !Number.isSafeInteger(field) || field < 1) throw new DomainError("validation", `${key} must be a positive integer.`);
    } else if (typeof field !== "string" || !field.trim()) {
      throw new DomainError("validation", `${key} must be a non-empty string.`);
    }
  }
  return { ...value };
}
function hasSeasonFields(input) {
  return seasonFields.every((key) => input[key] !== void 0);
}
async function hashRequest(payload, subtle) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function createDevHostTools(host, fixture, crypto = globalThis.crypto) {
  const frozen = /* @__PURE__ */ new Map();
  return async function invokeTool(operation, rawArgs, callId, signal) {
    signal?.throwIfAborted();
    const args = parseArguments(operation, rawArgs);
    const requestId = crypto.randomUUID();
    if (operation === "capabilities") return host.invoke({ requestId, operation });
    const projectId = args.projectId === void 0 ? fixture.projectId : asProjectId(args.projectId);
    const actor2 = fixture.actor;
    const read = { requestId, operation: "get-project-hierarchy", actor: actor2, payload: { projectId } };
    if (operation === "get-project-hierarchy") return host.invoke(read);
    let fields;
    if (hasSeasonFields(args)) {
      fields = args;
    } else {
      const explicitKey = args.idempotencyKey === void 0 ? void 0 : asIdempotencyKey(args.idempotencyKey);
      const scope = JSON.stringify([projectId, explicitKey === void 0 ? "call" : "key", explicitKey ?? callId]);
      let defaults = frozen.get(scope);
      if (!defaults) {
        const response = await host.invoke(read);
        if (!response.ok) return response;
        if (response.result.operation !== "get-project-hierarchy") throw new Error("Unexpected Host hierarchy response.");
        const { hierarchy: hierarchy2 } = response.result;
        if (hierarchy2.project.id !== projectId || hierarchy2.team.id !== actor2.teamId) throw new Error("Unexpected Host project.");
        const id = crypto.randomUUID();
        defaults = frozen.get(scope) ?? {
          title: `\u7B2C ${hierarchy2.seasons.length + 1} \u5B63`,
          firstEpisodeTitle: "\u7B2C\u4E00\u96C6",
          expectedProjectRevision: hierarchy2.project.revision,
          seasonId: `season-${id}`,
          firstEpisodeId: `episode-${id}`,
          idempotencyKey: id
        };
        frozen.set(scope, defaults);
      }
      fields = { ...defaults, ...args };
    }
    const payload = {
      projectId,
      seasonId: asSeasonId(fields.seasonId),
      title: fields.title.trim(),
      firstEpisodeId: asEpisodeId(fields.firstEpisodeId),
      firstEpisodeTitle: fields.firstEpisodeTitle.trim(),
      expectedProjectRevision: fields.expectedProjectRevision,
      idempotencyKey: asIdempotencyKey(fields.idempotencyKey)
    };
    const requestHash = asRequestHash(args.requestHash ?? await hashRequest(payload, crypto.subtle));
    signal?.throwIfAborted();
    return host.invoke({ requestId, operation: "create-season", actor: actor2, payload: { ...payload, requestHash } });
  };
}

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

// src/dsh-adapter/routes.ts
var HOST_ROUTE = "/api/script-studio/v1/host";
var TOOL_SMOKE_ROUTE = "/api/script-studio/v1/tool-smoke";

// src/dsh-adapter/host.ts
var ScriptStudioHostService = class extends Service {
  fixture;
  identity = {
    ...DEV_HOST,
    hostInstanceId: `dsh-${process.pid}`
  };
  constructor(ctx) {
    super(ctx, "scriptStudioHost");
    this.fixture = createStage2DevHostFixture();
  }
  invoke(invocation) {
    return this.fixture.api.handle({ contractVersion: HOST_CONTRACT_VERSION, host: this.identity, invocation });
  }
};
function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new DomainError("validation", `${label} must be an object.`);
  return value;
}
function string(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) throw new DomainError("validation", `${label} must be a non-empty string.`);
  return value;
}
function role(value) {
  const roles = ["owner", "admin", "editor", "writer", "reviewer", "viewer"];
  const candidate = string(value, "actor.role");
  if (!roles.includes(candidate)) throw new DomainError("validation", "actor.role is not supported.");
  return candidate;
}
function actor(value) {
  const input = object(value, "actor");
  return { teamId: asTeamId(string(input.teamId, "actor.teamId")), memberId: asMemberId(string(input.memberId, "actor.memberId")), role: role(input.role) };
}
function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) throw new DomainError("validation", `${label} must be a positive integer.`);
  return value;
}
function requestIdOf(value) {
  try {
    const input = object(value, "request");
    const invocation = object(input.invocation, "invocation");
    return typeof invocation.requestId === "string" && invocation.requestId.trim() ? invocation.requestId : "invalid-request";
  } catch {
    return "invalid-request";
  }
}
function parseHostRequest(value) {
  const input = object(value, "request");
  const contractVersion = string(input.contractVersion, "contractVersion");
  const hostInput = object(input.host, "host");
  if (hostInput.kind !== "dsh") throw new DomainError("validation", "DSH Host requires host.kind=dsh.");
  const host = {
    kind: "dsh",
    name: string(hostInput.name, "host.name"),
    hostVersion: string(hostInput.hostVersion, "host.hostVersion"),
    hostInstanceId: string(hostInput.hostInstanceId, "host.hostInstanceId"),
    adapterVersion: string(hostInput.adapterVersion, "host.adapterVersion")
  };
  const invocationInput = object(input.invocation, "invocation");
  const requestId = string(invocationInput.requestId, "invocation.requestId");
  const operation = string(invocationInput.operation, "invocation.operation");
  if (operation === "capabilities") return { contractVersion, host, invocation: { requestId, operation } };
  const invocationActor = actor(invocationInput.actor);
  const payload = object(invocationInput.payload, "invocation.payload");
  const projectId = asProjectId(string(payload.projectId, "payload.projectId"));
  if (operation === "get-project-hierarchy") {
    return { contractVersion, host, invocation: { requestId, operation, actor: invocationActor, payload: { projectId } } };
  }
  if (operation !== "create-season") throw new DomainError("validation", `Unsupported Host operation: ${operation}.`);
  return {
    contractVersion,
    host,
    invocation: {
      requestId,
      operation,
      actor: invocationActor,
      payload: {
        projectId,
        seasonId: asSeasonId(string(payload.seasonId, "payload.seasonId")),
        title: string(payload.title, "payload.title"),
        firstEpisodeId: asEpisodeId(string(payload.firstEpisodeId, "payload.firstEpisodeId")),
        firstEpisodeTitle: string(payload.firstEpisodeTitle, "payload.firstEpisodeTitle"),
        expectedProjectRevision: positiveInteger(payload.expectedProjectRevision, "payload.expectedProjectRevision"),
        idempotencyKey: asIdempotencyKey(string(payload.idempotencyKey, "payload.idempotencyKey")),
        requestHash: asRequestHash(string(payload.requestHash, "payload.requestHash"))
      }
    }
  };
}
function errorResponse(value, cause) {
  const error = cause instanceof DomainError ? cause : new DomainError("validation", cause instanceof Error ? cause.message : String(cause));
  return {
    requestId: requestIdOf(value),
    contractVersion: HOST_CONTRACT_VERSION,
    ok: false,
    error: { code: error.code, message: error.message, requestId: requestIdOf(value), details: error.details }
  };
}
function sendJson(res, status, body) {
  const encoded = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("content-length", Buffer.byteLength(encoded));
  res.end(encoded);
}
function statusFor(response) {
  if (response.ok) return 200;
  return { validation: 400, forbidden: 403, "not-found": 404, "invalid-state": 409, "revision-conflict": 409 }[response.error.code];
}
function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = "";
    const onData = (chunk) => {
      size += Buffer.byteLength(chunk);
      if (size > maxBytes) {
        cleanup();
        reject(new DomainError("validation", "Host request body is too large."));
        req.destroy();
        return;
      }
      body += chunk.toString();
    };
    const onEnd = () => {
      cleanup();
      resolve(body);
    };
    const onError = (cause) => {
      cleanup();
      reject(cause);
    };
    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
    };
    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
  });
}
function registerHostRoute(ctx, service) {
  return ctx.webServer.register({
    kind: "exact",
    path: HOST_ROUTE,
    async handler(req, res) {
      if (req.method !== "POST") {
        res.setHeader("allow", "POST");
        sendJson(res, 405, { ok: false, error: { code: "validation", message: "Only POST is supported.", requestId: "method-not-allowed" } });
        return;
      }
      let input;
      try {
        input = JSON.parse(await readBody(req));
      } catch (cause) {
        const response = errorResponse(void 0, cause);
        sendJson(res, statusFor(response), response);
        return;
      }
      try {
        const response = await service.fixture.api.handle(parseHostRequest(input));
        sendJson(res, statusFor(response), response);
      } catch (cause) {
        const response = errorResponse(input, cause);
        sendJson(res, statusFor(response), response);
      }
    }
  });
}
function registerToolSmokeRoute(ctx) {
  return ctx.webServer.register({
    kind: "exact",
    path: TOOL_SMOKE_ROUTE,
    async handler(req, res) {
      if (req.method !== "GET") {
        res.setHeader("allow", "GET");
        sendJson(res, 405, { ok: false, error: { code: "validation", message: "Only GET is supported.", requestId: "method-not-allowed" } });
        return;
      }
      const controller = new AbortController();
      req.once("aborted", () => {
        controller.abort();
      });
      const result = await ctx.tools.execute({
        callId: CallId(`script-studio-smoke-${Date.now()}`),
        name: "script_studio_capabilities",
        arguments: {},
        signal: controller.signal
      });
      if (result.isError) {
        sendJson(res, 500, { ok: false, error: result.error.message });
        return;
      }
      sendJson(res, 200, { ok: true, toolName: "script_studio_capabilities", value: result.value });
    }
  });
}
function textResponse(response) {
  return JSON.stringify(response);
}
function requestFor(service, invocation) {
  return service.invoke(invocation);
}
function registerTools(ctx, service) {
  const invoke = createDevHostTools({ invoke: (invocation) => requestFor(service, invocation) }, service.fixture);
  const disposers = [
    ctx.tools.register(defineTool({
      name: "script_studio_capabilities",
      description: "\u67E5\u770B\u672C\u5730\u5267\u672C\u793A\u4F8B\u5F53\u524D\u652F\u6301\u7684\u64CD\u4F5C\u3002",
      parameters: {},
      output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: value }] },
      async execute(args, exec) {
        return textResponse(await invoke("capabilities", args, exec.callId));
      }
    })),
    ctx.tools.register(defineTool({
      name: "script_studio_get_project_hierarchy",
      description: "\u8BFB\u53D6\u5F53\u524D\u672C\u5730\u793A\u4F8B\u9879\u76EE\u53CA\u5176\u5206\u5B63\u3001\u5206\u96C6\u3002\u76F4\u63A5\u7528 {} \u8C03\u7528\u3002",
      parameters: { projectId: { type: "string" } },
      output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: value }] },
      isConcurrencySafe: () => true,
      async execute(args, exec) {
        return textResponse(await invoke("get-project-hierarchy", args, exec.callId));
      }
    })),
    ctx.tools.register(defineTool({
      name: "script_studio_create_season",
      description: "\u4E3A\u5F53\u524D\u672C\u5730\u793A\u4F8B\u6DFB\u52A0\u4E0B\u4E00\u5B63\u53CA\u9996\u96C6\u3002\u7528 {} \u91C7\u7528\u9ED8\u8BA4\u6807\u9898\uFF0C\u4F5C\u8005\u7ED9\u4E86\u6807\u9898\u65F6\u53EA\u4F20\u76F8\u5E94\u5B57\u6BB5\u3002\u6309\u56DE\u6267\u4E2D\u7684 ok \u548C\u9519\u8BEF\u7801\u62A5\u544A\u7ED3\u679C\u3002\u793A\u4F8B\u5728\u5BBF\u4E3B\u91CD\u542F\u540E\u91CD\u7F6E\u3002",
      parameters: {
        title: { type: "string", description: "\u5B63\u6807\u9898" },
        firstEpisodeTitle: { type: "string", description: "\u9996\u96C6\u6807\u9898" },
        projectId: { type: "string" },
        seasonId: { type: "string" },
        firstEpisodeId: { type: "string" },
        expectedProjectRevision: { type: "integer" },
        idempotencyKey: { type: "string" },
        requestHash: { type: "string" }
      },
      output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: value }] },
      async execute(args, exec) {
        const callId = JSON.stringify([exec.agent?.id, exec.callId]);
        return textResponse(await invoke("create-season", args, callId, exec.signal));
      }
    }))
  ];
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}
var name = "script-studio-host";
var inject = ["tools", "webServer"];
function apply(ctx) {
  ctx.plugin(ScriptStudioHostService);
  ctx.inject(["scriptStudioHost"], (readyCtx) => {
    readyCtx.effect(() => registerHostRoute(readyCtx, readyCtx.scriptStudioHost), "script-studio: host HTTP route");
    readyCtx.effect(() => registerToolSmokeRoute(readyCtx), "script-studio: tool smoke route");
    readyCtx.effect(() => registerTools(readyCtx, readyCtx.scriptStudioHost), "script-studio: Host Contract tools");
  });
}

// src/adapter.ts
var DshScriptStudioAdapter = class {
  constructor(api, options) {
    this.api = api;
    this.identity = { kind: "dsh", name: "DeepSeek Harness", ...options };
  }
  identity;
  invoke(invocation) {
    return this.api.handle({ contractVersion: HOST_CONTRACT_VERSION, host: this.identity, invocation });
  }
};
export {
  DshScriptStudioAdapter,
  apply,
  inject,
  name
};
//# sourceMappingURL=index.js.map
