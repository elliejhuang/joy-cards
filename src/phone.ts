// What counts as a phone. Same conditions as the phone rules in styles.css.
//
// Markbot's phone frame is an iframe on a desktop browser, so its pointer is "fine" and the
// touch condition could never match there. In that frame only (dev server, ds-preview=1) the
// touch condition is dropped, here and in the stylesheet (see dev/previewTouch.ts), so a
// sideways frame shows what a sideways phone would.
export const IN_MARKBOT_FRAME = import.meta.env.DEV && new URLSearchParams(location.search).has('ds-preview')
const TOUCH = IN_MARKBOT_FRAME ? '' : '(pointer: coarse) and '
// A touch screen turned sideways: short, but wider than 560px.
export const LANDSCAPE_PHONE = `${TOUCH}(orientation: landscape) and (max-height: 500px)`
// A phone held upright gets the bottom sheet for an open card. Sideways, a card opens as the
// desktop dialog does (there is room for the two columns).
export const SHEET_QUERY = '(max-width: 560px)'
// The stacked, scrolling card layout: tablet width and down, but not a phone turned sideways.
export const STACKED_QUERY = `(max-width: 860px) and (not (${LANDSCAPE_PHONE}))`
