import { DomainError } from './errors.js'
import type { EpisodeId, SeasonId } from './ids.js'
import type { Episode, Project, ProjectHierarchy, Season } from './model.js'

function invalid(message: string): never {
  throw new DomainError('validation', message)
}

function assertPositive(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 1) invalid(`${field} must be a positive safe integer.`)
}

function assertContiguous(rows: readonly { position: number }[] | undefined, field: string): void {
  if (!rows?.length) return
  const positions = [...rows].map(row => row.position).sort((left, right) => left - right)
  const positionField = `${field}.position`
  for (let index = 0; index < positions.length; index++) {
    const position = positions[index]!
    assertPositive(position, positionField)
    if (position !== index + 1) invalid(`${field} positions must be contiguous and one-based.`)
  }
}

function groupByParent<T, Key extends keyof T>(rows: readonly T[], key: Key): Map<T[Key], T[]> {
  const groups = new Map<T[Key], T[]>()
  for (const row of rows) {
    const parentId = row[key]
    const group = groups.get(parentId)
    if (group) group.push(row)
    else groups.set(parentId, [row])
  }
  return groups
}

function compareStoryPosition(left: Season | Episode, right: Season | Episode): number {
  return left.position - right.position || left.id.localeCompare(right.id)
}

export function deriveStoryOrder(seasons: readonly Season[], episodes: readonly Episode[]): Map<Episode['id'], number> {
  const result = new Map<Episode['id'], number>()
  if (seasons.length === 0) return result
  const orderedSeasons = [...seasons].sort(compareStoryPosition)
  const episodesBySeason = groupByParent(episodes, 'seasonId')
  for (const siblings of episodesBySeason.values()) siblings.sort(compareStoryPosition)
  let storyOrder = 1
  for (const season of orderedSeasons) {
    for (const episode of episodesBySeason.get(season.id) ?? []) result.set(episode.id, storyOrder++)
  }
  return result
}

export function assertProjectHierarchy(hierarchy: ProjectHierarchy): void {
  const { team, ip, project } = hierarchy
  if (ip.teamId !== team.id) invalid('IP must belong to the hierarchy Team.')
  if (project.teamId !== team.id || project.ipId !== ip.id) invalid('Project must belong to the hierarchy Team and IP.')
  if (hierarchy.seasons.length === 0) invalid('Project must contain at least one Season.')

  assertContiguous(hierarchy.seasons, 'Season')
  const seasonPositions = new Map(hierarchy.seasons.map(season => [season.id, season.position]))
  if (seasonPositions.size !== hierarchy.seasons.length) invalid('Season IDs must be unique.')
  for (const season of hierarchy.seasons) if (season.projectId !== project.id) invalid('Season must belong to the hierarchy Project.')

  const episodeIds = new Set(hierarchy.episodes.map(episode => episode.id))
  if (episodeIds.size !== hierarchy.episodes.length) invalid('Episode IDs must be unique.')
  for (const episode of hierarchy.episodes) {
    if (episode.projectId !== project.id || !seasonPositions.has(episode.seasonId)) invalid('Episode must belong to a Season in the hierarchy Project.')
  }
  const episodesBySeason = groupByParent(hierarchy.episodes, 'seasonId')
  const episodesPerSeason: number[] = []
  for (const season of hierarchy.seasons) {
    const episodes = episodesBySeason.get(season.id)
    assertContiguous(episodes, `Episode in Season ${season.id}`)
    episodesPerSeason[season.position - 1] = episodes?.length ?? 0
  }
  if (project.medium === 'episodic' && episodesBySeason.size !== hierarchy.seasons.length) {
    invalid('Every episodic Season must contain at least one Episode.')
  }

  // Validated positions let us compute story order by adding the Episode's position to the prior Seasons' total.
  let precedingEpisodes = 0
  const episodeOffsets = episodesPerSeason.map(count => {
    const offset = precedingEpisodes
    precedingEpisodes += count
    return offset
  })
  for (const episode of hierarchy.episodes) {
    assertPositive(episode.storyOrder, 'Episode.storyOrder')
    const seasonPosition = seasonPositions.get(episode.seasonId)!
    if (episode.storyOrder !== episodeOffsets[seasonPosition - 1]! + episode.position) invalid('Episode storyOrder must follow Season and Episode positions.')
  }

  if (project.medium === 'feature-film') {
    if (hierarchy.seasons.length !== 1 || hierarchy.seasons[0]?.system !== true) invalid('Feature film must have exactly one system Season.')
    if (hierarchy.episodes.length !== 1 || hierarchy.episodes[0]?.primary !== true) invalid('Feature film must have exactly one primary Episode.')
  }

  const sequencesById = new Map(hierarchy.sequences.map(sequence => [sequence.id, sequence]))
  if (sequencesById.size !== hierarchy.sequences.length) invalid('Sequence IDs must be unique.')
  for (const sequence of hierarchy.sequences) {
    if (sequence.projectId !== project.id || !episodeIds.has(sequence.episodeId)) invalid('Sequence must belong to an Episode in the hierarchy Project.')
  }
  const sequencesByEpisode = groupByParent(hierarchy.sequences, 'episodeId')
  for (const episode of hierarchy.episodes) assertContiguous(sequencesByEpisode.get(episode.id), `Sequence in Episode ${episode.id}`)

  const scenesById = new Map(hierarchy.scenes.map(scene => [scene.id, scene]))
  if (scenesById.size !== hierarchy.scenes.length) invalid('Scene IDs must be unique.')
  for (const scene of hierarchy.scenes) {
    if (scene.projectId !== project.id || !episodeIds.has(scene.episodeId)) invalid('Scene must belong to an Episode in the hierarchy Project.')
    if (scene.sequenceId !== null) {
      const sequence = sequencesById.get(scene.sequenceId)
      if (!sequence) invalid('Scene sequence must belong to the hierarchy.')
      if (sequence.episodeId !== scene.episodeId) invalid('Scene and Sequence must belong to the same Episode.')
    }
  }
  const scenesByEpisode = groupByParent(hierarchy.scenes, 'episodeId')
  for (const episode of hierarchy.episodes) assertContiguous(scenesByEpisode.get(episode.id), `Scene in Episode ${episode.id}`)

  const beatIds = new Set(hierarchy.beats.map(beat => beat.id))
  if (beatIds.size !== hierarchy.beats.length) invalid('Beat IDs must be unique.')
  for (const beat of hierarchy.beats) {
    const scene = scenesById.get(beat.sceneId)
    if (beat.projectId !== project.id || !episodeIds.has(beat.episodeId) || !scene) invalid('Beat must belong to a Scene in the hierarchy Project.')
    if (scene.episodeId !== beat.episodeId) invalid('Beat and Scene must belong to the same Episode.')
  }
  const beatsByScene = groupByParent(hierarchy.beats, 'sceneId')
  for (const scene of hierarchy.scenes) assertContiguous(beatsByScene.get(scene.id), `Beat in Scene ${scene.id}`)
}

export function createSeason(input: {
  project: Project
  existingSeasons: readonly Season[]
  existingEpisodes: readonly Episode[]
  seasonId: SeasonId
  title: string
  firstEpisodeId: EpisodeId
  firstEpisodeTitle: string
  expectedProjectRevision: number
}): { project: Project; season: Season; episode: Episode } {
  if (input.project.revision !== input.expectedProjectRevision) throw new DomainError('revision-conflict', 'Project revision changed before Season creation.')
  if (input.project.status !== 'active') throw new DomainError('invalid-state', 'Archived Project cannot create a Season.')
  if (input.project.medium !== 'episodic') throw new DomainError('invalid-state', 'Feature film cannot create another Season.')
  assertContiguous(input.existingSeasons, 'Season')
  if (input.existingSeasons.some(season => season.projectId !== input.project.id)) invalid('Every existing Season must belong to the Project.')
  if (input.existingSeasons.some(season => season.id === input.seasonId)) invalid('Season ID already exists.')
  if (input.existingEpisodes.some(episode => episode.id === input.firstEpisodeId)) invalid('Episode ID already exists.')
  const title = input.title.trim()
  if (!title) invalid('Season title is required.')
  const episodeTitle = input.firstEpisodeTitle.trim()
  if (!episodeTitle) invalid('First Episode title is required.')
  const seasonPosition = input.existingSeasons.length + 1
  return {
    project: { ...input.project, revision: input.project.revision + 1 },
    season: {
      id: input.seasonId,
      projectId: input.project.id,
      title,
      position: seasonPosition,
      status: 'active',
      revision: 1,
      system: false,
    },
    episode: {
      id: input.firstEpisodeId,
      projectId: input.project.id,
      seasonId: input.seasonId,
      title: episodeTitle,
      position: 1,
      storyOrder: input.existingEpisodes.length + 1,
      status: 'draft',
      revision: 1,
      primary: false,
      currentDraftVersionId: null,
      currentApprovedVersionId: null,
    },
  }
}
