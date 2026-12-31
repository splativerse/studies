import { once } from 'node:events'

// Direct PNG transfer also works when the CLI and terminal run on
// different hosts. Only the first packet carries placement metadata.
export function* kittyPackets(png, columns) {
  if (png.readUInt32BE(0) !== 0x89504e47) throw Error('Kitty needs a PNG image')
  const payload = png.toString('base64')
  for (let i = 0; i < payload.length; i += 4096) {
    const meta = i ? '' : 'a=T,f=100,t=d,q=2,c=' + columns + ','
    const more = i + 4096 < payload.length ? 1 : 0
    yield '\x1b_G' + meta + 'm=' + more + ';' + payload.slice(i, i + 4096) + '\x1b\\'
  }
}

export async function display(png, columns, output = process.stdout) {
  // Estimate two cell widths per line of terminal height. Supplying
  // columns alone lets the terminal preserve the actual aspect ratio.
  const aspect = png.readUInt32BE(16) / png.readUInt32BE(20)
  const fit = Math.max(
    1,
    Math.floor(Math.min((output.columns || 81) - 1, 2 * ((output.rows || 33) - 3) * aspect)),
  )
  for (const packet of kittyPackets(png, columns ?? fit)) {
    if (!output.write(packet)) await once(output, 'drain')
  }
  output.write('\n')
}
