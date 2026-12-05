import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { EpisodeDto, GetProjectHierarchyResponse, SeasonDto } from '@script-studio/contracts/dto'
import { zhCN as t } from './dsh-adapter/locale.js'
import { applyCreatedSeason, invokeStudio, readStudio, seasonCommand, StudioRequestError, type CreateSeason } from './dsh-adapter/studio-request.js'
import { studioStyle } from './dsh-adapter/studio-style.js'

type FooterProps = PropsRuntime<'sidebar.footer.action'>
type OverlayProps = PropsRuntime<'shell.overlay'>
type Studio = Awaited<ReturnType<typeof readStudio>>
type WriteStatus = { kind: 'idle' | 'pending' | 'uncertain' } | { kind: 'error'; message: string } | { kind: 'success'; seasonId: string; message: string }
const drawerId = 'script-studio-drawer'

function StudioIcon({ close = false }: { close?: boolean }): ReactNode {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {close ? <path d="m6 6 12 12M18 6 6 18" /> : <><rect x="4.5" y="3.5" width="15" height="17" rx="2" /><path d="M8 8h8m-8 4h8m-8 4h4" /></>}
  </svg>
}

const pageSize = 24

function ListControls({ total, limit, label, setLimit }: { total: number; limit: number; label: string; setLimit: (count: number) => void }) {
  const more = useRef<HTMLButtonElement>(null)
  if (total <= pageSize) return null
  const hasMore = limit < total
  return <div className="script-studio__actions">
    <button type="button" className="script-studio__button" ref={more} onClick={() => setLimit(hasMore ? limit + pageSize : pageSize)}>{hasMore ? label : t.collapse}</button>
    {hasMore && limit > pageSize && <button type="button" className="script-studio__button" onClick={() => { more.current?.focus(); setLimit(pageSize) }}>{t.collapse}</button>}
  </div>
}

function EpisodeList({ episodes, film }: { episodes: readonly EpisodeDto[]; film: boolean }) {
  const [limit, setLimit] = useState(pageSize)
  if (!episodes.length) return <p className="script-studio__muted">{t.noEpisodes}</p>
  return <>
    <ul className="script-studio__episodes" role="list">{episodes.slice(0, limit).map(episode => <li key={episode.id}>
      {film ? episode.title : t.structureLabel(episode.position, episode.title, '集')}{episode.status === 'archived' && `　${t.archived}`}
    </li>)}</ul>
    <ListControls total={episodes.length} limit={limit} label={t.moreEpisodes} setLimit={setLimit} />
  </>
}

function SeasonRow({ season, episodes, latest, film, added }: { season: SeasonDto; episodes: readonly EpisodeDto[]; latest: boolean; film: boolean; added: boolean }) {
  const [expanded, setExpanded] = useState(latest)
  const id = useId()
  const multiple = !film && episodes.length > 1
  const title = t.structureLabel(season.position, season.title, '季') + (season.status === 'archived' ? `　${t.archived}` : '')
  return <li className={added ? 'script-studio__revealed' : undefined}>
    {multiple ? <button type="button" className="script-studio__button script-studio__season" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      <strong>{title}</strong><span className="script-studio__muted">{t.episodeCount(episodes.length)}</span>
    </button> : !film && <strong>{title}</strong>}
    <div id={id} hidden={multiple && !expanded}>
      {(!multiple || expanded) && <EpisodeList episodes={episodes} film={film} />}
    </div>
  </li>
}

const ProjectStructure = memo(function ProjectStructure({ hierarchy, addedId }: { hierarchy: GetProjectHierarchyResponse; addedId: string | null }) {
  const [limit, setLimit] = useState(pageSize)
  const episodesBySeason = useMemo(() => {
    const grouped = new Map<string, EpisodeDto[]>()
    for (const episode of hierarchy.episodes) {
      const group = grouped.get(episode.seasonId)
      if (group) group.push(episode)
      else grouped.set(episode.seasonId, [episode])
    }
    for (const group of grouped.values()) group.sort((a, b) => a.position - b.position)
    return grouped
  }, [hierarchy.episodes])
  const seasons = useMemo(() => [...hierarchy.seasons].sort((a, b) => b.position - a.position), [hierarchy.seasons])
  const film = hierarchy.project.medium === 'feature-film'
  const headingId = useId()
  return <section aria-labelledby={headingId}>
    <h3 id={headingId}>{film ? t.filmScript : t.seasons}</h3>
    <ol className="script-studio__list" role="list">
      {seasons.slice(0, limit).map((season, index) => <SeasonRow key={season.id} season={season} episodes={episodesBySeason.get(season.id) ?? []} latest={index === 0} film={film} added={season.id === addedId} />)}
    </ol>
    <ListControls total={seasons.length} limit={limit} label={t.earlierSeasons} setLimit={setLimit} />
  </section>
})

function StudioDrawer({ open, close }: { open: boolean; close: (restoreFocus: boolean) => void }): ReactNode {
  const [studio, setStudio] = useState<Studio | null>(null)
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [write, setWrite] = useState<WriteStatus>({ kind: 'idle' })
  const [seasonTitle, setSeasonTitle] = useState('')
  const [episodeTitle, setEpisodeTitle] = useState('')
  const addedId = write.kind === 'success' ? write.seasonId : null
  const readController = useRef<AbortController | null>(null)
  const verifiedAt = useRef(-Infinity)
  const refreshTimer = useRef<number | undefined>(undefined)
  const writing = useRef(false)
  const retryCommand = useRef<Omit<CreateSeason, 'requestId'> | null>(null)
  const mounted = useRef(false)
  const drawer = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const readRetryButton = useRef<HTMLButtonElement>(null)
  const focusRetry = useRef(false)
  const titleId = useId()
  const descriptionId = useId()
  const firstEpisodeHintId = useId()

  const confirm = useCallback((season: { id: string; title: string }) => {
    retryCommand.current = null
    setSeasonTitle('')
    setEpisodeTitle('')
    setWrite({ kind: 'success', seasonId: season.id, message: t.added(season.title) })
  }, [])

  const refresh = useCallback(async () => {
    if (readController.current || writing.current) return
    const controller = new AbortController()
    readController.current = controller
    setReading(true)
    setReadError(null)
    try {
      const next = await readStudio(controller.signal)
      if (!controller.signal.aborted) {
        setStudio(next)
        verifiedAt.current = performance.now()
        const pending = retryCommand.current?.payload
        const season = pending && next.hierarchy?.seasons.find(row => row.id === pending.seasonId && row.title === pending.title)
        if (pending && season && next.hierarchy?.episodes.some(row => row.id === pending.firstEpisodeId && row.seasonId === season.id && row.title === pending.firstEpisodeTitle)) {
          confirm(season)
        } else {
          setWrite(previous => previous.kind === 'success' && !next.hierarchy?.seasons.some(row => row.id === previous.seasonId) ? { kind: 'idle' } : previous)
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        verifiedAt.current = -Infinity
        if (cause instanceof StudioRequestError) setStudio(null)
        setReadError(cause instanceof StudioRequestError && cause.code === 'incompatible' ? t.versionError : t.readError)
      }
    } finally {
      if (readController.current === controller) {
        readController.current = null
        setReading(false)
      }
    }
  }, [confirm])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      readController.current?.abort()
      readController.current = null
    }
  }, [])
  useEffect(() => {
    if (!open || writing.current) return
    // Reversing a just-opened drawer can reuse the confirmed read. A stable reopen still revalidates.
    const remaining = 1500 - (performance.now() - verifiedAt.current)
    if (!retryCommand.current && remaining > 0) {
      refreshTimer.current = window.setTimeout(() => { void refresh() }, remaining)
      return () => window.clearTimeout(refreshTimer.current)
    }
    void refresh()
  }, [open, refresh])
  useLayoutEffect(() => { if (open) closeButton.current?.focus({ preventScroll: true }) }, [open])
  useLayoutEffect(() => {
    if (readError && open && focusRetry.current) readRetryButton.current?.focus({ preventScroll: true })
    focusRetry.current = false
  }, [open, readError])

  const hierarchy = studio?.hierarchy
  const isPending = write.kind === 'pending'
  const isUncertain = write.kind === 'uncertain'
  const closeDrawer = () => close(drawer.current?.contains(document.activeElement) === true)
  const retryRead = () => {
    if (readRetryButton.current === document.activeElement) closeButton.current?.focus({ preventScroll: true })
    void refresh()
  }
  const addSeason = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (writing.current || readController.current || readError || !studio?.canCreate || !hierarchy) return
    const nextSeason = hierarchy.seasons.length + 1
    const form = event.currentTarget
    const command = retryCommand.current ?? seasonCommand(hierarchy, seasonTitle.trim() || t.season(nextSeason), episodeTitle.trim() || t.firstEpisode)
    retryCommand.current = command
    const wasRetry = write.kind === 'uncertain'
    window.clearTimeout(refreshTimer.current)
    writing.current = true
    setWrite({ kind: 'pending' })
    let refreshAfterWrite = false
    try {
      const result = await invokeStudio(command)
      if (!mounted.current) return
      const updated = applyCreatedSeason(hierarchy, result, command)
      if (updated) setStudio({ ...studio, hierarchy: updated })
      refreshAfterWrite = wasRetry || !updated
      confirm(result.season)
    } catch (cause) {
      if (!mounted.current) return
      if (!(cause instanceof StudioRequestError)) {
        setWrite({ kind: 'uncertain' })
      } else {
        retryCommand.current = null
        if (cause.code === 'incompatible') {
          focusRetry.current = form.contains(document.activeElement)
          verifiedAt.current = -Infinity
          setStudio(null)
          setWrite({ kind: 'idle' })
          setReadError(t.versionError)
        } else {
          refreshAfterWrite = ['revision-conflict', 'invalid-state', 'forbidden'].includes(cause.code)
          setWrite({ kind: 'error', message: cause.code === 'revision-conflict' ? t.addConflict : t.addError })
        }
      }
    } finally {
      writing.current = false
      if (mounted.current && refreshAfterWrite) void refresh()
    }
  }

  const nextSeason = (hierarchy?.seasons.length ?? 0) + 1
  const busy = reading || isPending
  const status = isUncertain ? t.addUnconfirmed : write.kind === 'success' || write.kind === 'error' ? write.message : ''
  return <div data-script-studio className="script-studio__layer">
    <style>{studioStyle}</style>
    <section ref={drawer} id={drawerId} role="dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
      aria-hidden={!open || undefined} {...(!open && { inert: '' })} data-open={open} className="script-studio__drawer"
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        closeDrawer()
      }}>
      <header className="script-studio__header">
        <div><h1 id={titleId}>{t.entry}</h1><p id={descriptionId}>{t.description}</p></div>
        <button type="button" ref={closeButton} className="script-studio__button script-studio__close" aria-label={t.close} onClick={closeDrawer}><StudioIcon close /></button>
      </header>
      <div className="script-studio__body">
        {readError && <div role="alert" className="script-studio__settings">
          <p>{readError}</p>
          <button type="button" ref={readRetryButton} className="script-studio__button script-studio__retry" onClick={retryRead}>{t.retry}</button>
        </div>}
        {!readError && reading && !hierarchy && <p role="status" className="script-studio__status">{t.loading}</p>}
        {!reading && !readError && studio && !hierarchy && <p role="status">{t.unavailable}</p>}
        {hierarchy && <>
          <div className="script-studio__project">
            <p className="script-studio__muted">{hierarchy.team.name} / {hierarchy.ip.name}</p>
            <h2 className={addedId === null ? 'script-studio__revealed' : undefined}>{hierarchy.project.title}</h2>
            <p className="script-studio__muted">{hierarchy.project.medium === 'episodic' ? t.episodic : t.film}{!studio.canCreate && hierarchy.project.medium === 'episodic' && ` · ${t.readOnly}`}</p>
          </div>
          {studio.canCreate && <form onSubmit={addSeason} className="script-studio__settings" aria-busy={isPending}>
            <div className="script-studio__actions">
              <button type="submit" className="script-studio__button script-studio__primary" aria-describedby={firstEpisodeHintId} aria-disabled={busy || !!readError}>
                {isPending ? t.adding : reading ? t.refreshing : isUncertain ? t.retryAdd : t.add(nextSeason)}
              </button>
              <p id={firstEpisodeHintId} className="script-studio__muted">{t.firstEpisodeHint}</p>
            </div>
            <details className="script-studio__titles">
              <summary>{t.customTitles}</summary>
              <div className="script-studio__title-fields script-studio__revealed">
                <label>{t.seasonTitle}<input name="seasonTitle" value={seasonTitle} onChange={event => setSeasonTitle(event.target.value)} autoComplete="off" placeholder={t.season(nextSeason)} readOnly={isPending || isUncertain} /></label>
                <label>{t.episodeTitle}<input name="episodeTitle" value={episodeTitle} onChange={event => setEpisodeTitle(event.target.value)} autoComplete="off" placeholder={t.firstEpisode} readOnly={isPending || isUncertain} /></label>
              </div>
            </details>
          </form>}
          <p role="status" className="script-studio__status" data-error={write.kind === 'error' || isUncertain}>{status}</p>
          <ProjectStructure hierarchy={hierarchy} addedId={addedId} />
        </>}
      </div>
    </section>
  </div>
}

export const inject = ['slots']

export function apply(ctx: ClientContext): void {
  let open = false
  let trigger: HTMLButtonElement | undefined
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
  const visible = () => open
  const setOpen = (value: boolean) => { open = value; listeners.forEach(listener => listener()) }
  const close = (restoreFocus: boolean) => {
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true })
    setOpen(false)
  }

  function SidebarEntry({ wide }: FooterProps): ReactNode {
    const expanded = useSyncExternalStore(subscribe, visible)
    return <button type="button" data-script-studio data-wide={wide} className="script-studio__button script-studio__entry"
      aria-label={t.entry} aria-expanded={expanded} aria-controls={drawerId} title={wide ? undefined : t.entry}
      onClick={event => {
        trigger = event.currentTarget
        if (open) close(true)
        else setOpen(true)
      }}>
      <StudioIcon />{wide && <span>{t.entry}</span>}
    </button>
  }
  function Overlay(_props: OverlayProps): ReactNode {
    const expanded = useSyncExternalStore(subscribe, visible)
    return <StudioDrawer open={expanded} close={close} />
  }
  ctx.effect(() => ctx.slots.register({ name: 'sidebar.footer.action', id: 'script-studio', order: -20, inject: () => ({}) }, SidebarEntry), 'script-studio: sidebar entry')
  ctx.effect(() => ctx.slots.register({ name: 'shell.overlay', id: 'script-studio', order: 20, inject: () => ({}) }, Overlay), 'script-studio: workspace overlay')
}
