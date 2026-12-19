// What counts as a phone. Same condition as the phone rules in styles.css: a narrow screen,
// or a touch screen turned sideways (short, but wider than 560px), which stays on the phone
// layout instead of flipping to desktop.
export const PHONE_QUERY = '(max-width: 560px), (pointer: coarse) and (orientation: landscape) and (max-height: 500px)'
// The stacked, scrolling card layout: tablet width and down, plus a phone turned sideways.
export const STACKED_QUERY = `(max-width: 860px), ${PHONE_QUERY}`
