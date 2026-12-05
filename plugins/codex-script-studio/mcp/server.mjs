// mcp/server.ts
import { webcrypto } from "node:crypto";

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

// src/index.ts
var CodexScriptStudioAdapter = class {
  constructor(api, options) {
    this.api = api;
    this.identity = { kind: "codex", name: "Codex", ...options };
  }
  identity;
  invoke(invocation) {
    return this.api.handle({ contractVersion: HOST_CONTRACT_VERSION, host: this.identity, invocation });
  }
};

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
function createDevHostTools(host, fixture2, crypto = globalThis.crypto) {
  const frozen = /* @__PURE__ */ new Map();
  return async function invokeTool2(operation, rawArgs, callId, signal) {
    signal?.throwIfAborted();
    const args = parseArguments(operation, rawArgs);
    const requestId = crypto.randomUUID();
    if (operation === "capabilities") return host.invoke({ requestId, operation });
    const projectId = args.projectId === void 0 ? fixture2.projectId : asProjectId(args.projectId);
    const actor = fixture2.actor;
    const read = { requestId, operation: "get-project-hierarchy", actor, payload: { projectId } };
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
        if (hierarchy2.project.id !== projectId || hierarchy2.team.id !== actor.teamId) throw new Error("Unexpected Host project.");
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
    return host.invoke({ requestId, operation: "create-season", actor, payload: { ...payload, requestHash } });
  };
}

// mcp/server.ts
var fixture = createStage2DevHostFixture();
var adapter = new CodexScriptStudioAdapter(fixture.api, {
  hostVersion: "0.150.1",
  hostInstanceId: "codex-mcp-stdio",
  adapterVersion: "0.1.0"
});
var invokeTool = createDevHostTools(adapter, fixture, webcrypto);
var TOOLS = [
  {
    name: "script_studio_capabilities",
    operation: "capabilities",
    description: "Check which Script Studio operations are available in this local example.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} }
  },
  {
    name: "script_studio_get_project_hierarchy",
    operation: "get-project-hierarchy",
    description: "Read the current local example project and its seasons and episodes. Call with {}.",
    inputSchema: { type: "object", additionalProperties: false, properties: { projectId: { type: "string", minLength: 1 } } }
  },
  {
    name: "script_studio_create_season",
    operation: "create-season",
    description: "Add the next season and its first episode to this local example. Call with {} or just the titles the author supplied.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        title: { type: "string", minLength: 1 },
        firstEpisodeTitle: { type: "string", minLength: 1 },
        projectId: { type: "string", minLength: 1 },
        seasonId: { type: "string", minLength: 1 },
        firstEpisodeId: { type: "string", minLength: 1 },
        expectedProjectRevision: { type: "integer", minimum: 1 },
        idempotencyKey: { type: "string", minLength: 1 },
        requestHash: { type: "string", minLength: 1 }
      }
    }
  }
];
function textResult(response) {
  return response.ok ? { content: [{ type: "text", text: JSON.stringify(response.result) }] } : { content: [{ type: "text", text: JSON.stringify({ code: response.error.code, message: response.error.message, requestId: response.error.requestId }) }], isError: true };
}
async function handle(request) {
  if (request.method.startsWith("notifications/")) return null;
  if (request.id === void 0) return null;
  try {
    switch (request.method) {
      case "initialize":
        return { jsonrpc: "2.0", id: request.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "script-studio", version: HOST_CONTRACT_VERSION } } };
      case "ping":
        return { jsonrpc: "2.0", id: request.id, result: {} };
      case "tools/list":
        return { jsonrpc: "2.0", id: request.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } };
      case "tools/call": {
        const params = request.params ?? {};
        const name = typeof params.name === "string" ? params.name : "";
        const tool = TOOLS.find((candidate) => candidate.name === name);
        if (!tool) return { jsonrpc: "2.0", id: request.id, error: { code: -32602, message: `Unknown tool: ${name}` } };
        const args = params.arguments === void 0 ? {} : params.arguments;
        const response = await invokeTool(tool.operation, args, JSON.stringify(request.id));
        return { jsonrpc: "2.0", id: request.id, result: textResult(response) };
      }
      default:
        return { jsonrpc: "2.0", id: request.id, error: { code: -32601, message: `Method not found: ${request.method}` } };
    }
  } catch (cause) {
    return { jsonrpc: "2.0", id: request.id, error: { code: -32602, message: cause instanceof Error ? cause.message : String(cause) } };
  }
}
function write(response) {
  process.stdout.write(`${JSON.stringify(response)}
`);
}
var buffer = "";
var queue = Promise.resolve();
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    queue = queue.then(async () => {
      let request;
      try {
        request = JSON.parse(line);
      } catch {
        write({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        return;
      }
      const response = await handle(request);
      if (response) write(response);
    });
  }
});
process.stdin.on("end", () => {
  void queue;
});
