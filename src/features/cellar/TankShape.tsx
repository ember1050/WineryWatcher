import type { ReactNode } from 'react'
import type { Vessel } from '../../domain/types'

/**
 * A tank's drawing: a barrel's round top, or a tank's body with its fill.
 * The cellar map and the type chooser both use it, so a type looks the same
 * in each. The outline comes from a `type-` class on an element around it.
 */
export function TankShape({ children, type }: { children?: ReactNode; type: Vessel['tankType'] }) {
  if (type === 'barrel') return <span className="map-barrel-top">{children}</span>
  return (
    <span className="map-tank-shell">
      <span className="map-tank-neck" />
      <span className="map-tank-body">
        <span className="map-tank-fill" />
      </span>
      {children}
    </span>
  )
}
