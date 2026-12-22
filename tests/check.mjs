// Optional. Run from the project folder using node tests/check.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import game from '../KM6769.js'

const { Drive, Career, World, TUNING } = game
const folder = new URL('../assets/', import.meta.url)
const files = readdirSync(folder).filter((name) => name.endsWith('.js'))
const artwork = {}
for (const file of files) {
  const text = readFileSync(new URL(file, folder), 'utf8')
  const pack = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  for (const path of Object.keys(pack)) {
    assert(!artwork[path], 'Duplicate asset ' + path)
    artwork[path] = pack[path]
  }
}
assert.equal(new Set(World.places.map((x) => x.country)).size, 90)
assert.equal(new Set(Career.fleet.map((x) => x.id)).size, 36)
for (const car of Career.fleet) {
  const mesh = Buffer.from(artwork['assets/meshes/' + car.id + '.bin'], 'base64')
  const model = gunzipSync(mesh)
  assert(model.length > 0 && model.length % 48 === 0)
  assert(existsSync(new URL('garage/' + car.id + '.webp', folder)))
  const base = 'assets/' + (car.ref ? 'fleet/' : '') + car.id
  for (let angle = 0; angle <= 24; angle += car.ref ? 6 : 3) assert(artwork[base + angle + '.webp'])
}

// Drive using the same steering, traffic and nitro rules a player uses.
function drive(g) {
  let target = 0
  for (let i = 0; !g.finish && i < Math.max(15000, g.r.start * 90 + 100); i++) {
    const near = g.cars.filter(
      (a) => !a.passed && a.z > g.z - 4 && a.z < g.z + Math.max(24, (g.speed - g.r.traffic) * 1.26)
    )
    const lanes = [0, 3.84, -3.84].filter((x) => !near.some((a) => Math.abs(a.x - x) < 2))
    if (lanes.length && !lanes.includes(target)) {
      target = lanes.sort((a, b) => Math.abs(a - g.x) - Math.abs(b - g.x))[0]
    }
    const error = target - g.x - 0.15 * g.vx
    const axis = Math.abs(error) > 0.19 ? Math.sign(error) : 0
    const boost = g.charge > 0.08 && (g.r.kind !== 3 || g.speed < 65)
    Drive.step(g, { axis, boost }, 1 / 90)
  }
  assert.equal(g.finish, 'win', g.r.name)
  return g
}
const player = Career.profile()
for (let tour = 0; tour < 3; tour++) {
  for (let level = 1; level <= 30; level++) {
    const g = drive(Drive.create(tour, level))
    const index = 30 * tour + level - 1
    assert.equal(g.r.place, World.places[index])
    assert(artwork['assets/world/' + index + '.webp'])
    assert(artwork['assets/landmarks/' + index + '.webp'])
    const prior = player.wallet
    const prize = Career.settle(player, g)
    assert(prize.cleared && player.wallet === prior + g.r.reward)
    assert.equal(Career.settle(player, g), null)
  }
  const trial = drive(Drive.create(tour, 1, 1))
  assert.equal(Career.settle(player, trial).pay, TUNING.trialPrize)
  const rush = drive(Drive.create(tour, 1, 2))
  assert.equal(Career.settle(player, rush).pay, rush.passes * TUNING.passPrize)
}
assert.deepEqual(player.done, [30, 30, 30])
player.wallet = Career.fleet.reduce((sum, car) => sum + car.cost, 0)
for (const car of Career.fleet) {
  assert(Career.buy(player, car.id))
  const balance = player.wallet
  assert(Career.buy(player, car.id))
  assert.equal(player.wallet, balance)
  drive(Drive.create(0, 1, 0, car.id))
}
console.log('Passed all 90 career stages, 36 cars, map artwork, garage meshes, time trials and Rush.')
