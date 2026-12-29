// Run in the head so the first paint uses the saved choice.
;(() => {
  const key = 'splativerse.studies.theme'
  const system = matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement
  let preference = 'system'

  function apply() {
    const scheme = preference === 'system' ? (system.matches ? 'dark' : 'light') : preference
    if (root.style.colorScheme !== scheme) {
      root.style.colorScheme = scheme
      window.dispatchEvent(new Event('themechange'))
    }
    // File URLs and privacy settings can give each document separate storage.
    for (const link of document.querySelectorAll('a[data-study]')) {
      const target = new URL(link.href)
      target.searchParams.set('theme', preference)
      link.href = target.href
    }
    for (const button of document.querySelectorAll('#theme button'))
      button.setAttribute('aria-pressed', String(button.value === preference))
  }

  function restore() {
    try {
      const saved = localStorage.getItem(key)
      preference = saved === 'light' || saved === 'dark' ? saved : 'system'
    } catch {
      // Storage may be disabled, especially for a standalone file.
    }
    apply()
  }

  const url = new URL(location.href)
  const incoming = url.searchParams.get('theme')
  if (['system', 'light', 'dark'].includes(incoming)) {
    preference = incoming
    apply()
    // Consume the handoff once so a reload respects later changes.
    url.searchParams.delete('theme')
    try {
      history.replaceState(history.state, '', url)
    } catch {
      // Some browsers disallow rewriting local file URLs.
    }
  } else {
    restore()
  }
  system.addEventListener('change', apply)
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) restore()
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) restore()
  })
  document.addEventListener('DOMContentLoaded', () => {
    const group = document.getElementById('theme')
    for (const [value, label, icon] of [
      ['system', 'Follow system', '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>'],
      ['light', 'Light mode', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'],
      ['dark', 'Dark mode', '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>'],
    ]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.value = value
      button.title = label
      button.setAttribute('aria-label', label)
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8">' + icon + '</svg>'
      button.onclick = () => {
        preference = value
        try {
          localStorage.setItem(key, value)
        } catch {
          // Still apply the choice for this page.
        }
        apply()
      }
      group.append(button)
    }
    apply()
  })
})()
