import { useState } from 'react'
import { Orbit } from 'lucide-react'
import { PlanetCard } from './components/PlanetCard'
import { planets } from './data/planets'
import './index.css'

export default function App() {
  const [active, setActive] = useState(planets[0])

  return (
    <main className="app">
      <header className="navbar">
        <Orbit size={24} />
        <span>Orbit</span>
      </header>

      <section className="hero">
        <h1>Explore the universe</h1>
        <p>Discover our solar system.</p>
      </section>

      <nav className="planets">
        {planets.map((planet) => (
          <button
            key={planet.name}
            onClick={() => setActive(planet)}
            aria-pressed={active === planet}
          >
            {planet.name}
          </button>
        ))}
      </nav>

      <PlanetCard planet={active} />
    </main>
  )
}
