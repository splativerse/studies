import { draw } from './world.js'
// At most two jobs in flight. During scrubbing, replace queued jobs for the
// same canvas with the latest request and give the selected portrait priority.
const pending = new Map(),
  inflight = new Set()
const free = []
if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))
  for (let i = 0; i < 2; i++) free.push(new Worker(url))
  URL.revokeObjectURL(url)
}
function pump() {
  while (free.length && pending.size) {
    const queue = Array.from(pending.keys()).filter((el) => !inflight.has(el))
    if (!queue.length) return
    const canvas = queue.find((el) => el.id === 'portrait') || queue[0]
    const args = pending.get(canvas)
    pending.delete(canvas)
    if (!canvas.isConnected) continue
    inflight.add(canvas)
    const worker = free.pop()
    worker.onmessage = ({ data: image }) => {
      if (canvas.isConnected) {
        canvas.width = canvas.height = image.width
        canvas.getContext('2d').drawImage(image, 0, 0)
        if (!pending.has(canvas)) canvas.dataset.done = 'true'
      }
      inflight.delete(canvas)
      image.close()
      free.push(worker)
      pump()
    }
    worker.postMessage(args)
  }
}
export function request(canvas, ...args) {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') {
    draw(canvas, ...args)
    canvas.dataset.done = 'true'
    return
  }
  delete canvas.dataset.done
  pending.set(canvas, args)
  pump()
}
