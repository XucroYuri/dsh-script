import { bench, describe } from 'vitest'
import * as current from '../src/hierarchy.js'
import { hierarchySample } from './hierarchy-samples.js'

// Point HIERARCHY_BENCH_MODULE at another checkout's src/hierarchy.ts to measure that revision.
// pnpm --filter @script-studio/domain exec vitest bench --run tests/hierarchy.bench.ts
const api: typeof current = process.env.HIERARCHY_BENCH_MODULE ? await import(process.env.HIERARCHY_BENCH_MODULE) : current
const seed = 20261205
const small = hierarchySample({ seasons: 2, episodesPerSeason: 3, sequencesPerEpisode: 1, scenesPerEpisode: 2, beatsPerScene: 2 }, seed)
const manySeasons = hierarchySample({ seasons: 8192, episodesPerSeason: 2, sequencesPerEpisode: 0, scenesPerEpisode: 0, beatsPerScene: 0 }, seed)
const manyScenes = hierarchySample({ seasons: 8, episodesPerSeason: 24, sequencesPerEpisode: 2, scenesPerEpisode: 32, beatsPerScene: 3 }, seed)
const largeRun = { time: 0, iterations: 7, warmupTime: 0, warmupIterations: 2 }

describe('hierarchy functions on identical seeded input', () => {
  bench('deriveStoryOrder / small', () => { api.deriveStoryOrder(small.seasons, small.episodes) })
  bench('assertProjectHierarchy / small', () => { api.assertProjectHierarchy(small) })
  bench('deriveStoryOrder / many Seasons', () => { api.deriveStoryOrder(manySeasons.seasons, manySeasons.episodes) }, largeRun)
  bench('assertProjectHierarchy / many Scenes', () => { api.assertProjectHierarchy(manyScenes) }, largeRun)
})
