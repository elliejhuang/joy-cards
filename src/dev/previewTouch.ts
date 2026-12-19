// Dev only, and only inside Markbot's phone frame (ds-preview=1). The frame is an iframe in a
// desktop browser, so `(pointer: coarse)` never matches and a sideways frame would show the
// desktop layout. This drops that one condition from the stylesheet's media rules there, so the
// frame answers the way a touch phone would. Re-runs when Vite hot-swaps the styles.
function drop(rules: CSSRuleList) {
  for (const r of Array.from(rules)) {
    if (r instanceof CSSMediaRule) {
      const t = r.media.mediaText
      if (t.includes('orientation: landscape') && t.includes('pointer: coarse')) {
        r.media.mediaText = t.replaceAll('(pointer: coarse) and ', '')
      }
      drop(r.cssRules)
    }
  }
}

function run() {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      drop(sheet.cssRules)
    } catch {
      /* cross-origin sheet: not ours */
    }
  }
}

export function allowTouchlessLandscape() {
  run()
  new MutationObserver(run).observe(document.head, { childList: true, subtree: true, characterData: true })
}
