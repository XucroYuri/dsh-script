import { describe, expect, it } from 'vitest'
import {
  asEpisodeId, asProjectId, asSceneId, asSeasonId, asSequenceId, assertProjectHierarchy, deriveStoryOrder,
  type ProjectHierarchy,
} from '../src/index.js'
import { hierarchy } from './fixtures.js'
import { hierarchySample, shuffled } from './hierarchy-samples.js'

function rejects(value: ProjectHierarchy, message: string): void {
  expect(() => assertProjectHierarchy(value)).toThrowError(expect.objectContaining({ name: 'DomainError', code: 'validation', message }))
}

function sample(seed: number) {
  return hierarchySample({
    seasons: 2 + seed % 4,
    episodesPerSeason: 1 + seed % 3,
    sequencesPerEpisode: 2,
    scenesPerEpisode: 3,
    beatsPerScene: 2,
  }, seed)
}

describe('hierarchy properties', () => {
  it('returns the exact story order and preserves every input array across 48 generated permutations', () => {
    for (let seed = 0; seed < 48; seed++) {
      const value = sample(seed)
      for (const rows of [value.seasons, value.episodes, value.sequences, value.scenes, value.beats]) {
        for (const row of rows) Object.freeze(row)
        Object.freeze(rows)
      }
      assertProjectHierarchy(value)
      const expected = Array.from({ length: value.episodes.length }, (_, i) => [asEpisodeId(`episode-${i + 1}`), i + 1])
      const episodes = Object.freeze(value.episodes.map(episode => Object.freeze({ ...episode, storyOrder: 0 })))
      expect([...deriveStoryOrder(value.seasons, episodes)], `seed ${seed}`).toEqual(expected)
    }
  })

  it('preserves story order in uneven Seasons and distinguishes wrong and invalid story order', () => {
    const value = hierarchySample({ seasons: 2, episodesPerSeason: 3, sequencesPerEpisode: 0, scenesPerEpisode: 0, beatsPerScene: 0 }, 7)
    value.episodes = value.episodes.filter(episode => episode.storyOrder <= 4)
    assertProjectHierarchy(value)
    expect([...deriveStoryOrder(value.seasons, value.episodes).values()]).toEqual([1, 2, 3, 4])
    const wrong = value.episodes.map(episode => episode.storyOrder === 4 ? { ...episode, storyOrder: 2 } : episode)
    rejects({ ...value, episodes: wrong }, 'Episode storyOrder must follow Season and Episode positions.')
    const unsafe = value.episodes.map(episode => episode.storyOrder === 4 ? { ...episode, storyOrder: Number.MAX_SAFE_INTEGER + 1 } : episode)
    rejects({ ...value, episodes: unsafe }, 'Episode.storyOrder must be a positive safe integer.')
  })

  it('preserves standalone ordering with ties, repeated IDs, repeated Seasons and absent Seasons', () => {
    const base = hierarchy()
    const [a, b, absent] = ['A', 'B', 'missing'].map(asSeasonId)
    const seasons = [a, b, a].map((id, i) => ({ ...base.seasons[0]!, id, position: i === 2 ? 2 : 1 }))
    const episodes = [
      { id: asEpisodeId('b'), seasonId: b, position: 1 }, { id: asEpisodeId('z'), seasonId: a, position: 1 },
      { id: asEpisodeId('a'), seasonId: a, position: 1 }, { id: asEpisodeId('z'), seasonId: a, position: 2 },
      { id: asEpisodeId('absent'), seasonId: absent, position: 1 },
    ].map(row => ({ ...base.episodes[0]!, ...row }))
    for (let seed = 0; seed < 16; seed++) {
      expect([...deriveStoryOrder(shuffled(seasons, seed), shuffled(episodes, seed + 1))]).toEqual([['a', 5], ['z', 7], ['b', 4]])
    }
  })

  it.each(['seasons', 'episodes', 'sequences', 'scenes', 'beats'] as const)('checks one-based contiguous positions in %s under permutation', kind => {
    for (let seed = 0; seed < 12; seed++) {
      const value = sample(seed)
      const label = { seasons: 'Season', episodes: `Episode in Season ${value.episodes[0]!.seasonId}`,
        sequences: `Sequence in Episode ${value.sequences[0]!.episodeId}`, scenes: `Scene in Episode ${value.scenes[0]!.episodeId}`,
        beats: `Beat in Scene ${value.beats[0]!.sceneId}` }[kind]
      for (const position of [0, value[kind].length + 1]) {
        const rows = value[kind].map((row, i) => i === 0 ? { ...row, position } : row)
        rejects({ ...value, [kind]: rows }, position === 0 ? `${label}.position must be a positive safe integer.` : `${label} positions must be contiguous and one-based.`)
      }
    }
  })

  it('validates immediate parents and Project ownership, including optional Scene sequences', () => {
    for (let seed = 0; seed < 12; seed++) {
      const value = sample(seed)
      const scene = value.scenes[0]!, beat = value.beats[0]!, sequence = value.sequences[0]!
      const otherSequence = value.sequences.find(row => row.episodeId !== scene.episodeId)!
      const otherScene = value.scenes.find(row => row.episodeId !== beat.episodeId)!
      const projectId = asProjectId('another-project')
      rejects({ ...value, seasons: [{ ...value.seasons[0]!, projectId }, ...value.seasons.slice(1)] }, 'Season must belong to the hierarchy Project.')
      rejects({ ...value, episodes: [{ ...value.episodes[0]!, seasonId: asSeasonId('absent') }, ...value.episodes.slice(1)] }, 'Episode must belong to a Season in the hierarchy Project.')
      rejects({ ...value, sequences: [{ ...sequence, projectId }, ...value.sequences.slice(1)] }, 'Sequence must belong to an Episode in the hierarchy Project.')
      rejects({ ...value, scenes: [{ ...scene, sequenceId: asSequenceId('absent') }, ...value.scenes.slice(1)] }, 'Scene sequence must belong to the hierarchy.')
      rejects({ ...value, scenes: [{ ...scene, sequenceId: otherSequence.id }, ...value.scenes.slice(1)] }, 'Scene and Sequence must belong to the same Episode.')
      rejects({ ...value, beats: [{ ...beat, sceneId: asSceneId('absent') }, ...value.beats.slice(1)] }, 'Beat must belong to a Scene in the hierarchy Project.')
      rejects({ ...value, beats: [{ ...beat, sceneId: otherScene.id }, ...value.beats.slice(1)] }, 'Beat and Scene must belong to the same Episode.')
    }
  })

  it('reports position errors in input parent order before an empty Season or story-order drift', () => {
    const value = sample(0)
    value.episodes = value.episodes.map(row => ({ ...row, position: 2, storyOrder: 0 }))
    for (const seasons of [value.seasons, [...value.seasons].reverse()]) {
      rejects({ ...value, seasons }, `Episode in Season ${seasons[0]!.id} positions must be contiguous and one-based.`)
      const onlyLast = value.episodes.filter(row => row.seasonId === seasons[1]!.id)
      rejects({ ...value, seasons, episodes: onlyLast }, `Episode in Season ${seasons[1]!.id} positions must be contiguous and one-based.`)
    }
  })
})
