import { useRef } from 'react'
import type { MouseEvent } from 'react'

const DEFAULT_DELAY_MS = 2000

// A press held for a couple of seconds, with no visible progress -- used to peek at the
// hidden card. Suppresses the click that follows so a long press never also fires whatever
// the element's ordinary tap does.
export function useLongPress(onLongPress: () => void, delayMs = DEFAULT_DELAY_MS) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fired = useRef(false)

  function start() {
    fired.current = false
    timer.current = setTimeout(() => {
      fired.current = true
      onLongPress()
    }, delayMs)
  }

  function cancel() {
    clearTimeout(timer.current)
  }

  function onClickCapture(e: MouseEvent) {
    if (fired.current) {
      e.preventDefault()
      e.stopPropagation()
      fired.current = false
    }
  }

  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onClickCapture,
  }
}
