import type { MouseEvent } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLongPress } from './longPress'

function fakeClick() {
  return { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as MouseEvent
}

describe('useLongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fires after the default 2-second delay', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))
    act(() => {
      result.current.onPointerDown()
      vi.advanceTimersByTime(2000)
    })
    expect(onLongPress).toHaveBeenCalledTimes(1)
  })

  it('does not fire if the pointer is released early', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))
    act(() => {
      result.current.onPointerDown()
      vi.advanceTimersByTime(1000)
      result.current.onPointerUp()
      vi.advanceTimersByTime(2000)
    })
    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('does not fire if the pointer leaves before the delay', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))
    act(() => {
      result.current.onPointerDown()
      result.current.onPointerLeave()
      vi.advanceTimersByTime(2000)
    })
    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('respects a custom delay', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress, 500))
    act(() => {
      result.current.onPointerDown()
      vi.advanceTimersByTime(499)
    })
    expect(onLongPress).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onLongPress).toHaveBeenCalledTimes(1)
  })

  it('suppresses the click that follows a long press', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))
    act(() => {
      result.current.onPointerDown()
      vi.advanceTimersByTime(2000)
    })
    const click = fakeClick()
    act(() => {
      result.current.onClickCapture(click)
    })
    expect(click.preventDefault).toHaveBeenCalled()
    expect(click.stopPropagation).toHaveBeenCalled()
  })

  it('lets an ordinary tap through untouched', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() => useLongPress(onLongPress))
    const click = fakeClick()
    act(() => {
      result.current.onPointerDown()
      result.current.onPointerUp()
      result.current.onClickCapture(click)
    })
    expect(click.preventDefault).not.toHaveBeenCalled()
    expect(onLongPress).not.toHaveBeenCalled()
  })
})
