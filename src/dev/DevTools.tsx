import { Agentation } from 'agentation'
import { ViewportToggle } from './ViewportToggle'

/**
 * Everything that exists only while developing. Loaded through a dynamic import from a
 * DEV-only branch in App, so none of it — including the agentation dependency — can reach
 * a production build.
 *
 * `?ds-preview=1` marks the copy of the page running inside the mobile frame. The tooling
 * skips itself there, otherwise the frame would show its own toolbar and its own toggle,
 * and a click in the frame could open a frame inside the frame.
 */
export default function DevTools() {
  if (new URLSearchParams(location.search).has('ds-preview')) return null

  return (
    <>
      <Agentation appName="Joy Cards" />
      <ViewportToggle />
    </>
  )
}
