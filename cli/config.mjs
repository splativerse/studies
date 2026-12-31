function pair(text) {
  const i = text.indexOf('=')
  if (i < 1 || i === text.length - 1) throw Error('Expected KEY=VALUE, received ' + text)
  return [text.slice(0, i), text.slice(i + 1)]
}

function typed(entries) {
  return Object.fromEntries(
    entries.map(([key, value]) => [
      key,
      value === 'true' || value === 'false'
        ? value === 'true'
        : String(Number(value)) === value && Number.isFinite(Number(value))
          ? Number(value)
          : value,
    ]),
  )
}

function record(value, name) {
  if (value === undefined) return {}
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Expected a JSON object for ' + name)
  return value
}

function settings(values, name) {
  return Object.entries(record(values, name)).map(([k, v]) => {
    if (!['boolean', 'string', 'number'].includes(typeof v))
      throw Error('Invalid ' + name + ' value for ' + k)
    return [k, String(v)]
  })
}

// Only import settings. Output paths always come from this invocation.
export function configure(name, v, tokens, source) {
  if (v.input && v.config) throw Error('Choose one of --input and --config')
  const data = record(source, 'settings')
  const native = !!v.input && !data.module && (data.version !== undefined || data.tool || data.study)
  const cfg = native ? { state: data } : data
  if (cfg.module !== undefined && cfg.module !== name && !(name === 'planet' && cfg.module === 'mundus'))
    throw Error('This configuration belongs to ' + cfg.module)
  const keys = ['module', 'preset', 'seed', 'parameters', 'texture', 'view', 'scale', 'actions', 'state']
  const flat =
    !native &&
    !['module', 'preset', 'parameters', 'actions', 'state', 'texture'].some((k) => Object.hasOwn(cfg, k))
  if (!flat)
    for (const k of Object.keys(cfg)) if (!keys.includes(k)) throw Error('Unknown configuration key ' + k)
  if (cfg.scale !== undefined && typeof cfg.scale !== 'boolean') throw Error('Expected a boolean for scale')
  const seed = v.seed ?? cfg.seed
  if (
    seed !== undefined &&
    (!['string', 'number'].includes(typeof seed) ||
      !String(seed).trim() ||
      !Number.isInteger(+seed) ||
      +seed < 0 ||
      +seed > 0xffffffff)
  )
    throw Error('Expected an unsigned 32-bit seed')
  const parameters = flat
    ? Object.fromEntries(Object.entries(cfg).filter(([k]) => k !== 'seed' && k !== 'view' && k !== 'scale'))
    : cfg.parameters
  const initial = settings(parameters, 'parameters').map(([k, value]) => ({
    name: 'set',
    value: k + '=' + value,
  }))
  if (cfg.actions !== undefined && !Array.isArray(cfg.actions)) throw Error('Expected an array of actions')
  const events = [...initial, ...(cfg.actions ?? []), ...tokens]
  for (const action of events)
    if (!['press', 'set'].includes(action?.name) || typeof action.value !== 'string')
      throw Error('Invalid control action')
  const edits = events.filter((t) => t.name === 'set').map((t) => pair(t.value))
  const texture = Object.fromEntries([...settings(cfg.texture, 'texture'), ...(v.texture ?? []).map(pair)])
  const config = {
    module: name,
    preset: v.preset ?? cfg.preset,
    seed: seed === undefined ? undefined : +seed,
    state: cfg.state,
    view: v.view ?? cfg.view,
    ...((v.scale ?? cfg.scale) === false ? { scale: false } : {}),
    texture: typed(Object.entries(texture)),
    ...(events.some((t) => t.name === 'press') ? { actions: events } : { parameters: typed(edits) }),
  }
  if (config.state && config.preset) throw Error('Choose a saved state or a preset')
  return {
    config,
    events,
    edits,
    texture: Object.entries(texture),
    maps: (v.map ?? []).map(pair),
    files: (v.export ?? []).map(pair),
  }
}
