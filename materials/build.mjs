import { fileURLToPath } from 'node:url'

// Embed the worker so file:// builds can generate maps offline.
export async function materialWorker(build) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('./worker.js', import.meta.url))],
    bundle: true,
    write: false,
    minify: true,
  })
  return { MATERIAL_WORKER: JSON.stringify(result.outputFiles[0].text) }
}
