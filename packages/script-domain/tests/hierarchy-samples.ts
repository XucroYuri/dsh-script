import {
  asBeatId, asEpisodeId, asSceneId, asSeasonId, asSequenceId,
  type Beat, type Episode, type ProjectHierarchy, type Scene, type Season, type Sequence,
} from '../src/index.js'
import { hierarchy } from './fixtures.js'

export function shuffled<T>(rows: readonly T[], seed: number): T[] {
  const result = [...rows]
  for (let index = result.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const swapIndex = Math.floor((seed / 2 ** 32) * (index + 1))
    const previous = result[index]!
    result[index] = result[swapIndex]!
    result[swapIndex] = previous
  }
  return result
}

export function hierarchySample(shape: {
  seasons: number
  episodesPerSeason: number
  sequencesPerEpisode: number
  scenesPerEpisode: number
  beatsPerScene: number
}, seed: number): ProjectHierarchy {
  const template = hierarchy()
  const seasons: Season[] = []
  const episodes: Episode[] = []
  const sequences: Sequence[] = []
  const scenes: Scene[] = []
  const beats: Beat[] = []
  for (let seasonPosition = 1; seasonPosition <= shape.seasons; seasonPosition++) {
    const seasonId = asSeasonId(`season-${seasonPosition}`)
    seasons.push({ ...template.seasons[0]!, id: seasonId, position: seasonPosition })
    for (let episodePosition = 1; episodePosition <= shape.episodesPerSeason; episodePosition++) {
      const storyOrder = episodes.length + 1
      const episodeId = asEpisodeId(`episode-${storyOrder}`)
      episodes.push({ ...template.episodes[0]!, id: episodeId, seasonId, position: episodePosition, storyOrder })
      for (let position = 1; position <= shape.sequencesPerEpisode; position++) {
        sequences.push({ ...template.sequences[0]!, id: asSequenceId(`seq-${storyOrder}-${position}`), episodeId, position })
      }
      for (let scenePosition = 1; scenePosition <= shape.scenesPerEpisode; scenePosition++) {
        // Include both direct Scenes and Scenes grouped into a Sequence.
        const sequencePosition = scenePosition % (shape.sequencesPerEpisode + 1)
        const sequenceId = sequencePosition === 0 ? null : asSequenceId(`seq-${storyOrder}-${sequencePosition}`)
        const sceneId = asSceneId(`scene-${storyOrder}-${scenePosition}`)
        scenes.push({ ...template.scenes[0]!, id: sceneId, episodeId, sequenceId, position: scenePosition })
        for (let position = 1; position <= shape.beatsPerScene; position++) {
          beats.push({ ...template.beats[0]!, id: asBeatId(`beat-${storyOrder}-${scenePosition}-${position}`), episodeId, sceneId, position })
        }
      }
    }
  }
  return {
    ...template,
    seasons: shuffled(seasons, seed),
    episodes: shuffled(episodes, seed + 1),
    sequences: shuffled(sequences, seed + 2),
    scenes: shuffled(scenes, seed + 3),
    beats: shuffled(beats, seed + 4),
  }
}
