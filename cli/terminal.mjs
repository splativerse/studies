import { Command, Option } from 'commander'
import pc from 'picocolors'
import { modules } from './modules.mjs'

const examples = {
  plantae: ['Plants and stands', '"Open pine" --texture litter=mat --map albedo=pine.png'],
  lithos: [
    'Rocks, deposits and outcrops',
    '"Sandstone ledges" --set cleavage=90 --texture octaves=6 --pbr bed.zip',
  ],
  botanist: ['Climate and plant communities', 'Prairie --set density=85 --preview prairie.png'],
  atmos: ['Clouds and weather systems', '"Towering cumulus" --preview cell.png'],
  planet: ['Planet Lab', '"Mixed coast" --preview planet.png'],
  hydros: ['Waves and liquid surfaces', '"Titan freeze" --preview lake.png'],
  sonus: ['Environmental acoustics', '"Titan rain" --export audio=rain.wav'],
  animalia: ['Animal calls and propagation', '"Raven echo" --export audio=raven.wav'],
  orbis: ['Planet formation and interiors', '"Growth paths" --json planet.json'],
  astra: ['Stars and spectra', '"Red supergiant" --preview star.png'],
  nebulae: ['Dust, gas and diffuse structures', '"Stellar nursery" --preview nursery.png'],
  cosmos: ['Galaxies and the cosmic web', '"Cosmic web" --preview web.png'],
}

const colors = (stream) =>
  pc.createColors(
    !process.argv.includes('--no-color') &&
      !('NO_COLOR' in process.env) &&
      process.env.FORCE_COLOR !== '0' &&
      (!!process.env.FORCE_COLOR || (stream.isTTY && process.env.TERM !== 'dumb')),
  )
const c = colors(process.stdout)
export const log = colors(process.stderr)
const heading = (text) => c.bold(c.magenta(text))
const repeat = (value, previous = []) => [...previous, value]
export function command(run) {
  const cli = new Command('study')
    .description('Splativerse studies  ·  Reproduce a sample, render a view or export data.')
    .option('--install-missing', 'Install missing CLI packages and Chromium without prompting')
    .option('--no-install', 'Skip installation prompts')
    .option('--no-color', 'Use plain text')
    .configureHelp({
      styleTitle: heading,
      styleCommandText: c.bold,
      styleSubcommandText: c.cyan,
      styleOptionText: (s) => (s === '[options]' ? c.dim(s) : c.cyan(s)),
      styleArgumentText: c.yellow,
    })
    .configureOutput({ outputError: (text, write) => write(log.red(text)) })
    .showHelpAfterError('Run study --help to see available commands.')
    .addHelpText(
      'after',
      '\n' +
        heading('Try') +
        '\n  study lithos --help\n  study plantae --list\n  study cosmos --preset "Cosmic web" --preview web.png',
    )
  for (const [name, mod] of Object.entries(modules)) {
    const [description, example] = examples[name]
    const events = []
    const action = (k) => (value, previous) => {
      events.push({ name: k, value })
      return repeat(value, previous)
    }
    const cmd = cli
      .command(name)
      .description(description)
      .optionsGroup('Sample')
      .option('-l, --list', 'List available controls and presets')
      .addOption(new Option('--format <mode>', 'Choose the list format').choices(['text', 'json']))
      .option('-p, --preset <name>', 'Choose a named example')
      .option('-s, --seed <integer>', 'Set the unsigned 32-bit seed')
      .option('--set <key=value>', 'Set a study parameter (repeatable)', action('set'))
      .option('--press <button>', 'Activate a button by name or ID (repeatable)', action('press'))
      .option('-i, --input <file>', 'Open a saved native study or CLI configuration')
      .option('--config <file>', 'Read JSON parameters (use - for stdin)')
      .optionsGroup('Output')
      .option('--save-config <file>', 'Write CLI configuration JSON (use - for stdout)')
      .option('--json <file>', 'Export native study JSON')
      .option('--preview <file>', 'Save a rendered PNG')
      .option('--scale', 'Include the spatial scale bar where available (default)')
      .option('--no-scale', 'Hide the spatial scale bar in previews')
      .option(
        '--kitty [image]',
        mod.ground ? 'Show the preview or a PBR map in Kitty' : 'Show the preview in Kitty',
      )
      .option('--columns <n>', 'Size the Kitty image in terminal columns')
      .option('--view <id>', 'Choose a different panel to capture')
      .option('--export <button=file>', 'Run a native download (repeatable)', repeat)
      .showHelpAfterError('Run study ' + name + ' --help for examples.')
      .action((v) => run(name, v, events))
    if (name === 'planet') cmd.alias('mundus')
    if (mod.ground)
      cmd
        .optionsGroup('Materials')
        .option('--texture <key=value>', 'Set a material control (repeatable)', repeat)
        .option('--map <name=file>', 'Save albedo, normal, roughness, height or ao as PNG', repeat)
        .option('--pbr <file>', 'Save all five maps and the recipe as a ZIP')
    cmd.addHelpText(
      'after',
      (mod.ground
        ? '\n' +
          heading('Texture controls') +
          '\n  material, seed, size, world, litter, count, plates, patches, weight-1…' +
          '\n  octaves, persistence, lacunarity, strength, warp, drift, medium, fine, relief\n'
        : '') +
        '\n' +
        heading('Try') +
        '\n  study ' +
        name +
        ' --list\n  study ' +
        name +
        ' --preset ' +
        example,
    )
  }
  return cli
}

export function showList(name, data, format) {
  if ((format ?? (process.stdout.isTTY ? 'text' : 'json')) === 'json')
    return console.log(JSON.stringify(data, null, 2))
  console.log(c.bold(name) + '  ' + c.dim(examples[name][0]))
  const width = Math.max(38, Math.min(108, process.stdout.columns || 92))
  function group(title, items) {
    if (!items?.length) return
    console.log('\n' + heading(title))
    let line = ''
    for (const entry of items) {
      const text = String(Array.isArray(entry) ? entry[1] : entry).replace(/\s+/g, ' ')
      if (line && line.length + text.length > width - 5) {
        console.log('  ' + line)
        line = ''
      }
      line += (line ? '  ·  ' : '') + text
    }
    if (line) console.log('  ' + line)
  }
  group('Presets', data.presets)
  group('Field presets', data.fields)
  for (const [section, label] of [
    ['parameters', 'Study parameters'],
    ['arrangement', 'Arrangement'],
    ['controls', 'Browser controls'],
  ]) {
    const obj = data[section]
    if (!obj) continue
    console.log('\n' + heading(label))
    for (const [key, desc] of Object.entries(obj)) {
      const options = desc?.options?.map(([v, t]) => (t === v ? v : v + ' (' + t + ')'))
      const value = section === 'controls' ? desc.value : desc
      const range = desc?.min !== undefined ? desc.min + '…' + desc.max : ''
      const text = Array.isArray(value)
        ? value.join(typeof value[0] === 'number' ? '…' : ' · ')
        : typeof value === 'object'
          ? Object.keys(value).join(', ')
          : String(value)
      console.log(
        '  ' +
          c.cyan(key.padEnd(20)) +
          ' ' +
          c.yellow(text) +
          '  ' +
          c.dim(options?.join(' · ') || range) +
          (desc?.disabled ? c.dim(' (disabled)') : ''),
      )
    }
  }
  group('Buttons', data.buttons)
}
