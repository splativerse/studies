// Only readers need to know the original v1 identifiers.
export const planetTool = 'Planet Lab'

export function readPlanet(saved) {
  if (saved?.version !== 1 || (saved.tool !== planetTool && saved.tool !== 'Mundus'))
    throw Error('Expected a v1 Planet Lab save')
  return { ...saved, tool: planetTool }
}

export function terrainKey(id) {
  return typeof id === 'string' ? id.replace(/^mundus-(ground|plates|volcanic)-v1\//, 'planet-$1-v1/') : id
}
