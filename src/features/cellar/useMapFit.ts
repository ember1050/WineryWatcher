import { useLayoutEffect, useState, type RefObject } from 'react'
import { fitZoom, pixelsPerMeter, type MapBox, type RoomSize } from '../../domain/layout'

/** Pixels kept free around a fitted map, so rounding never tips it into scrolling. */
const SPARE = 4

const px = (value: string) => parseFloat(value) || 0

/**
 * The space a map shows in without scrolling, inside the scrolling box's
 * border and padding: its width, and its height limit, or in full screen,
 * where it has no limit, its height.
 */
export function mapSpace(scroll: HTMLElement): MapBox {
  const style = getComputedStyle(scroll)
  const across = px(style.borderLeftWidth) + px(style.borderRightWidth) + px(style.paddingLeft) + px(style.paddingRight)
  const down = px(style.borderTopWidth) + px(style.borderBottomWidth) + px(style.paddingTop) + px(style.paddingBottom)
  const limit = px(style.maxHeight)
  return {
    width: scroll.offsetWidth - across - SPARE,
    height: (limit > 0 ? limit : scroll.offsetHeight) - down - SPARE,
  }
}

/**
 * The map's size at zoom 1, in pixels: a room of known size with its margins
 * and border, or a floor without one at its smallest, which otherwise
 * stretches to the space it's given.
 */
function naturalSize(canvas: HTMLElement, size: RoomSize | undefined): MapBox {
  const style = getComputedStyle(canvas)
  if (!size) return { width: px(style.minWidth), height: px(style.minHeight) }
  const edges = (start: 'Left' | 'Top', end: 'Right' | 'Bottom') =>
    px(style[`padding${start}`]) + px(style[`padding${end}`]) + px(style[`border${start}Width`]) + px(style[`border${end}Width`])
  return {
    width: size.widthM * pixelsPerMeter + edges('Left', 'Right'),
    height: size.lengthM * pixelsPerMeter + edges('Top', 'Bottom'),
  }
}

/** The zoom at which a map shows whole in this scrolling box, as useMapFit keeps it; none until it's laid out. */
export function wholeFit(scroll: HTMLElement, size: RoomSize | undefined) {
  const canvas = scroll.querySelector<HTMLElement>('.cellar-map-canvas')
  const space = mapSpace(scroll)
  // A map not laid out yet, as in a dialog still opening, is measured once it is.
  if (!canvas || space.width <= 0 || space.height <= 0) return undefined
  const whole = fitZoom(space, naturalSize(canvas, size))
  return Math.floor((size ? whole : Math.min(1, whole)) * 1000) / 1000
}

/**
 * The zoom at which the map in `scrollRef` shows whole: 100% to the zoom
 * controls. It follows the space as the window, the room, or full screen
 * changes it, except while `hold` is set, as while the room's corner is
 * dragged, so the map doesn't rescale under the pointer. A floor without a
 * size fills the width anyway, so it only shrinks to fit, never grows.
 */
export function useMapFit(scrollRef: RefObject<HTMLDivElement | null>, size: RoomSize | undefined, hold = false) {
  const [fit, setFit] = useState(1)
  const widthM = size?.widthM
  const lengthM = size?.lengthM
  useLayoutEffect(() => {
    const scroll = scrollRef.current
    const canvas = scroll?.querySelector<HTMLElement>('.cellar-map-canvas')
    if (hold || !scroll || !canvas) return
    const room = widthM && lengthM ? { widthM, lengthM } : undefined
    const measure = () => {
      const next = wholeFit(scroll, room)
      if (next !== undefined) setFit(next)
    }
    measure()
    // Scrollbars come and go with the zoom; only a change in the box itself changes the fit.
    const observer = new ResizeObserver(measure)
    observer.observe(scroll, { box: 'border-box' })
    // A taller window raises the height limit without resizing a box shorter than it.
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [scrollRef, widthM, lengthM, hold])
  return fit
}
