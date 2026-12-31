// IDs point to the same local controls and export buttons used in the UI.
export const modules = {
  plantae: { sample: true, ground: true, view: 'p-scene' },
  lithos: { sample: true, ground: true, view: 'p-scene' },
  botanist: { buttons: 'presets', ground: true, view: 'p-scene' },
  atmos: { select: 'study', view: 'stage' },
  mundus: { buttons: 'worlds', view: 'comparison' },
  hydros: { select: 'preset', view: 'ocean' },
  sonus: { buttons: 'examples', view: 'listenerMap' },
  animalia: { buttons: 'examples', view: 'listenerMap' },
  orbis: { buttons: 'experiments', view: 'portrait' },
  astra: { buttons: 'others', view: 'star' },
  nebulae: { buttons: 'classes', view: 'stage' },
  cosmos: { buttons: 'classes', view: 'stage' },
}

// Runs inside the study. Resolve controls again after each action because
// changing a preset can replace the entire inspector.
export function controls({ key, value, button, scope }) {
  const root = scope ? document.getElementById(scope) : document
  if (!root) throw Error('No controls in ' + scope)
  const items = [...root.querySelectorAll('input:not([type=file]),select,button:not([data-scale-guide])')]
  const label = (el) => {
    if (el.dataset.parameter) return el.dataset.parameter
    if (el.id === 'sun' && document.querySelector('[data-parameter=sun]')) return 'inspectorSun'
    if (el.id) return el.id
    if (el.tagName === 'BUTTON') return el.textContent.trim()
    const parent = el.closest('label')
    return (
      el.getAttribute('aria-label') ||
      parent?.id?.replace(/^row-/, '') ||
      parent?.firstChild?.textContent?.split(' · ')[0]?.trim()
    )
  }
  const isButton = (e) => e.tagName === 'BUTTON'
  if (key === undefined) {
    return {
      controls: Object.fromEntries(
        items
          .filter((e) => !isButton(e) && label(e))
          .map((e) => [
            label(e),
            {
              value: e.type === 'checkbox' ? e.checked : e.value,
              ...(e.options
                ? { options: [...e.options].map((o) => [o.value, o.label]) }
                : e.min !== ''
                  ? { min: e.min, max: e.max, step: e.step || 1 }
                  : {}),
              ...(e.disabled ? { disabled: true } : {}),
            },
          ]),
      ),
      buttons: items.filter(isButton).map(label).filter(Boolean),
    }
  }
  const candidates = items.filter(
    (e) => isButton(e) === !!button && (label(e) === key || (button && e.textContent.trim() === key)),
  )
  if (candidates.length !== 1) throw Error((candidates.length ? 'Ambiguous' : 'Unknown') + ' control ' + key)
  const el = candidates[0]
  if (el.disabled) throw Error(key + ' is disabled')
  if (button) {
    el.click()
    return
  }
  if (el.type === 'checkbox') {
    if (!['true', 'false'].includes(value)) throw Error(key + ' expects true or false')
    if (el.checked !== (value === 'true')) el.click()
    return
  }
  if (el.options) {
    const option = [...el.options].find((o) => !o.disabled && (o.value === value || o.label === value))
    if (!option) throw Error('Unknown ' + key + ' option ' + value)
    el.value = option.value
  } else {
    el.value = value
    if (
      !el.validity.valid ||
      (['number', 'range'].includes(el.type) && (!value.trim() || el.valueAsNumber !== Number(value)))
    )
      throw Error('Invalid ' + key + ' value ' + value)
  }
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
