import { readFile } from 'node:fs/promises'

// Use the same controls and navigation offline without any runtime requests.
export async function embedShell(html) {
  for (const name of ['theme.js', 'theme.css', 'studies.js']) {
    const source = await readFile(new URL(name, import.meta.url), 'utf8')
    const css = name.endsWith('.css')
    const tag = css ? 'style' : 'script'
    const reference = css
      ? `<link rel="stylesheet" href="../${name}">`
      : `<script src="../${name}"></script>`
    if (!html.includes(reference)) throw new Error('Missing shared asset ' + name)
    html = html.replace(reference, () => `<${tag}>${source}</${tag}>`)
  }
  return html
}
