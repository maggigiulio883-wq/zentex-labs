import type { Planet } from '../data/planets'

export function PlanetCard({ planet }: { planet: Planet }) {
  return (
    <article aria-live="polite">
      <div className="planet" style={{ backgroundColor: planet.color }} />
      <h2>{planet.name}</h2>
      <p>{planet.description}</p>
    </article>
  )
}
