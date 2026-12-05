export const studioStyle = `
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
`
