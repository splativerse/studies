import { draw } from './world.js'
const canvas = new OffscreenCanvas(1, 1)
self.onmessage = ({ data }) => {
  draw(canvas, ...data)
  const image = canvas.transferToImageBitmap()
  self.postMessage(image, [image])
}
