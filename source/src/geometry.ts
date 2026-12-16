import type { BoardObject } from './api'

export const CANVAS_WIDTH = 1600
export const CANVAS_HEIGHT = 900
const MIN_SIZE = 10

export type Geometry = Pick<BoardObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>

export function clampGeometry(g: Geometry): Geometry {
  let width = Math.max(MIN_SIZE, g.width)
  let height = Math.max(1, g.height)
  const angle = (g.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  let boxW = width * cos + height * sin
  let boxH = width * sin + height * cos
  const scale = Math.min(1, CANVAS_WIDTH / boxW, CANVAS_HEIGHT / boxH)
  if (scale < 1) {
    width *= scale
    height *= scale
    boxW *= scale
    boxH *= scale
  }
  const cx = Math.min(Math.max(g.x + width / 2, boxW / 2), CANVAS_WIDTH - boxW / 2)
  const cy = Math.min(Math.max(g.y + height / 2, boxH / 2), CANVAS_HEIGHT - boxH / 2)
  return { width, height, rotation: g.rotation, x: cx - width / 2, y: cy - height / 2 }
}

export function rotatePoint(x: number, y: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) }
}

export function resizeFromCorner(start: Geometry, dx: number, dy: number, keepRatio: boolean, fixedHeight: boolean): Geometry {
  const local = rotatePoint(dx, dy, -start.rotation)
  let width = Math.max(MIN_SIZE, start.width + local.x)
  let height = fixedHeight ? start.height : Math.max(MIN_SIZE, start.height + local.y)
  if (keepRatio) height = (width * start.height) / start.width
  const cx0 = start.x + start.width / 2
  const cy0 = start.y + start.height / 2
  const anchor = rotatePoint(-start.width / 2, -start.height / 2, start.rotation)
  const ax = cx0 + anchor.x
  const ay = cy0 + anchor.y
  const half = rotatePoint(width / 2, height / 2, start.rotation)
  const cx = ax + half.x
  const cy = ay + half.y
  return clampGeometry({ width, height, rotation: start.rotation, x: cx - width / 2, y: cy - height / 2 })
}
