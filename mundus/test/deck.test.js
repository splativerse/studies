import test from 'node:test'
import assert from 'node:assert/strict'
import { deckScene, lightColumn, vista, display } from '../src/deck.js'
import { experiment, preset } from '../src/model.js'
const p = preset('Wide belts'),
  b = experiment(p).frame()[1]
test('observer limit tracks the supplied night flux and excludes transients', () => {
  const site = b.sites[p.site]
  const l = lightColumn(site, p.medium, p)
  assert.ok(l.ambient(0) > l.ambient(-l.H))
  assert.ok(Math.abs(l.ambient(l.limit) - l.floor) < 1e-10)
  const darker = lightColumn(site, p.medium, p, l.floor * 0.1)
  assert.ok(darker.limit < l.limit)
  assert.ok(lightColumn(site, p.medium, { ...p, opacity: p.opacity * 2 }).limit > l.limit)
  assert.throws(() => lightColumn(site, p.medium, p, 0))
  const sunk = { ...p, altitude: -600 }
  const a = vista(b, sunk, 40),
    f = vista(b, { ...sunk, lightning: 'on', flight: 32 }, 40)
  assert.equal(a.origin, l.limit)
  assert.notDeepEqual(display(a.linear, 0), display(a.linear, 10))
  assert.equal(a.origin, f.origin)
  assert.deepEqual(a.linear, f.linear)
})
test('wider openings remove middle cloud, keeping upper wisps and the column fixed', () => {
  const closed = deckScene(b, { ...p, gaps: 0 }),
    open = deckScene(b, { ...p, gaps: 100 })
  let removed = 0
  for (let i = -12; i <= 12; i++) {
    assert.ok(closed.cover(i, i) >= open.cover(i, i))
    removed += closed.density(i, -1, i) - open.density(i, -1, i)
    assert.equal(closed.wisps(i, i), open.wisps(i, i))
  }
  assert.ok(removed > 1)
  assert.equal(closed.light.limit, open.light.limit)
})
test('the flight replays with light isolated from the cloud mask', () => {
  const q = { ...p, flight: 9 * (1 - (b.sites[p.site].seed % 47) / 47), gaps: 100, pitch: -55 }
  const a = vista(b, q, 48)
  const flash = vista(b, { ...q, lightning: 'on' }, 48)
  assert.notDeepEqual(a.linear, flash.linear)
  assert.deepEqual(vista(b, q, 48).linear, a.linear)
  assert.equal(flash.light.limit, a.light.limit)
})
