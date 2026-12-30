// Composition and lower boundary are independent. The H2/He preset is
// initialized as a deep atmosphere, but the operator can override it.
export function pressureFed(p) {
  return (p.source ?? (p.carrier === 'hydrogen' ? 'pressure' : 'surface')) === 'pressure'
}

export function launchLayer(p, density) {
  const pressure = pressureFed(p)
  const gradient = density * p.gravity // Pa/m, magnitude
  const fraction = (p.feedPercent ?? 2) / 100
  const spanPa = pressure ? p.pressure * 100 * fraction : gradient * 250
  return {
    source: pressure ? 'pressure' : 'surface',
    pressureHpa: p.pressure,
    gradientHpaKm: -10 * gradient,
    spanHpa: spanPa / 100,
    equivalentDepthM: spanPa / gradient,
    massKgM2: pressure ? spanPa / p.gravity : density * 250,
  }
}
