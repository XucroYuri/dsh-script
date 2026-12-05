export function acquireAction(lock: { current: boolean }): (() => void) | null {
  if (lock.current) return null
  lock.current = true
  return () => { lock.current = false }
}

// Schedule from completion so a slow Host never accumulates another polling request.
export function pollAfter(delay: number, read: () => Promise<void>, immediate = false): () => void {
  let stopped = false
  let timer: number | undefined
  const poll = async () => {
    await read()
    if (!stopped) timer = window.setTimeout(() => { void poll() }, delay)
  }
  if (immediate) void poll()
  else timer = window.setTimeout(() => { void poll() }, delay)
  return () => { stopped = true; window.clearTimeout(timer) }
}

export const clientMotionStyles = `
[data-novel-studio] {
  --novel-motion-feedback: 100ms;
  --novel-motion-enter: 220ms;
  --novel-motion-exit: 160ms;
  --novel-motion-ease: cubic-bezier(.22,.8,.25,1);
}
[data-novel-studio] [data-novel-feedback] {
  transition: opacity var(--novel-motion-feedback) var(--novel-motion-ease);
}
[data-novel-studio] [data-novel-feedback]:active:not(:disabled):not([aria-disabled="true"]) {
  opacity: .72;
}
[data-novel-studio] [data-novel-progress] {
  transform-origin: left center;
  transition: transform var(--novel-motion-feedback) var(--novel-motion-ease);
}
[data-novel-studio] [data-novel-drawer] {
  opacity: 1;
  transform: translateX(0);
  transition: transform var(--novel-motion-enter) var(--novel-motion-ease),
              opacity var(--novel-motion-enter) var(--novel-motion-ease);
}
[data-novel-studio] [data-novel-drawer][data-open="false"] {
  opacity: 0;
  transform: translateX(var(--novel-drawer-offset, -20px));
  transition-duration: var(--novel-motion-exit);
  pointer-events: none;
}
[data-novel-studio] [data-novel-appear] {
  animation: novel-appear var(--novel-motion-enter) var(--novel-motion-ease);
}
@keyframes novel-appear { from { opacity: .78; } }
@media (prefers-reduced-motion: reduce) {
  [data-novel-studio] :is([data-novel-feedback], [data-novel-progress], [data-novel-drawer]) { transition: none; }
  [data-novel-studio] [data-novel-drawer][data-open="false"] { transform: none; }
  [data-novel-studio] [data-novel-appear] { animation: none; }
}
`
