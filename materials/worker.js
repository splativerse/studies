import { bake } from './bake.js'
self.onmessage = ({ data }) => {
  const { recipe, seed, n, controls } = data
  const maps = bake(recipe, seed, n, controls)
  self.postMessage(
    maps,
    Object.values(maps).map((a) => a.buffer),
  )
}
