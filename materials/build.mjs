// Embed the worker so file:// builds can generate maps offline.
export async function materialWorker(build) {
  const result = await build({
    entryPoints: ['../materials/worker.js'],
    bundle: true,
    write: false,
    minify: true,
  })
  return { MATERIAL_WORKER: JSON.stringify(result.outputFiles[0].text) }
}
