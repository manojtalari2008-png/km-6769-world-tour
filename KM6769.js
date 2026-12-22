'use strict'
/*
 KM 6769 • World Tour
 Game code for desktop, phone and tablet browsers.
 Open index.html to play. Keep it with KM6769.js and the assets folder.

 To try editing the game, change rushSeconds from 60 to 90, save this
 file and refresh the game page. Select Rush to see your change.

 Search this file for a name to jump to that part of the game.

  makeDrive        How steering, traffic, boosts and the timer work
  makeCareer       Cars, rewards, purchases and level progress
  bootGame         Keyboard and touch controls, pause and the racing loop
  makeScene        How the road and other cars are drawn
  makeGarage       How the 3D car preview rotates
  makeMenus        Maps, settings, rules and the garage menu
  makeSound        Music and engine sounds
  makeProfiles     Local saves and backup codes
  makeWorld        City list and the rest of the car catalogue
  mountInterface   Screen layout and styles
*/
const TUNING = {
  rushSeconds: 60, // Seconds available in Rush
  passPrize: 15, // Game dollars for each overtake in Rush
  trialPrize: 240, // Game dollars for completing a time trial
  basePrize: 300 // The career prize also increases with the level and tour
}

// Each function keeps one part of the game together.
const World = makeWorld()
const Career = makeCareer()
const Drive = makeDrive()
const Profiles = makeProfiles()
const assetsInUse = new Map()
const pendingPacks = new Map()
const seenPacks = new Set()
const carPacks = {
  ice: 'cars-01',
  sun: 'cars-01',
  aqua: 'cars-02',
  rose: 'cars-02',
  volt: 'cars-03',
  c0_: 'cars-03',
  c1_: 'cars-04',
  c2_: 'cars-04',
  c3_: 'cars-05',
  c4_: 'cars-05',
  c5_: 'cars-06',
  c6_: 'cars-06',
  c7_: 'cars-07',
  c8_: 'cars-07',
  c9_: 'cars-08',
  c10_: 'cars-08',
  c11_: 'cars-09',
  c12_: 'cars-09',
  c13_: 'cars-10',
  c14_: 'cars-10',
  c15_: 'cars-11',
  c16_: 'cars-11',
  c17_: 'cars-12',
  c18_: 'cars-12',
  c19_: 'cars-13',
  c20_: 'cars-13',
  c21_: 'cars-14',
  c22_: 'cars-14',
  c23_: 'cars-15',
  c24_: 'cars-15',
  c25_: 'cars-16',
  c26_: 'cars-16',
  c27_: 'cars-17',
  c28_: 'cars-17',
  c29_: 'cars-18',
  c30_: 'cars-18'
}
const media = typeof window !== 'undefined' ? window.KMStart : null
if (typeof document !== 'undefined') {
  if (!media || !media['assets/race.ttf']) {
    showLaunchHelp('The starting artwork is missing.')
  } else {
    window.kmAddPack = (name, files) => {
      Object.assign(media, files)
      seenPacks.add(name)
    }
    bootGame()
    document.getElementById('boot').remove()
  }
} else if (typeof module !== 'undefined') {
  module.exports = { TUNING, World, Career, Drive, Profiles }
  if (require.main === module) console.log('Open index.html in a browser to play KM 6769.')
}

// =============================================================================
// 01    Driving and race goals
// =============================================================================

function makeDrive() {
  const { places } = World

  const { fleet } = Career

  const routes = [
    {
      name: 'World Tour I',
      jp: '新宿',
      meters: 3000,
      start: 29,
      bonus: 21,
      flow: 112,
      hue: '#38e5ff',
      curve: 1,
      traffic: 25,
      terrain: 'Neon streets'
    },
    {
      name: 'World Tour II',
      jp: '湾岸',
      meters: 4200,
      start: 33,
      bonus: 26,
      flow: 88,
      hue: '#75cfff',
      curve: 0.79,
      traffic: 30,
      terrain: 'Harbour bridges'
    },
    {
      name: 'World Tour III',
      jp: '箱根',
      meters: 5400,
      start: 37,
      bonus: 31,
      flow: 82,
      hue: '#ff9766',
      curve: 1.52,
      traffic: 25,
      terrain: 'Mountain bends'
    }
  ]
  const clamp = (v, l, h) => Math.min(h, Math.max(l, v))
  const clock = (t) =>
    Math.floor(t / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    Math.floor(t % 60)
      .toString()
      .padStart(2, '0') +
    '.' +
    String(Math.floor(t * 100) % 100).padStart(2, '0')
  const missions = ['Checkpoint', 'Overtake', 'Top speed', 'Clean run', 'Rival duel']
  // n is the tour number (0 to 2). Each tour has 30 levels.
  // mode is 0 for Career, 1 for Time trial, and 2 for Rush.
  function course(n, level = 1, mode = 0) {
    const place = places[30 * n + level - 1]
    const hue = {
      city: '#39cdff',
      old: '#ffac59',
      desert: '#ff9c51',
      snow: '#60fadc',
      bay: '#589aff',
      mountain: '#f7708f',
      tropical: '#2ee3d3'
    }[place.theme]
    const r = {
      ...routes[n],
      name: place.city,
      place,
      jp: place.country,
      hue,
      mode,
      level,
      phase: mode ? (level - 1) * 2.399963 : 0,
      freq: 1,
      wet: false,
      pairs: 0.24 + n * 0.14,
      penalty: 0,
      rating: 0
    }
    if (mode === 1)
      return {
        ...r,
        title: 'Time trial',
        goal: 'Beat the clock with two checkpoint bonuses.',
        reward: TUNING.trialPrize
      }
    if (mode === 2)
      return {
        ...r,
        title: 'Rush',
        meters: 7200,
        start: TUNING.rushSeconds,
        bonus: 0,
        goal: 'Pass as many cars as you can in ' + TUNING.rushSeconds + ' seconds.',
        flow: 73,
        pairs: 0.47,
        reward: 0
      }
    const t = (level - 1) / 29,
      kind = (level - 1) % 5,
      rank = Math.floor((level - 1) / 5)
    // A unique sequence of corner radii, crests and traffic for each stage.
    r.phase = level * 2.399963 + n * 0.49
    r.freq = 0.84 + 0.35 * t + 0.04 * Math.sin(r.phase)
    r.curve *= 0.8 + 0.68 * t
    r.flow = 122 - 7 * n - (48 - 6 * n) * t
    r.pairs = 0.1 + 0.46 * t + n * 0.055
    r.traffic -= t * 3
    r.wet = level >= 7 && [0, 2, 4].includes(level % 7)
    r.meters = 30 * Math.round((1560 + n * 280 + level * 59 + (level % 4) * 40) / 30)
    r.kind = kind
    r.title = missions[kind]
    r.rating = t
    r.penalty = Math.round(12 + 8 * t) / 10
    const budget = +(5 + r.meters * (0.0192 - 0.0033 * t - 0.00018 * n)).toFixed(1)
    r.bonus = Math.floor((budget - (7 - t * 2)) / 3)
    r.start = +(budget - 2 * r.bonus).toFixed(1)
    r.rival = +(budget - 2 - 0.5 * t).toFixed(1)
    r.target = [
      0,
      Math.ceil((r.meters / r.flow) * (0.26 + t * 0.14)),
      241 + rank * 11 + n * 2,
      Math.max(0, 2 - Math.floor(rank / 2)),
      0
    ][kind]
    r.goal = [
      'Reach both gates and finish before time runs out.',
      'Overtake ' + r.target + ' cars and beat the clock.',
      'Hit ' + r.target + ' km/h with nitro and finish in time.',
      r.target
        ? 'Finish with at most ' + r.target + (r.target === 1 ? ' impact.' : ' impacts.')
        : 'Finish without touching traffic or barriers.',
      'Beat your rival to the finish in under ' + r.rival.toFixed(1) + 's.'
    ][kind]
    r.reward = TUNING.basePrize + 20 * level + 50 * n + (kind === 4 ? 200 : 0)
    return r
  }
  function curve(z, n, r = routes[n]) {
    const a = (n === 1 ? 0.76 : 1) * (r.freq || 1),
      b = r.phase || 0
    return (
      clamp((z - 54) / 130, 0, 1) *
      r.curve *
      (0.00196 * Math.sin(z * 0.0092 * a + n + b) +
        0.00141 * Math.sin(z * 0.0167 * a + 1 - b * 0.6) +
        0.00052 * Math.cos(z * 0.034 + b))
    )
  }
  function altitude(z, n, r) {
    const a = r?.phase || 0
    return (n === 2 ? 3.8 : 1.8) * Math.sin(z * 0.0134 + a) + 1.3 * Math.cos(z * 0.021 - a * 0.4)
  }
  // Put the chosen car at the starting line and place the traffic ahead of it.
  function create(n, level = 1, mode = 0, id = 'ice') {
    const r = course(n, level, mode),
      cars = [],
      car = fleet.find((c) => c.id === id) || fleet[0]
    let seed = 7364 + n * 3081 + (mode === 1 ? (level - 1) * 1979 : level * 1979 + mode * 947)
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    // Cars in a pack move together, leaving one or more clear lanes.
    for (
      let z = 105, k = 0;
      z < r.meters + 250;
      k++, z += r.flow * (mode === 1 ? 0.85 + 0.36 * random() : 0.95 + 0.16 * random())
    ) {
      const lane = k === 0 ? 0 : Math.floor(random() * 3) - 1
      const paired = k > 1 && random() < r.pairs
      const alt = mode !== 1 && random() > 0.5 ? 3 : 2
      for (let i = 0; i < (paired ? 2 : 1); i++) {
        let x = i ? (((lane + alt) % 3) - 1) * 3.84 : lane * 3.84
        if (!mode && !i && k % 5 === 2) x = 0
        if (!mode && !i && level <= 5 && k === 1) x = (1 - n) * 3.84
        if (!mode && !i && level <= 5 && k === 3) x = 0
        if (!mode && i && x === cars[cars.length - 1].x) x = x === 3.84 ? -3.84 : 3.84
        cars.push({ x, z: z + i * 1.1, sprite: Math.floor(random() * 5), hit: false, passed: false })
      }
    }
    return {
      n,
      r,
      car,
      cars,
      speed: 0,
      z: 0,
      x: 0,
      vx: 0,
      angle: 0,
      steer: 0,
      boost: false,
      charge: 1,
      locked: false,
      brake: false,
      time: r.start,
      elapsed: 0,
      gate: 1,
      walls: 0,
      hits: 0,
      passes: 0,
      close: 0,
      top: 0,
      shake: 0,
      flash: 0,
      edge: 0,
      invul: 0,
      finish: '',
      drift: 0,
      heading: 0,
      reason: ''
    }
  }
  // One step moves the simulation forward by dt seconds. The racing loop calls this
  // several times per frame to keep steering and collisions smooth at lower frame rates.
  function step(g, input, dt, event = () => {}) {
    if (g.finish) return
    const { r, n, car: vehicle } = g
    g.elapsed += dt
    g.time -= dt
    const turn = curve(g.z, n, r)
    g.shake = Math.max(0, g.shake - dt * 2.9)
    g.flash = Math.max(0, g.flash - dt * 3.8)
    g.invul = Math.max(0, g.invul - dt)
    g.edge = Math.max(0, g.edge - dt)
    g.brake = !!input.brake
    if (!input.boost || g.charge > 0.25) g.locked = false
    g.boost = !!input.boost && g.charge > 0 && !g.locked && !g.brake && g.invul < 0.6
    g.charge = clamp(g.charge + dt * (g.boost ? -0.217 : 0.026), 0, 1)
    if (!g.charge) g.locked = true
    const max = g.boost ? vehicle.nitro : vehicle.top
    const acc = g.brake ? -28 : g.speed > max ? -12 : vehicle.acc * (g.boost ? 22 : 13 - 0.135 * g.speed)
    g.speed = clamp(g.speed + acc * dt, 0, Math.max(max, g.speed))
    g.top = Math.max(g.top, g.speed)
    g.steer += (input.axis - g.steer) * (1 - Math.exp(-dt * 12))
    const side = clamp(g.speed * 0.15, 0, 10.5) * Math.sqrt(vehicle.grip)
    const drift = (-turn * g.speed * g.speed * (0.133 + 0.046 * r.rating)) / vehicle.grip
    g.vx +=
      (g.steer * side + drift - g.vx) *
      (1 - Math.exp(-dt * (g.brake ? 6 : 10) * vehicle.grip * (r.wet ? 0.64 : 1)))
    g.drift = g.vx - drift
    g.x += dt * g.vx
    g.angle +=
      ((g.steer * 14 + turn * 1450) * clamp(g.speed / 25, 0, 1) - g.angle) * (1 - Math.exp(-dt * 9))
    g.z += dt * g.speed
    g.heading += turn * g.speed * dt
    if (Math.abs(g.x) > 5.51) {
      const sign = Math.sign(g.x)
      g.x = 5.5 * sign
      if (g.edge <= 0 && g.speed > 9) {
        g.speed *= 0.82
        g.shake = 0.43
        g.edge = 0.48
        g.walls++
        event('wall')
      }
      g.vx = -sign * Math.min(3.5, Math.abs(g.vx) * 0.58)
    }
    for (let car of g.cars) {
      car.z += dt * r.traffic
      const d = car.z - g.z
      if (d > 10 || car.passed) continue
      const gap = Math.abs(g.x - car.x)
      if (!car.hit && Math.abs(d) < 3.78 && gap < 1.86 && g.invul <= 0) {
        car.hit = true
        g.hits++
        g.shake = 1
        g.flash = 1
        g.invul = 1.05
        g.speed = Math.max(0, g.speed * 0.41)
        g.vx = g.x > car.x ? 5 : -5
        g.charge = Math.max(0, g.charge - 0.1)
        g.time -= r.penalty
        event('hit')
      }
      if (d < -4.1) {
        car.passed = true
        if (!car.hit && g.invul <= 0) {
          g.passes++
          if (gap < 2.86) {
            g.close++
            g.charge = Math.min(1, g.charge + 0.22)
            event('near')
          } else g.charge = Math.min(1, g.charge + 0.036)
        }
      }
    }
    if (r.mode === 2) {
      if (g.time <= 0) {
        g.time = 0
        g.finish = 'win'
        event('win')
      }
      return
    }
    if (r.kind === 3 && g.hits + g.walls > r.target) g.reason = 'Impact limit'
    else if (r.kind === 4 && g.elapsed >= r.rival) g.reason = 'Rival finished'
    else if (g.time <= 0) {
      g.time = 0
      g.reason = 'Time’s up'
    }
    if (!g.reason && g.gate < 3 && g.z >= (r.meters * g.gate) / 3) {
      g.gate++
      g.time += r.bonus
      event('gate')
    }
    if (!g.reason && g.z >= r.meters) {
      g.z = r.meters
      if (r.kind === 1 && g.passes < r.target) g.reason = 'Too few passes'
      if (r.kind === 2 && Math.round(g.top * 3.6) < r.target) g.reason = 'Speed missed'
      if (!g.reason) {
        g.finish = 'win'
        event('win')
        return
      }
    }
    if (g.reason) {
      g.finish = 'lose'
      event('lose')
    }
  }
  function rivalAt(g) {
    const travel = (t) => t - 2.5 * (1 - Math.exp(-t / 2.5))
    return travel(g.elapsed) / travel(g.r.rival)
  }
  return { routes, clamp, clock, missions, course, curve, altitude, create, step, rivalAt }
}

// =============================================================================
// 02    Car specifications, career and prizes
// =============================================================================

function makeCareer() {
  // Local career data. Amounts are fictional US dollars, with no external transactions.
  const { models } = World

  const showroom = (c) => './assets/garage/' + c.id + '.webp'
  const fleet = [
    {
      id: 'ice',
      name: 'Yuki R',
      class: 'Street coupe',
      cost: 0,
      top: 62,
      nitro: 86,
      acc: 1,
      grip: 1,
      paint: '#c0dfff'
    },
    {
      id: 'sun',
      name: 'Kogane S',
      class: 'Lightweight GT',
      cost: 1200,
      top: 65,
      nitro: 88,
      acc: 1.13,
      grip: 1.07,
      paint: '#ffb52d'
    },
    {
      id: 'aqua',
      name: 'Nami HX',
      class: 'Rally hatch',
      cost: 3200,
      top: 64,
      nitro: 89,
      acc: 1.24,
      grip: 1.31,
      paint: '#26e3ff'
    },
    {
      id: 'rose',
      name: 'Akane V6',
      class: 'Track special',
      cost: 6800,
      top: 71,
      nitro: 94,
      acc: 1.21,
      grip: 1.15,
      paint: '#ff465d'
    },
    {
      id: 'volt',
      name: 'Raijin X',
      class: 'Hyper coupe',
      cost: 12500,
      top: 74,
      nitro: 98,
      acc: 1.32,
      grip: 1.25,
      paint: '#bafc27'
    },
    ...models
  ]
  const money = (x) => '$' + x.toLocaleString('en-US')
  const modes = ['Career', 'Time trial', 'Rush']
  function profile(raw = {}) {
    if (!raw || typeof raw !== 'object') raw = {}
    const owned = fleet
      .map((c) => c.id)
      .filter((id) => id === 'ice' || id === 'c28_' || raw.owned?.includes?.(id))
    const num = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : 0)
    const done = [0, 1, 2].map((i) => num(raw.done?.[i], 30))
    const levels = done.map((count, i) => Math.min(30, count + 1, num(raw.levels?.[i], 30) || count + 1))
    return {
      owned,
      done,
      levels,
      wallet: num(raw.wallet, Number.MAX_SAFE_INTEGER),
      car: owned.includes(raw.car) ? raw.car : 'c28_',
      records: raw.records && typeof raw.records === 'object' ? raw.records : {},
      map: num(raw.map, 2),
      mode: num(raw.mode, 2),
      swap: !!raw.swap,
      steering: num(raw.steering, 2),
      sensitivity: [0.78, 1, 1.23].includes(raw.sensitivity) ? raw.sensitivity : 1,
      track: num(raw.track ?? 1, 3),
      music: num(raw.music ?? 58, 100),
      effects: num(raw.effects ?? 70, 100),
      wide: true,
      quality: num(raw.quality, 2),
      freeLevel: [0, 1, 2].map((i) => num(raw.freeLevel?.[i], 30) || 1),
      mute: !!raw.mute,
      shake: raw.shake !== false
    }
  }
  function buy(p, id) {
    const car = fleet.find((x) => x.id === id)
    if (!car) return false
    if (!p.owned.includes(id)) {
      if (p.wallet < car.cost) return false
      p.wallet -= car.cost
      p.owned.push(id)
    }
    p.car = id
    return true
  }
  const recordKey = (map, mode, level) => map + '-' + mode + '-' + (mode === 0 || level > 1 ? level : 0)
  function settle(p, g) {
    if (!g.finish || g.paid) return null
    g.paid = true
    const { mode, level, reward } = g.r,
      won = g.finish === 'win',
      rush = mode === 2
    const key = recordKey(g.n, mode, level),
      score = rush ? g.passes : g.elapsed
    const best =
      won && (p.records[key] == null || (rush ? score > p.records[key] : score < p.records[key]))
    if (best) p.records[key] = score
    const cleared = won && !mode && level === p.done[g.n] + 1
    if (cleared) {
      p.done[g.n] = level
      p.levels[g.n] = Math.min(30, level + 1)
    }
    const pay = won
      ? rush
        ? g.passes * TUNING.passPrize
        : mode === 1
          ? TUNING.trialPrize
          : cleared
            ? reward
            : Math.floor(reward / 3)
      : 0
    p.wallet += pay
    return { best, cleared, pay }
  }
  return { showroom, fleet, money, modes, profile, buy, recordKey, settle }
}

// =============================================================================
// 03    The main game loop and controls
// =============================================================================

function bootGame() {
  mountInterface()
  const Sound = makeSound()
  const Scene = makeScene()
  const Intro = makeIntro()
  const Garage = makeGarage()
  const Menus = makeMenus()
  const Access = makeAccess()
  const Security = makeSecurity()
  const Sharing = makeSharing()
  const Drivers = makeDrivers()
  const { create, step, clock, clamp, rivalAt } = Drive

  const { profile, settle, money } = Career

  const { menus, $, hide, txt } = Menus

  const { introRide } = Intro

  const { View, loadArt } = Scene

  const { driverPicker } = Drivers

  const { player } = Sound

  const storageKey = 'km6769-friends-1'
  function read() {
    try {
      return profile(JSON.parse(localStorage.getItem(storageKey) || '{}'))
    } catch {
      return profile()
    }
  }
  const p = profile()
  const drivers = driverPicker({
    p,
    read,
    storageKey,
    enter() {
      apply()
      showHome()
    },
    leave() {
      state = 'choose'
      reset()
      tune()
      resize()
    }
  })
  function save() {
    drivers.save()
  }
  const icon = (id, s, label) => {
    $(id)
      .querySelector('use')
      .setAttribute('href', '#' + s)
    $(id).setAttribute('aria-label', label)
    $(id).title = label
  }
  const view = new View($('track')),
    sound = player(p)

  let state = 'home',
    g,
    frame = 0,
    notice = 0,
    count = 0,
    intro = false,
    from = 'home',
    parentMenu = '',
    preview = false,
    wide = true
  let axis = 0,
    drag = null
  const keyboard = new Set(),
    fingers = new Map(),
    buttons = Array.from(document.querySelectorAll('[data-key]'))
  const racing = () => state === 'playing' || state === 'count'
  function tune(sample = false, test = false) {
    preview = sample
    sound.on = !p.mute
    if (sample || racing()) sound.init()
    icon('sound', sound.on ? 'speaker' : 'quiet', sound.on ? 'Mute sound' : 'Enable sound')
    sound.sync(!document.hidden && (sample || racing()))
    sound.play(state === 'playing' ? g : null)
    if (test) sound.ping(360, 0.24, 0, 810)
  }
  $('sound').onclick = () => {
    p.mute = !p.mute
    save()
    sound.on = !p.mute
    sound.init()
    tune(false, true)
  }
  async function landscape() {
    if (!p.wide || !(navigator.maxTouchPoints || matchMedia('(pointer:coarse)').matches)) return
    try {
      if (!document.fullscreenElement && document.fullscreenEnabled)
        await document.documentElement.requestFullscreen()
      if (wide && p.wide && screen.orientation?.lock) await screen.orientation.lock('landscape')
    } catch {} // Embedded players and some browsers use the rotated layout instead.
  }
  function unlock() {
    try {
      screen.orientation?.unlock?.()
    } catch {}
  }
  hide('full', !document.fullscreenEnabled)
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) {
        unlock()
        await document.exitFullscreen()
      } else await document.documentElement.requestFullscreen()
    } catch {
      hide('full')
    }
  }
  document.addEventListener('fullscreenchange', () => {
    icon(
      'full',
      document.fullscreenElement ? 'shrink' : 'expand',
      document.fullscreenElement ? 'Exit full screen' : 'Full screen'
    )
    resize()
  })
  function resize() {
    const rotate = innerHeight > innerWidth
    $('app').classList.toggle('rotated', rotate)
    if (rotate) {
      $('app').style.width = innerHeight + 'px'
      $('app').style.height = innerWidth + 'px'
    } else {
      $('app').style.width = ''
      $('app').style.height = ''
    }
    view.quality = p.quality
    view.resize()
    if (g && !$('track').hidden) view.draw(g, 0)
  }
  function apply() {
    const arrows = p.steering === 0
    buttons.slice(0, 2).forEach((e) => (e.hidden = !arrows))
    hide('wheel', p.steering !== 1)
    hide('stick', p.steering !== 2)
    $('controls').classList.toggle('swap', p.swap)
    $('race').classList.toggle('analog', !arrows)
    if (g) g.steady = !p.shake
    if (!p.wide) unlock()
    resize()
  }
  function showHome() {
    document.activeElement?.blur()
    state = 'home'
    reset()
    wide = true
    menu.home()
    $('app').classList.remove('driving')
    hide('hub')
    hide('home', false)
    hide('overlay')
    hide('race')
    hide('track')
    hide('stop')
    hide('tools', false)
    hide('full', !document.fullscreenEnabled)
    hide('funds', false)
    hide('settings', false)
    resize()
    tune()
  }
  function openMenu(page) {
    parentMenu = state
    state = page
    hide('home')
    hide('tools')
    hide('overlay')
    wide = true
    resize()
    tune()
  }
  function closeMenu() {
    hide('hub')
    tune()
    if (parentMenu === 'pause' && state === 'settings') {
      wide = true
      state = 'pause'
      resize()
      hide('overlay', false)
      $('primary').focus({ preventScroll: true })
    } else showHome()
  }
  const menu = menus(p, {
    save,
    start,
    open: openMenu,
    close: closeMenu,
    tune,
    apply,
    trial: (c) => start(null, c)
  })
  const row = (key, v) => '<div class="row"><span>' + key + '</span><strong>' + v + '</strong></div>'
  function popup(kind, tag, title, content, action, fn, second, fn2, more, extra) {
    state = kind
    reset()
    tune()
    txt('eyebrow', tag)
    txt('dialogTitle', title)
    $('details').innerHTML = content
    txt('primary', action)
    $('primary').onclick = fn
    hide('secondary', !second)
    txt('secondary', second || '')
    $('secondary').onclick = fn2
    hide('more', !more)
    txt('more', more || '')
    $('more').onclick = extra
    hide('tools')
    hide('overlay', false)
    $('overlay').scrollTop = 0
    $('primary').focus({ preventScroll: true })
  }
  $('back').onclick = showHome
  function note(t, col = '#d7ff31', len = 1) {
    txt('notice', t)
    $('notice').style.color = col
    notice = len
  }
  function event(type) {
    if (type === 'wall') {
      sound.ping(0, 0.16, 0, 0, 0.32)
      sound.ping(106, 0.23, 0, 31)
      note('Barrier hit', '#ffba75', 0.63)
    }
    if (type === 'hit') {
      note(g.r.penalty ? 'Impact  −' + g.r.penalty + 's' : 'Impact  ·  Speed lost', '#ff938b')
      sound.ping(0, 0.35, 0, 0, 0.56)
      sound.ping(140, 0.37, 0, 28, 0.46)
    }
    if (type === 'near') {
      note('Close pass  +22% nitro', '#7ff9ff')
      sound.ping(620, 0.18, 0, 1850)
    }
    if (type === 'gate') {
      note('Checkpoint  +' + g.r.bonus + 's', '#d7ff31', 1.2)
      sound.ping(698)
      sound.ping(1046, 0.23, 0.11)
    }
  }
  const retry = () => {
    if (g.demo) return start(null, g.car)
    if (!g.r.mode) p.levels[g.n] = g.r.level
    start()
  }
  function end() {
    hide('launch')
    const win = g.finish === 'win',
      r = g.r
    if (g.demo) {
      popup(
        'finish',
        'Test drive · ' + g.r.name,
        'Drive complete',
        row('Peak speed', Math.round(g.top * 3.6) + ' km/h') +
          row('Passes', g.passes) +
          '<p>Practice only · No rewards</p>',
        'Garage',
        () => menu.garage(g.car),
        'Drive again',
        retry
      )
      return
    }
    const { best, cleared, pay } = settle(p, g)
    save()
    if (win) [523, 659, 784, 1046].forEach((f, i) => sound.ping(f, 0.32, i * 0.1))
    else sound.ping(290, 0.6, 0, 87)
    const final = win && !r.mode && r.level === 30
    const title = win
      ? final
        ? p.done.every((n) => n === 30)
          ? 'Career complete'
          : 'Tour complete'
        : r.mode === 2
          ? 'Rush complete'
          : r.mode
            ? 'Finish!'
            : 'Level cleared'
      : g.reason
    const next = () => {
      p.levels[g.n] = Math.min(30, r.level + 1)
      save()
      start()
    }
    const stats =
      (win
        ? row(r.mode === 2 ? 'Overtakes' : 'Time', r.mode === 2 ? g.passes : clock(g.elapsed))
        : row('Distance', (g.z / 1000).toFixed(2) + ' km')) +
      row('Top speed', Math.round(g.top * 3.6) + ' km/h') +
      (r.mode === 2
        ? row('Close passes', g.close)
        : row('Passes / impacts', g.passes + ' / ' + (g.hits + g.walls))) +
      (win
        ? row(
            cleared ? 'First clear' : 'Race earnings',
            '+' + money(pay) + '  ·  ' + money(p.wallet) + ' total'
          )
        : '<p>' + r.goal + '</p>')
    popup(
      'finish',
      r.name + (!r.mode ? '  /  Lv ' + r.level : '') + (best ? '  /  Best' : ''),
      title,
      stats,
      !win ? 'Retry' : final ? 'Choose map' : r.mode ? 'Race again' : 'Next level',
      !win || r.mode ? retry : final ? menu.maps : next,
      win && !r.mode ? 'Replay' : 'Maps',
      win && !r.mode ? retry : menu.maps,
      'Garage',
      menu.garage
    )
  }
  function reset() {
    keyboard.clear()
    fingers.clear()
    buttons.forEach((b) => b.classList.remove('down'))
    drag = null
    analog(0)
  }
  function pause() {
    if (!racing()) return
    from = state
    hide('launch')
    popup(
      'pause',
      g.r.name,
      'Paused',
      '<p>' + g.r.goal + '</p>' + row('Time left', g.time.toFixed(2) + ' s'),
      'Resume',
      resume,
      'Restart',
      retry,
      g.demo ? 'Garage' : 'Settings',
      g.demo ? () => menu.garage(g.car) : () => menu.settings()
    )
  }
  function resume() {
    wide = true
    landscape()
    resize()
    sound.init()
    launch(from === 'count' ? 3 : 1.4, from === 'count')
  }
  $('stop').onclick = pause
  function launch(t, fresh) {
    reset()
    intro = fresh
    state = 'count'
    hide('overlay')
    hide('tools', false)
    hide('launch', false)
    count = t
    txt('count', Math.ceil(t))
    txt('hint', fresh ? g.r.goal + (g.r.wet ? ' Rain reduces grip.' : '') : 'Get ready')
    sound.ping(440, 0.12)
    frame = performance.now()
    view.draw(g, 0)
    update()
    tune()
  }
  async function start(e, sample) {
    if (state === 'loading') return
    state = 'loading'
    document.activeElement?.blur()
    wide = true
    landscape()
    sound.init()
    sound.ping(510, 0.18, 0, 920)
    txt('goText', 'Loading…')
    txt('playLevel', 'Loading…')
    txt('testDrive', 'Loading…')
    $('app').classList.add('loading')
    const n = p.map,
      mode = sample ? 2 : p.mode,
      level = (p.mode ? p.freeLevel : p.levels)[n],
      id = sample?.id || p.car
    let ok = true
    try {
      await loadArt(id, n * 30 + level - 1)
    } catch {
      ok = false
    }
    $('app').classList.remove('loading')
    txt('goText', 'Start race')
    txt('playLevel', 'Start race')
    txt('testDrive', 'Test drive')
    if (state !== 'loading') return
    hide('hub')
    hide('home')
    if (!ok) {
      hide('race')
      hide('track')
      popup(
        'error',
        'Loading',
        'Route unavailable',
        location.protocol === 'file:'
          ? 'Keep the full assets folder next to index.html. Extract the ZIP again if any files are missing.'
          : 'Check your internet connection and try the race again.',
        'Try again',
        () => start(null, sample)
      )
      return
    }
    save()
    g = create(n, level, mode, id)
    if (sample) {
      g.demo = true
      g.time = g.r.start = 25
      g.r.goal = 'Test drive · ' + sample.name + ' · 25 seconds'
    }
    view.glass = 0
    hide('track', false)
    hide('race', false)
    hide('stop', false)
    hide('full')
    hide('funds')
    hide('settings')
    $('app').classList.add('driving')
    apply()
    txt('routeName', g.r.name + (mode ? '' : '  ·  ' + String(level).padStart(2, '0')))
    txt('raceLandmark', g.r.place.site + ' · ' + g.r.place.country)
    hide('rival', g.r.kind !== 4)
    hide('meter', mode === 2)
    txt('total', mode === 2 ? g.r.start + ' S' : (g.r.meters / 1000).toFixed(2))
    $('race').classList.toggle('rush', mode === 2)
    note('')
    launch(3, true)
    if (document.hidden) pause()
  }
  $('start').onclick = start
  function keys() {
    const active = (k) => {
      if (keyboard.has(k)) return true
      for (const key of fingers.values()) if (key === k) return true
      return false
    }
    const digital = Number(active('right')) - Number(active('left'))
    return {
      axis: clamp((digital || axis) * p.sensitivity, -1.22, 1.22),
      brake: active('brake'),
      boost: active('boost')
    }
  }
  function refresh() {
    buttons.forEach((b) =>
      b.classList.toggle(
        'down',
        [...fingers.values()].includes(b.dataset.key) || keyboard.has(b.dataset.key)
      )
    )
  }
  function capture(element, e) {
    try {
      element.setPointerCapture?.(e.pointerId)
    } catch {
      /* Some touch devices release the pointer early. */
    }
  }
  for (const b of buttons) {
    b.onpointerdown = (e) => {
      if (!racing()) return
      e.preventDefault()
      capture(b, e)
      fingers.set(e.pointerId, b.dataset.key)
      refresh()
    }
    b.onlostpointercapture =
      b.onpointerup =
      b.onpointercancel =
        (e) => {
          fingers.delete(e.pointerId)
          refresh()
        }
    b.oncontextmenu = (e) => e.preventDefault()
  }
  function analog(v) {
    axis = clamp(v, -1, 1)
    $('wheel').firstChild.style.transform = 'rotate(' + axis * 106 + 'deg)'
    $('stick').firstChild.style.transform = 'translateX(' + axis * 100 + '%)'
  }
  function point(b, e) {
    const rect = b.getBoundingClientRect(),
      x = e.clientX - rect.left - rect.width / 2,
      y = e.clientY - rect.top - rect.height / 2
    return $('app').classList.contains('rotated') ? [y, -x] : [x, y]
  }
  for (const b of [$('stick'), $('wheel')]) {
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const [x, y] = point(b, e)
      if (b.id === 'stick') analog(x / (b.clientWidth * 0.34))
      else {
        if (Math.hypot(x, y) < b.clientWidth * 0.09) return
        const a = Math.atan2(x, -y),
          d = a - drag.angle
        analog(axis + Math.atan2(Math.sin(d), Math.cos(d)) / 1.85)
        drag.angle = a
      }
    }
    b.onpointerdown = (e) => {
      if (drag || !racing()) return
      e.preventDefault()
      capture(b, e)
      const [x, y] = point(b, e)
      drag = { id: e.pointerId, angle: Math.atan2(x, -y) }
      move(e)
    }
    b.onpointermove = move
    b.oncontextmenu = (e) => e.preventDefault()
    b.onlostpointercapture =
      b.onpointerup =
      b.onpointercancel =
        (e) => {
          if (drag?.id === e.pointerId) {
            drag = null
            analog(0)
          }
        }
  }
  const codes = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowDown: 'brake',
    KeyS: 'brake',
    Space: 'boost',
    ShiftLeft: 'boost',
    ShiftRight: 'boost',
    ArrowUp: 'boost',
    KeyW: 'boost'
  }
  function keyCode(e) {
    if (e.code && e.code !== 'Unidentified') return e.code === 'NumpadEnter' ? 'Enter' : e.code
    if (e.key === ' ') return 'Space'
    return /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key
  }
  window.addEventListener('keydown', (e) => {
    const code = keyCode(e)

    if (!$('accountModal').hidden) {
      if (code === 'Escape') drivers.back()
      return
    }
    if (
      state === 'choose' &&
      !$('loginChoices').hidden &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      e.key === 'Enter' &&
      (e.target === document.body || e.target === document.documentElement)
    ) {
      e.preventDefault()
      $('guestChoice').click()
      return
    }
    if (state === 'choose' && code === 'Escape') {
      drivers.back()
      return
    }
    if (e.ctrlKey || e.altKey || e.metaKey || state === 'loading' || state === 'choose') return
    const k = codes[code]
    if (['Escape', 'KeyP'].includes(code) && !e.repeat) {
      if (state === 'pause') resume()
      else if (!$('hub').hidden) closeMenu()
      else if (state === 'finish') showHome()
      else pause()
      return
    }
    if (code === 'KeyM' && !e.repeat && $('hub').hidden) {
      $('sound').click()
      return
    }
    if (state === 'home' && !e.repeat) {
      if (k === 'left' || k === 'right') {
        menu.pick(p.map + (k === 'left' ? -1 : 1))
        e.preventDefault()
      } else if (
        (code === 'Enter' || code === 'Space') &&
        document.activeElement?.tagName !== 'BUTTON'
      ) {
        e.preventDefault()
        start()
      }
    } else if (k && racing()) {
      e.preventDefault()
      keyboard.add(k)
      refresh()
    }
  })
  window.addEventListener('keyup', (e) => {
    keyboard.delete(codes[keyCode(e)])
    refresh()
  })
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    sound.sync(!document.hidden && (preview || racing()))
  })
  window.addEventListener('resize', () => {
    reset()
    resize()
  })
  function update() {
    const r = g.r
    txt(
      'trip',
      r.mode === 2 ? Math.min(TUNING.rushSeconds, g.elapsed).toFixed(0) + ' S' : (g.z / 1000).toFixed(2)
    )
    txt('timer', g.time.toFixed(2))
    $('timer').classList.toggle('low', g.time <= 6)
    txt('speed', Math.round(g.speed * 3.6))
    txt('gear', Math.min(6, Math.floor(g.speed / 12) + 1))
    $('progress').style.width = (g.z / r.meters) * 100 + '%'
    $('fuel').style.width = g.charge * 100 + '%'
    if (r.kind === 4) $('rival').style.left = Math.min(100, rivalAt(g) * 100) + '%'
    txt(
      'objective',
      g.demo
        ? 'Test drive · ' + g.passes + ' passes'
        : r.mode === 2
          ? g.passes + ' overtakes · ' + money(g.passes * TUNING.passPrize)
          : r.kind === 1
            ? 'Passes  ' + g.passes + ' / ' + r.target
            : r.kind === 2
              ? 'Peak  ' + Math.round(g.top * 3.6) + ' / ' + r.target + ' km/h'
              : r.kind === 3
                ? 'Impacts  ' + (g.hits + g.walls) + ' / ' + r.target
                : r.kind === 4
                  ? 'Rival  ' + Math.max(0, r.rival - g.elapsed).toFixed(1) + 's'
                  : 'Gates  ' + (g.gate - 1) + ' / 2  ·  +' + r.bonus + 's'
    )
  }
  let hudAt = 0
  // The animation loop reads the controls, advances the race and draws the next frame.
  function tick(t) {
    requestAnimationFrame(tick)
    if (!racing()) return
    let dt = clamp((t - frame) * 0.001, 0, 0.18)
    frame = t
    if (state === 'count') {
      const before = Math.ceil(count)
      count -= dt
      if (count <= 0) {
        state = 'playing'
        hide('launch')
        sound.ping(880, 0.27)
        note(intro ? 'GO!' : '', undefined, 0.73)
      } else if (before !== Math.ceil(count)) {
        txt('count', Math.ceil(count))
        sound.ping(440, 0.12)
      } else return
    } else {
      if (notice > 0) {
        notice -= dt
        if (notice <= 0) txt('notice', '')
      }
      let remaining = dt,
        input = keys()
      while (remaining > 0) {
        const f = Math.min(remaining, 1 / 90)
        step(g, input, f, event)
        remaining -= f
      }
    }
    if (t - hudAt >= 32 || g.finish) {
      update()
      sound.play(g)
      hudAt = t
    }
    view.adapt(dt)
    view.draw(g, dt)
    if (g.finish) end()
  }
  // Android back pauses a run, dismisses a menu, or returns to the start screen.
  window.kmBack = () => {
    if (drivers.back()) return true
    if (state === 'choose') return false
    if (racing()) pause()
    else if (state === 'pause') resume()
    else if (!$('hub').hidden) closeMenu()
    else if (state === 'finish' || state === 'error') showHome()
    else if (state === 'home') $('switchDriver').click()
    return true
  }
  apply()
  drivers.choose()
  introRide($('movie'), $('replayIntro'), () => state === 'home' || state === 'choose')
  requestAnimationFrame(tick)

  // =============================================================================
  // 04    Drawing the road, traffic, weather and skyline
  // =============================================================================

  function makeScene() {
    const { rivalAt, curve, altitude, clamp } = Drive

    const { places } = World

    const cos = Math.cos,
      sin = Math.sin
    let sprites = {},
      ticket = 0
    async function loadArt(model = 'ice', index = 0) {
      const key = ++ticket,
        assets = { sky: 'world/' + index, landmark: 'landmarks/' + index, grain: 'grain' }
      await Promise.all([ensurePlace(index), ensureCar(model), loadPack('traffic')])
      const type = places[index].theme
      for (let i = 0; i < 5; i++) assets['other' + i] = 'other' + i
      if (['mountain', 'tropical', 'old', 'snow'].includes(type))
        for (let i = 0; i < 3; i++) assets['tree' + i] = 'tree' + i
      if (index === 2) for (let i = 0; i < 6; i++) assets['block' + i] = 'block' + i
      const custom = model.startsWith('c')
      for (let i = 0; i <= 24; i += custom ? 6 : 3)
        assets[model + i] = (custom ? 'fleet/' : '') + model + i
      const next = {}
      await Promise.all(
        Object.entries(assets).map(async ([id, path]) => {
          const url = asset('assets/' + path + '.webp')
          if (sprites[id]?.getAttribute('src') === url) {
            next[id] = sprites[id]
            return
          }
          next[id] = await loadPicture(url)
        })
      )
      if (key === ticket) sprites = next
    }
    function sheet(w, h) {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      return c
    }
    const noise = (x) => {
      let n = Math.sin(x * 512.7 + 319.4) * 43758.545
      return n - Math.floor(n)
    }
    const shines = new Map()
    function flare(color) {
      if (!shines.has(color)) {
        const canvas = sheet(128, 128),
          c = canvas.getContext('2d'),
          g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
        g.addColorStop(0, color)
        g.addColorStop(0.2, color + 'a0')
        g.addColorStop(0.55, color + '30')
        g.addColorStop(1, color + '00')
        c.fillStyle = g
        c.fillRect(0, 0, 128, 128)
        shines.set(color, canvas)
      }
      return shines.get(color)
    }
    class View {
      constructor(canvas) {
        this.canvas = canvas
        this.c = canvas.getContext('2d', { alpha: false })
        this.points = []
        this.t = 0
        this.glass = 0
        this.resize()
      }
      resize() {
        const w = this.canvas.parentNode.clientWidth,
          h = this.canvas.parentNode.clientHeight
        if (!w || !h) return
        if (this.lastQuality !== this.quality) {
          this.low = false
          this.lastQuality = this.quality
        }
        this.simple = this.quality === 1 || this.low
        const cap = this.simple ? 320000 : this.quality === 2 ? 1420000 : 680000
        const k = Math.min(
          devicePixelRatio || 1,
          this.quality === 2 ? 2 : 1.45,
          Math.sqrt(cap / (w * h))
        )
        this.W = this.canvas.width = Math.floor(w * k)
        this.H = this.canvas.height = Math.floor(h * k)
        this.tall = false
        this.fpsTime = 0
        this.frames = 0
      }
      adapt(dt) {
        if (this.quality || this.low || !dt) return
        this.fpsTime += dt
        this.frames++
        if (this.fpsTime >= 1.25) {
          if (this.frames / this.fpsTime < 33) {
            this.low = true
            this.resize()
          }
          this.fpsTime = 0
          this.frames = 0
        }
      }
      path(color, ...pts) {
        const c = this.c
        c.fillStyle = color
        c.beginPath()
        c.moveTo(pts[0], pts[1])
        for (let j = 2; j < pts.length; j += 2) c.lineTo(pts[j], pts[j + 1])
        c.closePath()
        c.fill()
      }
      line(color, r, ...pts) {
        const c = this.c
        c.strokeStyle = color
        c.lineWidth = Math.max(0.55, r)
        c.beginPath()
        c.moveTo(pts[0], pts[1])
        for (let j = 2; j < pts.length; j += 2) c.lineTo(pts[j], pts[j + 1])
        c.stroke()
      }
      glow(x, y, w, h, col, a = 1) {
        const c = this.c
        c.globalAlpha = a
        c.drawImage(flare(col), x - w / 2, y - h / 2, w, h)
        c.globalAlpha = 1
      }
      project(g) {
        const { W, H, tall } = this,
          unit = Math.min(W * 0.123, H * 0.15),
          horizon = H * (tall ? 0.365 : 0.402)
        const foot = H * (tall ? 0.738 : 0.84),
          F = Math.min(W * (tall ? 1.04 : 0.975), H * 1.11) * (1 - this.glass * 0.086)
        const focalY = (foot - horizon) / unit
        const chase = F / unit
        const z0 = g.z - chase
        const slope = (altitude(g.z + 3, g.n, g.r) - altitude(g.z - 3, g.n, g.r)) / 6
        const lift = altitude(g.z, g.n, g.r)
        const lateral = g.x * (tall ? 0.84 : 0.71)
        this.cam = { lateral, F, chase, horizon, foot, unit }
        const points = this.points
        let x = 0,
          dx = -curve(g.z, g.n, g.r) * chase,
          prev = 0,
          index = 0
        const begin = Math.floor(z0 / 2) * 2,
          end = begin + (this.simple ? 162 : 212)
        for (let z = begin; z <= end; z += 2) {
          const d = z - z0
          if (d < 1) continue
          const step = d - prev,
            acc = curve(z, g.n, g.r)
          x += dx * step + acc * step * step * 0.5
          dx += step * acc
          prev = d
          const p = (points[index] ??= { cars: [] })
          index++
          p.s = F / d
          p.x = W / 2 + (x - lateral) * p.s
          p.y = horizon + (focalY + lift - altitude(z, g.n, g.r) + slope * (z - g.z) * 0.68) * p.s
          p.z = z
          p.d = d
          p.i = z * 0.5
          p.cars.length = 0
        }
        points.length = index
        const traffic =
          g.r.kind === 4
            ? [
                ...g.cars,
                {
                  x: 3.6 * Math.sin(g.elapsed * 0.46),
                  z: rivalAt(g) * g.r.meters,
                  ghost: true,
                  sprite: 1
                }
              ]
            : g.cars
        for (const car of traffic) {
          const d = car.z - z0
          if (d <= 2 || d >= 318) continue
          const j = Math.floor((car.z - points[0].z) / 2)
          const a = points[j],
            b = points[j + 1]
          if (!a || !b) continue
          const r = (car.z - a.z) * 0.5
          a.cars.push({
            car,
            s: F / d,
            x: (a.x * a.d * (1 - r) + b.x * b.d * r + car.x * F) / d,
            y: (a.y * a.d * (1 - r) + b.y * b.d * r) / d
          })
        }
      }
      sky(g) {
        const { c, W, H, cam } = this
        const h = H * 0.492,
          w = Math.max(W * 1.18, h * 4),
          bottom = cam.horizon + H * 0.03
        const pan = W * clamp(-g.heading * 0.142, -0.085, 0.085)
        c.drawImage(sprites.sky, (W - w) * 0.5 + pan, bottom - h * 0.9, w, h)
        const size = H * (0.29 + 0.068 * Math.min(1, g.z / g.r.meters))
        const center = W * 0.582 + pan * 1.04
        c.drawImage(
          sprites.landmark,
          center - (size * 320) / 460,
          bottom - size,
          (size * 640) / 460,
          size
        )
        const fog = c.createLinearGradient(0, bottom - 0.08 * H, 0, bottom + 0.024 * H)
        fog.addColorStop(0, g.r.hue + '00')
        fog.addColorStop(1, g.r.hue + '4a')
        c.fillStyle = fog
        c.fillRect(0, bottom - 0.08 * H, W, H * 0.11)
      }
      strip(a, b, x1, x2, y1, y2, col) {
        this.path(
          col,
          a.x + a.s * x1,
          a.y - a.s * y1,
          b.x + b.s * x1,
          b.y - b.s * y1,
          b.x + b.s * x2,
          b.y - b.s * y2,
          a.x + a.s * x2,
          a.y - a.s * y2
        )
      }
      road(g) {
        const { c, W, H, points: P, cam } = this
        let frost = c.createLinearGradient(0, cam.horizon, 0, H)
        frost.addColorStop(
          0,
          { sunset: '#ab6359', night: '#453f6d', dusk: '#7d5576' }[g.r.place.light] || '#474665'
        )
        frost.addColorStop(0.135, '#30334f')
        frost.addColorStop(0.48, '#20223a')
        frost.addColorStop(1, '#121426')
        c.fillStyle = frost
        c.fillRect(0, cam.horizon + H * 0.029, W, H)
        for (let i = P.length - 2; i >= 0; i--) {
          const a = P[i],
            b = P[i + 1]
          if (a.y > H + 500 && b.y > H + 4) continue
          if (b.y > a.y + 0.1) continue
          if (a.d > 138) continue
          if (a.d < 68 && a.i % 2 === 0) {
            c.fillStyle = '#00061c0d'
            c.fillRect(0, b.y, W, a.y - b.y + 0.3)
          }
          for (const sign of [-1, 1]) {
            const mark = (x, w, col) =>
              this.strip(a, b, sign * (x - w * 0.5), sign * (x + w * 0.5), 0, 0, col)
            if (a.d > (this.simple ? 31 : 53)) {
              mark(6.025, 0.16, '#ecbb8b')
              if (a.i % 5 < 2) mark(1.94, 0.142, '#d6deee')
              continue
            }
            mark(6.58, 0.77, '#100d21')
            mark(6.025, 0.16, '#ffbe60')
            mark(5.78, 0.08, '#ffeed1')
            if (Math.abs(a.i % 5) < 2) {
              mark(1.94, 0.142, '#d6deee')
              mark(1.94, 0.32, '#d1e6ff18')
            }
            if (!this.simple && a.d < 33) {
              mark(4.63, 0.38, '#01072220')
              mark(2.99, 0.32, '#01061b20')
              mark(0.87, 0.31, '#01051a24')
              mark(5.58, 0.1, '#a0beff1a')
              if (a.i % 8 === 1) mark(6.47, 0.51, '#ffffff4a')
            }
          }
        }
        // Wet pavement. Light pools grow and move past at the position of each lamp.
        c.save()
        const floor = cam.horizon + H * 0.037
        c.beginPath()
        c.rect(0, floor, W, H - floor)
        c.clip()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < P.length; i++) {
          const p = P[i]
          if (p.d < 4 || p.d > (this.simple ? 48 : 100)) continue
          if (p.i % 6 === 0)
            for (const sign of [-1, 1]) {
              const x = p.x + p.s * sign * (4.4 + noise(p.i + sign) * 1.7)
              const col =
                (p.i % 12 === 0) === (sign === 1)
                  ? g.r.hue
                  : g.r.place.light === 'sunset'
                    ? '#e68431'
                    : g.n === 1
                      ? '#847bff'
                      : '#fc3689'
              this.glow(x, p.y, p.s * 4, p.s * 5, col, 0.21)
              this.glow(x, p.y, p.s * 0.41, p.s * 4, col, 0.15)
            }
        }
        const px = W / 2 + (g.x - cam.lateral) * cam.unit
        this.glow(px, cam.foot - cam.unit * 1.8, cam.unit * 8, cam.unit * 3, '#a3ebff', 0.26)
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = 0.115
        for (let y = floor + ((g.z * 1.25) % 256) - 256; y < H; y += 256)
          if (!this.simple) for (let x = 0; x < W; x += 768) c.drawImage(sprites.grain, x, y, 768, 256)
        c.restore()
      }
      block(p, side, g) {
        const c = this.c,
          q = p.s,
          id = Math.floor(noise(p.i + 7 * side) * 12)
        if (g.r.place.index === 2) {
          const h = 23 + noise(p.i + 57) * 24,
            w = h * 0.39
          const x = p.x + side * q * (12 + w * 0.5 + noise(p.i) * 6)
          if (x + w * q * 0.53 < 0 || x - w * q * 0.53 > this.W || p.d > 246) return
          c.globalAlpha = clamp((258 - p.d) / 108, 0.06, 1)
          c.drawImage(sprites['block' + (id % 6)], x - w * q * 0.5, p.y - q * (h - 0.18), w * q, h * q)
          c.globalAlpha = 1
        } else if (sprites.tree0) {
          const h = (g.r.place.theme === 'old' ? 4 : 8) + noise(p.i * 3) * 5,
            w = 0.73 * h,
            x = p.x + q * side * (9 + w * 0.22)
          if (x + w * q * 0.5 < 0 || x - w * q * 0.5 > this.W) return
          c.drawImage(sprites['tree' + (id % 3)], x - w * q * 0.5, p.y - q * (h - 0.3), w * q, h * q)
        }
      }
      lamp(p, dir, n) {
        const q = p.s,
          x = p.x + q * dir * 7.1,
          y = p.y - q * 0.8
        if (x + q * 4 < 0 || x - q * 4 > this.W) return
        const l = x - dir * q * 2.29,
          b = y - 6.48 * q,
          co = n === 2 ? '#ffae7a' : '#9ee9ff'
        this.line('#11142b', q * 0.137, x, y, x, b + q * 0.9, x - dir * q * 0.51, b + q * 0.18, l, b)
        this.line(
          '#8998d7',
          q * 0.027,
          x - dir * q * 0.06,
          y,
          x - dir * q * 0.06,
          b + q * 0.86,
          x - dir * q * 0.55,
          b + q * 0.22,
          l,
          b
        )
        this.line(co, q * 0.146, l, b, l + q * dir * 1.2, b + 0.11 * q)
        this.glow(l + dir * q * 0.51, b, q * 4.5, q * 2.1, co, 0.55)
        this.line('#fff', q * 0.065, l, b, l + q * dir * 1.16, b + 0.11 * q)
      }
      bridge(a, b) {
        const s = 50,
          ra = ((a.i % s) + s) % s,
          rb = ra + 1
        for (const d of [-1, 1]) {
          const x = a.x + d * 7.8 * a.s,
            z = b.x + d * 7.8 * b.s
          const ya = a.y - a.s * (3.7 + 17 * ((ra - 25) / 25) ** 2),
            yb = b.y - b.s * (3.7 + 17 * ((rb - 25) / 25) ** 2)
          this.line('#599eff', a.s * 0.118, x, ya, z, yb)
          if (ra % 2 === 0) this.line('#7794db', a.s * 0.04, x, ya, x, a.y - a.s)
          if (!ra) {
            this.line('#344878', a.s * 0.93, x, a.y, x, a.y - a.s * 23)
            this.line('#36dfff', a.s * 0.1, x, a.y, x, a.y - a.s * 23)
            this.line('#5477ac', a.s * 0.69, x, a.y - a.s * 17, a.x, a.y - a.s * 17)
            this.line('#43669c', a.s * 0.48, x, a.y - a.s * 20, a.x, a.y - a.s * 17)
            this.glow(x, a.y - a.s * 23, a.s * 2, a.s * 2, '#fe185a')
          }
        }
      }
      banner(p, g, idx) {
        const { c } = this,
          q = p.s,
          gate = idx > 0
        if (q < 2.6 || p.d < 3) return
        c.save()
        c.translate(p.x, p.y)
        c.scale(q, q)
        for (let sign of [-1, 1]) {
          c.fillStyle = '#232942'
          c.fillRect(sign * 7 - 0.23, -7.25, 0.46, 7.25)
          c.fillStyle = gate ? '#d7ff31' : '#88aada'
          c.fillRect(sign * 6.77 - 0.047, -7.2, 0.094, 7)
        }
        c.fillStyle = '#0a1326'
        c.fillRect(-7.24, -7.24, 14.48, 2.12)
        c.fillStyle = gate ? '#d7ff31' : '#009572'
        c.fillRect(-6.95, -7.1, 13.9, 1.76)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        if (gate) {
          c.fillStyle = '#111725'
          for (let j = 0; j < 4; j++)
            for (let k = 0; k < 5; k++)
              if ((j + k) % 2 === 0) {
                for (let d of [-1, 1])
                  c.fillRect((d == 1 ? 4.75 : -6.95) + k * 0.44, -7.1 + j * 0.44, 0.45, 0.45)
              }
          c.font = 'bold 1.28px Race, sans-serif'
          c.fillText(idx === 3 ? 'FINISH' : 'CHECKPOINT  0' + idx, 0, -6.22)
        } else {
          c.fillStyle = 'white'
          c.font = 'bold .79px UI,sans-serif'
          c.fillText(g.r.jp + '   ' + g.r.name.toUpperCase() + '   ↑', 0, -6.2, 13.4)
        }
        c.restore()
      }
      world(g) {
        const { points: P, c, W, H } = this,
          segment = g.r.meters / 6
        const lightStep = 11 + (g.r.place.index % 6)
        for (let i = P.length - 2; i >= 0; i--) {
          let p = P[i],
            b = P[i + 1],
            q = p.s
          if (p.d < 2.2) continue
          if (g.r.place.theme === 'bay' && p.d < 122) this.bridge(p, b)
          else
            for (const d of [-1, 1]) {
              if (
                p.d < 86 &&
                (p.i + (d < 0 ? 3 : 0)) %
                  (g.r.place.theme === 'mountain' ? 5 : g.r.place.theme === 'old' ? 13 : 9) ===
                  0
              )
                this.block(p, d, g)
            }
          if (p.d < 108 && p.i % lightStep === 0) this.lamp(p, 1, g.r.place.index % 3)
          if (p.d < 108 && p.i % lightStep === 6) this.lamp(p, -1, g.r.place.index % 3)
          const bin = Math.round(p.i / segment)
          if (g.r.mode !== 2 && bin > 0 && bin <= 3 && Math.round(bin * segment) === p.i)
            this.banner(p, g, bin)
          else if (p.i % 200 === 117 && Math.abs(bin * segment - p.i) > 22) this.banner(p, g, 0)
          for (const d of [-1, 1]) {
            if (
              (p.x + q * d * 6.8 < -24 && b.x + b.s * d * 6.8 < -24) ||
              (p.x + q * d * 6.8 > W + 24 && b.x + b.s * d * 6.8 > W + 24)
            )
              continue
            const strip = (u, v, color) => this.strip(p, b, d * 6.84, d * 6.84, u, v, color)
            strip(0, 0.94, p.i % 8 === 0 ? '#30324b' : '#282b40')
            if (p.d > (this.simple ? 36 : 75)) {
              if (p.d < 112) strip(0.76, 0.91, g.r.hue)
              continue
            }
            strip(0.1, 0.17, p.i % 4 === 0 ? '#ff5262' : '#12172e')
            strip(0.68, 0.75, '#9faadc')
            strip(0.81, 0.923, p.i % 5 === 0 ? '#faffff' : g.r.hue)
            strip(1.25, 1.32, '#8392b5')
            if (p.i % 2 === 0)
              this.line(
                '#6677a2',
                0.09 * q,
                p.x + q * d * 6.84,
                p.y - q * 0.91,
                p.x + q * d * 6.84,
                p.y - q * 1.32
              )
            if (p.i % 5 === 0) {
              this.glow(p.x + q * d * 6.84, p.y - q * 0.85, q * 1.54, q * 1.26, g.r.hue, 0.84)
              if (curve(p.z, g.n, g.r) * d < -0.00125) {
                const x = p.x + q * d * 6.81,
                  y = p.y - q * 1.6
                c.fillStyle = '#171929'
                c.fillRect(x - q * 0.52, y - q * 0.56, q * 1.04, q * 1.12)
                this.line(
                  '#ffcf40',
                  q * 0.165,
                  x + q * d * 0.26,
                  y - q * 0.42,
                  x - d * q * 0.22,
                  y,
                  x + d * q * 0.26,
                  y + q * 0.42
                )
              }
            }
          }
          for (const a of p.cars) {
            const x = a.x,
              y = a.y,
              s = a.s
            if (x < -s * 1.5 || x > W + s * 1.5 || y > H + s * 2) continue
            if (a.car.ghost) {
              if (a.car.z - g.z < 1) continue
              this.glow(x, y, s * 4, s * 2, '#00e9fe', 0.65)
              c.save()
              c.fillStyle = '#70faff'
              c.font = 'bold ' + clamp(s * 0.5, 12, 18) + 'px UI'
              c.textAlign = 'center'
              c.fillText('RIVAL', x, y - 2.12 * s - 4)
              c.restore()
              c.globalAlpha = 0.48
              c.drawImage(sprites.other1, x - 1.73 * s, y - 1.93 * s, 3.46 * s, 2.26 * s)
              c.globalAlpha = 1
              continue
            }
            this.glow(x, y, s * 3.92, s * 1.02, '#02020c')
            for (const d of [-1, 1])
              this.glow(x + s * d * 0.61, y + s * 0.18, s * 0.72, s * 1.46, '#ff1836', 0.42)
            const w = s * 3.46
            c.drawImage(sprites['other' + a.car.sprite], x - w * 0.5, y - w * 0.557, w, w * 0.654)
            for (const d of [-1, 1])
              this.glow(x + s * d * 0.58, y - s * 0.7, s * 1.31, s * 0.52, '#ff101f', 0.62)
          }
        }
      }
      player(g) {
        const { c, cam, W, H } = this,
          S = cam.unit * (1 - 0.07 * this.glass)
        const t = this.t,
          x = W / 2 + (g.x - cam.lateral) * S,
          y = cam.foot
        const gap = g.car.ref ? 6 : 3,
          dir = g.angle < 0 ? -1 : 1,
          ang = Math.min(24, gap * Math.round(Math.abs(g.angle) / gap)),
          w = S * 3.92
        const back = -sin(ang * 0.017453) * 2.13
        c.save()
        c.translate(x, y)
        if (!g.steady) c.rotate(-g.angle * 0.0015)
        c.scale(dir, 1)
        this.glow(0, 0, S * 5, S * 1.15, '#020316')
        c.fillStyle = '#060716b0'
        c.beginPath()
        c.ellipse(0, -S * 0.19, S * 1.13, S * 0.31, 0, 0, Math.PI * 2)
        c.fill()
        this.glow(back, -0.01 * S, S * 4, S * 0.89, g.boost ? '#00eaff' : '#556dff', 0.72)
        c.globalCompositeOperation = 'lighter'
        for (let d of [-1, 1]) {
          const pos = back + d * 0.646
          this.glow(pos * S, S * 0.48, S * 0.89, S * 2.33, '#ff0726', g.brake ? 0.85 : 0.49)
          this.glow(pos * S, S * 0.34, S * 0.3, S * 1.53, '#fa0a21', 0.39)
        }
        c.globalCompositeOperation = 'source-over'
        c.translate(0, ((sin(t * 48) + sin(t * 17)) * 0.0021 * S * g.speed) / 62)
        if (g.invul > 0 && Math.floor(t * 14) % 2) c.globalAlpha = 0.61
        c.drawImage(sprites[g.car.id + ang], -w * 0.5, -w * 0.59, w, w * 0.654)
        c.globalAlpha = 1
        c.globalCompositeOperation = 'lighter'
        for (let d of [-1, 1]) {
          const z = (back + d * 0.63) * S
          this.glow(z, -S * 0.69, S * 1.15, S * 0.53, '#ff101e', g.brake ? 0.84 : 0.33)
          if (g.boost || g.brake) {
            this.glow(z, -S * 0.69, S * 1.95, S * 0.079, '#ff0e24', 0.57)
          }
          if (g.boost) {
            const f = (back + d * 0.68) * S,
              sz = S * (0.61 + 0.29 * sin(t * 53 + d))
            this.glow(f, -S * 0.07, S * 0.76, S * 0.77, '#00adff')
            this.path(
              '#229affcc',
              f - S * 0.105,
              -S * 0.114,
              f + S * 0.1,
              -S * 0.114,
              f + d * S * 0.055,
              sz
            )
            this.path('#e3ffff', f - S * 0.064, -S * 0.114, f + S * 0.06, -S * 0.114, f, sz * 0.45)
            this.glow(f, sz * 0.52, S * 0.55, S * 1.64, '#00aaff', 0.63)
          }
        }
        c.restore()
        if (!g.steady && g.shake > 0.04) {
          for (let k = 0; k < 22; k++) {
            const side = Math.sign(g.x) || 1,
              dx = x + S * (Math.abs(g.x) > 4.3 ? side : 0) + S * (noise(t + k) - 0.5) * 1.19
            const dy = y + S * (noise(t + k * 91) - 0.38)
            this.line('#ffd37c', 1.5, dx, dy, dx + side * 11, dy + g.shake * S * 0.35)
          }
        }
        if (g.boost) {
          for (let i = 1; i <= 36; i++) {
            const r = ((noise(i + 1) + t * 1.51) % 1) * 0.6 + 0.36
            let a = (i * 3.14) / 17
            const x0 = W * cos(a),
              y0 = H * sin(a)
            this.line(
              '#a3eaff50',
              0.7 + r * 1.3,
              W * 0.5 + x0 * r,
              H * 0.43 + y0 * r,
              W * 0.5 + x0 * r * 1.15,
              H * 0.43 + y0 * r * 1.15
            )
          }
        }
      }
      draw(g, dt) {
        const { c, W, H } = this
        this.t += dt
        this.glass += ((g.boost ? 1 : 0) - this.glass) * Math.min(1, dt * 6)
        this.project(g)
        c.save()
        if (!g.steady && g.shake)
          c.translate(
            g.shake * W * (Math.random() - 0.5) * 0.023,
            g.shake * H * (Math.random() - 0.5) * 0.031
          )
        this.sky(g)
        this.road(g)
        this.world(g)
        this.player(g)
        c.restore()
        const vignette = c.createRadialGradient(
          W * 0.5,
          H * 0.51,
          H * 0.21,
          W * 0.5,
          H * 0.46,
          Math.max(W * 0.66, H * 0.72)
        )
        vignette.addColorStop(0, '#02041100')
        vignette.addColorStop(1, g.boost ? '#056fc582' : '#01021096')
        c.fillStyle = vignette
        c.fillRect(0, 0, W, H)
        if (g.r.wet) {
          const f = this.t * 1.68
          c.beginPath()
          c.lineWidth = Math.max(0.7, H / 875)
          c.strokeStyle = '#caeaff60'
          for (let i = 0; i < 114; i++) {
            const l = H * (0.016 + noise(i * 5) * 0.039),
              x = (noise(i) * W + W - ((f * W * 0.15) % W)) % W,
              y = ((noise(i + 114) + f * (0.72 + noise(i) * 0.36)) % 1) * H
            c.moveTo(x, y)
            c.lineTo(x - l * 0.34, y + l)
          }
          c.stroke()
        }
        if (!g.steady && g.flash) {
          c.fillStyle = 'rgba(255,49,78,' + g.flash * 0.34 + ')'
          c.fillRect(0, 0, W, H)
        }
      }
    }
    return { loadArt, View }
  }

  // =============================================================================
  // 05    Paris opening sequence
  // =============================================================================

  function makeIntro() {
    // Short, interruptible Paris opening. Project the street furniture in camera space.
    function introRide(canvas, button, isHome) {
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) return
      const load = (name) => loadPicture(asset('assets/' + name + '.webp'))
      let version = 0
      const fade = document.createElement('canvas')
      fade.width = fade.height = 96
      const f = fade.getContext('2d'),
        b = f.createRadialGradient(48, 48, 0, 48, 48, 48)
      b.addColorStop(0, '#fffde7')
      b.addColorStop(0.14, '#ffd570bc')
      b.addColorStop(0.42, '#ff7f205a')
      b.addColorStop(1, '#ff630000')
      f.fillStyle = b
      f.fillRect(0, 0, 96, 96)
      async function play() {
        const seq = ++version
        let sky, tower, car, grain
        try {
          ;[sky, tower, car, grain] = await Promise.all(
            ['world/0', 'landmarks/0', 'opening', 'grain'].map(load)
          )
        } catch {
          return
        }
        if (seq !== version || !isHome()) return
        const a = canvas.parentNode,
          k = Math.min(1.6, Math.sqrt(740000 / (a.clientHeight * a.clientWidth)))
        const W = (canvas.width = Math.round(a.clientWidth * k)),
          H = (canvas.height = Math.round(a.clientHeight * k))
        const floor = H * 0.49,
          road = ctx.createLinearGradient(0, floor, 0, H)
        road.addColorStop(0, '#775244')
        road.addColorStop(0.09, '#27283a')
        road.addColorStop(0.6, '#181c2d')
        road.addColorStop(1, '#0a1120')
        const begin = performance.now()
        function frame(now) {
          if (seq !== version) return
          const t = (now - begin) / 1000
          if (!isHome() || t >= 4.3 || document.hidden) {
            canvas.hidden = true
            canvas.width = 1
            canvas.height = 1
            return
          }
          canvas.hidden = false
          canvas.style.opacity = Math.min(1, t * 6, (4.3 - t) * 1.8)
          const travel = 19 * t + 3 * t * t,
            center = W * (0.68 - 0.018 * Math.cos(t * 0.87)),
            lens = H * 0.93
          const sw = Math.max(W * 1.3, H * 2.25)
          ctx.drawImage(sky, Math.min(0, center - sw * 0.57), -0.02 * H, sw, H * 0.571)
          ctx.fillStyle = road
          ctx.fillRect(0, floor, W, H)
          ctx.save()
          ctx.beginPath()
          ctx.rect(0, floor, W, H - floor)
          ctx.clip()
          ctx.globalAlpha = 0.21
          for (let y = floor + ((travel * 9) % 256) - 256; y < H; y += 256)
            for (let x = 0; x < W; x += 768) ctx.drawImage(grain, x, y, 768, 256)
          ctx.restore()
          const z = 108 - travel
          for (let i = 55; i >= 0; i--) {
            const d = 4.5 * i - (travel % 4.5)
            if (d < 1) continue
            const q = lens / d,
              y = floor + q * 2.15
            if (z > 2 && d <= z && d + 4.5 > z) {
              const h = (H * 51) / z
              ctx.drawImage(
                tower,
                center - (h * 320) / 460,
                floor + (lens * 2.15) / z - h,
                (h * 640) / 460,
                h
              )
            }
            for (const dir of [-1, 1]) {
              const u = lens / (d + 4.5)
              const x = center + dir * 6.6 * q
              if ((i + Math.floor(travel / 4.5)) % 2 === 0) {
                const a = lens / (d + 1.7)
                ctx.strokeStyle = '#f4e6c0cc'
                ctx.lineWidth = Math.max(0.5, q * 0.12)
                ctx.beginPath()
                ctx.moveTo(center + dir * q * 2.33, y)
                ctx.lineTo(center + dir * a * 2.33, floor + a * 2.15)
                ctx.stroke()
              }
              ctx.strokeStyle = '#ffb064'
              ctx.lineWidth = Math.max(0.6, q * 0.09)
              ctx.beginPath()
              ctx.moveTo(x, y)
              ctx.lineTo(center + dir * 6.6 * u, floor + u * 2.15)
              ctx.stroke()
              if ((i + Math.floor(travel / 4.5)) % 3 !== 0 || x > W + q || x < -q) continue
              const light = y - 5.8 * q
              ctx.fillStyle = '#191623'
              ctx.fillRect(x - 0.079 * q, light, 0.158 * q, 5.8 * q)
              ctx.fillStyle = '#fff5cf'
              ctx.fillRect(x - 0.2 * q, light - 0.22 * q, q * 0.4, q * 0.47)
              ctx.drawImage(fade, x - 2.7 * q, light - 2.7 * q, 5.4 * q, 5.4 * q)
              ctx.globalAlpha = 0.5
              ctx.drawImage(fade, x - 0.94 * q, y - 1.5 * q, 1.88 * q, q * 7.6)
              ctx.globalAlpha = 1
            }
          }
          const w = H * (0.76 + 0.135 * Math.cos(t * 1.1)),
            cx = center + H * 0.038 * Math.sin(t * 1.2),
            cy = H * (0.87 + 0.018 * Math.cos(t * 1.1))
          ctx.fillStyle = '#030512bb'
          ctx.beginPath()
          ctx.ellipse(cx, cy, w * 0.37, w * 0.059, 0, 0, 2 * Math.PI)
          ctx.fill()
          for (const side of [-1, 1]) {
            const l = cx + w * side * 0.18,
              red = ctx.createRadialGradient(l, cy, 0, l, cy, w * 0.148)
            red.addColorStop(0, '#ff2407ee')
            red.addColorStop(1, '#ed0b0b00')
            ctx.save()
            ctx.translate(l, cy)
            ctx.scale(0.62, 2.5)
            ctx.translate(-l, -cy)
            ctx.fillStyle = red
            ctx.fillRect(l - w * 0.15, cy - w * 0.15, w * 0.3, w * 0.3)
            ctx.restore()
          }
          ctx.drawImage(car, cx - w * 0.5, cy - w * 0.588, w, w * 0.654)
          requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      }
      button.onclick = play
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play()
    }
    return { introRide }
  }

  // =============================================================================
  // 06    Interactive 3D garage
  // =============================================================================

  function makeGarage() {
    // Turntable geometry comes from the same Blender models as the track sprites.
    const $ = (id) => document.getElementById(id)
    const twoPi = Math.PI * 2,
      limit = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
    const horizontal = (a, b) => ($('app').classList.contains('rotated') ? b : a)
    const vertex = `
attribute vec3 pos,norm,paint;
attribute vec4 surface;
uniform vec3 eye,right,up;
uniform vec2 scale;
varying vec3 N,V,tint,mat;
void main(){
 vec3 p=pos*.0001-vec3(0.,0.,.74);
 float z=dot(p,eye);
 float d=1.-z*.080;
 gl_Position=vec4(scale*vec2(dot(right,p),dot(up,p)),-z*.14,d);
 N=vec3(dot(norm,right),dot(norm,up),dot(norm,eye));
 V=vec3(-dot(right,p),-dot(up,p),12.5-z);
 tint=paint;mat=surface.xyz;
}`
    const fragment = `
precision mediump float;
varying vec3 N,V,tint,mat;
float band(float x, float w, float s){return 1.-smoothstep(w,w+s,abs(x));}
void main(){
 vec3 n=normalize(N),v=normalize(V);
 if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float rough=mat.y,metal=mat.x;
 float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
 float light=.61+.29*n.y+.26*max(0.,dot(n,normalize(vec3(-.4,.7,.51))));
 vec3 color=tint*light;
 vec3 ref=vec3(.084,.106,.17)*(.65+r.y*.5);
 ref+=vec3(.62,.79,1.)*band(r.y-.55-r.x*.12,.04,.058+rough*.27);
 ref+=vec3(.9,.94,1.)*band(r.y-.82,.018,.025+rough*.06)*.55;
 ref+=vec3(1.,.56,.35)*band(r.x-.85+r.y*.14,.022,.1+rough*.2);
 ref+=vec3(.19,.6,1.)*band(r.x+.86,.055,.16);
 ref+=vec3(.61,.7,1.)*band(r.y+.26,.025,.085)*.25;
 color+=ref*(.21+.32*metal+.58*fres)*pow(1.-rough,1.4);
 color+=fres*vec3(.19,.24,.34)*(.66+n.y*.36);
 color+=tint*min(1.8,mat.z*4.);
 gl_FragColor=vec4(color,1.);
}`
    function gpu(canvas) {
      const gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true
      })
      if (!gl) return null
      const pr = gl.createProgram()
      for (const [src, kind] of [
        [vertex, gl.VERTEX_SHADER],
        [fragment, gl.FRAGMENT_SHADER]
      ]) {
        const shader = gl.createShader(kind)
        gl.shaderSource(shader, src)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
        gl.attachShader(pr, shader)
        gl.deleteShader(shader)
      }
      gl.linkProgram(pr)
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error('showroom shader')
      gl.useProgram(pr)
      const buf = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      for (const [name, size, type, normalize, offset] of [
        ['pos', 3, gl.SHORT, false, 0],
        ['norm', 3, gl.BYTE, true, 6],
        ['paint', 3, gl.UNSIGNED_BYTE, true, 9],
        ['surface', 4, gl.UNSIGNED_BYTE, true, 12]
      ]) {
        const i = gl.getAttribLocation(pr, name)
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, size, type, normalize, 16, offset)
      }
      const uniforms = ['eye', 'right', 'up', 'scale'].map((n) => gl.getUniformLocation(pr, n))
      gl.enable(gl.DEPTH_TEST)
      gl.clearColor(0, 0, 0, 0)
      let total = 0
      return {
        load(data) {
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
          total = data.byteLength / 16
        },
        draw(w, h, eye, right, up, ratio) {
          gl.viewport(0, 0, w, h)
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          gl.uniform3fv(uniforms[0], eye)
          gl.uniform3fv(uniforms[1], right)
          gl.uniform3fv(uniforms[2], up)
          gl.uniform2f(uniforms[3], (ratio * h) / w, ratio)
          gl.drawArrays(gl.TRIANGLES, 0, total)
        }
      }
    }
    // On devices without WebGL use the same geometry with a small CPU depth buffer.
    function cpu(canvas) {
      const ctx = canvas.getContext('2d')
      let bytes, short, normal, count, screen, depth, pixels
      return {
        lite: true,
        load(d) {
          bytes = new Uint8Array(d)
          normal = new Int8Array(d)
          short = new Int16Array(d)
          count = d.byteLength / 16
          screen = new Float32Array(count * 3)
        },
        draw(w, h, e, r, u, ratio) {
          if (!pixels || pixels.width !== w || pixels.height !== h) {
            pixels = ctx.createImageData(w, h)
            depth = new Float32Array(w * h)
          }
          const out = pixels.data,
            P = screen
          out.fill(0)
          depth.fill(-100)
          for (let i = 0, j = 0; i < count; i++, j += 3) {
            const x = short[8 * i] * 0.0001,
              y = short[8 * i + 1] * 0.0001,
              z = short[8 * i + 2] * 0.0001 - 0.74
            const l = x * e[0] + y * e[1] + z * e[2],
              k = (h * 0.5 * ratio) / (1 - l * 0.08)
            P[j] = w * 0.5 + (x * r[0] + y * r[1]) * k
            P[j + 1] = h * 0.5 - (x * u[0] + y * u[1] + z * u[2]) * k
            P[j + 2] = l
          }
          for (let i = 0, j = 0; i < count; i += 3, j += 9) {
            const x = P[j],
              y = P[j + 1],
              ax = P[j + 3] - x,
              ay = P[j + 4] - y,
              bx = P[j + 6] - x,
              by = P[j + 7] - y,
              D = ax * by - ay * bx
            if (Math.abs(D) < 0.06) continue
            const minX = Math.max(0, Math.ceil(x + Math.min(0, ax, bx))),
              maxX = Math.min(w - 1, Math.floor(x + Math.max(0, ax, bx)))
            const minY = Math.max(0, Math.ceil(y + Math.min(0, ay, by))),
              maxY = Math.min(h - 1, Math.floor(y + Math.max(0, ay, by)))
            const m = i * 16,
              nx = normal[m + 6] / 127,
              ny = normal[m + 7] / 127,
              nz = normal[m + 8] / 127
            const nv = nx * e[0] + ny * e[1] + nz * e[2],
              lit = (nx * u[0] + ny * u[1] + nz * u[2]) * Math.sign(nv)
            const light = 0.72 + 0.38 * lit + 0.14 * Math.abs(nv) + bytes[m + 14] * 0.008
            const shine =
              (1 - bytes[m + 13] / 255) *
              (10 +
                68 * Math.max(0, 1 - Math.abs(2 * lit * Math.abs(nv) - 0.57) * 5) +
                35 * (1 - Math.abs(nv)))
            for (let yy = minY; yy <= maxY; yy++)
              for (let xx = minX; xx <= maxX; xx++) {
                const a = ((xx - x) * by - (yy - y) * bx) / D,
                  b = (ax * (yy - y) - ay * (xx - x)) / D
                if (a < 0 || b < 0 || a + b > 1) continue
                const z = P[j + 2] + a * (P[j + 5] - P[j + 2]) + b * (P[j + 8] - P[j + 2]),
                  k = yy * w + xx
                if (depth[k] > z) continue
                depth[k] = z
                out[k * 4] = bytes[m + 9] * light + shine * 0.9
                out[k * 4 + 1] = bytes[m + 10] * light + shine
                out[k * 4 + 2] = bytes[m + 11] * light + shine * 1.16
                out[k * 4 + 3] = 255
              }
          }
          ctx.putImageData(pixels, 0, 0)
        }
      }
    }
    let renderer,
      active,
      loaded,
      controller,
      drag = null,
      last = 0,
      raf = 0,
      spin = false,
      speed = 0,
      theta = 0.7,
      pitch = 0.225
    let cache = new Map()
    const c = $('turntable'),
      area = $('orbit'),
      floor = $('platform')
    function spinning(on) {
      spin = on
      $('spin').setAttribute('aria-pressed', String(on))
      $('spin').setAttribute('aria-label', on ? 'Stop auto rotation' : 'Start auto rotation')
      $('spin').querySelector('span').textContent = on ? 'Stop' : 'Spin'
    }
    function refresh() {
      if (!active || loaded !== active.id || !renderer) return
      const w = c.clientWidth,
        h = c.clientHeight
      if (!w || !h) return
      const d = Math.min(
        devicePixelRatio || 1.2,
        renderer.lite ? 1.15 : 2,
        Math.sqrt((renderer.lite ? 145000 : 720000) / (w * h))
      )
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
        c.width = Math.round(w * d)
        c.height = Math.round(h * d)
      }
      const a = Math.sin(theta),
        b = Math.cos(theta),
        l = Math.sin(pitch),
        m = Math.cos(pitch)
      const scale = Math.min(
        0.89 / (0.83 + 2.48 * l),
        ((w / h) * 0.91) / (1.28 * Math.abs(b) + 2.57 * Math.abs(a) + 0.14)
      )
      const r = 0.5 * h * scale
      floor.style.top = h * 0.5 + r * 0.74 * m + 'px'
      floor.style.height = Math.max(14, 2.25 * r * l * (1 + Math.abs(b))) + 'px'
      floor.style.width =
        Math.min(0.97 * w, 2 * r * (1.26 * Math.abs(b) + 2.48 * Math.abs(a) + 0.18)) + 'px'
      renderer.draw(c.width, c.height, [a * m, -b * m, l], [b, a, 0], [-a * l, b * l, m], scale)
      area.setAttribute('aria-valuenow', Math.round(((((theta % twoPi) + twoPi) % twoPi) * 360) / twoPi))
    }
    function run(t) {
      raf = 0
      if (!active || document.hidden || $('hub').hidden || $('garagePage').hidden) return
      const dt = Math.max(0, Math.min(0.045, (t - last) / 1000))
      if (!drag) {
        theta += dt * (spin ? 0.61 : speed)
        speed *= Math.exp(-dt * 4.6)
      }
      last = t
      refresh()
      if (!drag && (spin || Math.abs(speed) > 0.03)) raf = requestAnimationFrame(run)
    }
    function wake() {
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(run)
      }
    }
    function stopOrbit() {
      active = null
      controller?.abort()
      drag = null
      speed = 0
      cancelAnimationFrame(raf)
      raf = 0
    }
    async function showModel(car) {
      if (active === car && loaded === car.id) return
      const was = !!active
      stopOrbit()
      active = car
      if (!was) {
        theta = 0.7
        pitch = 0.22
        spinning(!matchMedia('(prefers-reduced-motion:reduce)').matches)
      }
      $('showcar').hidden = true
      c.hidden = true
      $('rotateHint').textContent = 'Loading 3D…'
      controller = new AbortController()
      const { signal } = controller
      try {
        let data = cache.get(car.id)
        if (!data) {
          await ensureCar(car.id)
          if (signal.aborted) return
          const file = mediaBytes('assets/meshes/' + car.id + '.bin').buffer
          data =
            new Uint8Array(file)[0] === 31
              ? await new Response(
                  new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))
                ).arrayBuffer()
              : file
          if (!data.byteLength || data.byteLength % 48) throw Error('mesh format')
          if (cache.size >= 3) cache.delete(cache.keys().next().value)
          cache.set(car.id, data)
        }
        if (signal.aborted) return
        if (!renderer) renderer = gpu(c) || cpu(c)
        renderer.load(data)
        loaded = car.id
        c.hidden = false
        $('rotateHint').textContent = 'Drag to rotate'
        $('spin').hidden = $('centerCar').hidden = false
        area.hidden = false
        refresh()
        wake()
      } catch {
        if (signal.aborted) return
        loaded = ''
        c.hidden = true
        $('showcar').hidden = false
        area.hidden = $('spin').hidden = $('centerCar').hidden = true
        $('rotateHint').textContent = '3D unavailable · Swipe cars below'
      }
    }
    const position = (e) => [horizontal(e.clientX, e.clientY), horizontal(e.clientY, -e.clientX)]
    area.onpointerdown = (e) => {
      if (!active || drag) return
      e.preventDefault()
      capture(area, e)
      spinning(false)
      speed = 0
      const [x, y] = position(e)
      drag = { x, y, id: e.pointerId, time: performance.now() }
    }
    area.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const [x, y] = position(e),
        delta = (-(x - drag.x) * twoPi) / area.clientWidth,
        now = performance.now()
      theta += delta
      pitch = limit(pitch + ((y - drag.y) / area.clientHeight) * 0.9, 0.035, 0.56)
      speed = limit((delta * 1000) / Math.max(12, now - drag.time), -5, 5)
      drag.x = x
      drag.y = y
      drag.time = now
      wake()
    }
    area.onlostpointercapture =
      area.onpointerup =
      area.onpointercancel =
        (e) => {
          if (drag?.id !== e.pointerId) return
          if (performance.now() - drag.time > 90 || e.type === 'pointercancel') speed = 0
          drag = null
          wake()
        }
    area.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home'].includes(e.key)) return
      e.preventDefault()
      spinning(false)
      speed = 0
      if (e.key === 'Home') {
        theta = 0.7
        pitch = 0.22
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        theta += ((e.key === 'ArrowLeft' ? -1 : 1) * Math.PI) / 12
      else pitch = limit(pitch + (e.key === 'ArrowUp' ? 0.08 : -0.08), 0.035, 0.56)
      refresh()
    }
    $('spin').onclick = () => {
      speed = 0
      spinning(!spin)
      wake()
    }
    $('centerCar').onclick = () => {
      spinning(false)
      theta = 0.7
      pitch = 0.22
      speed = 0
      refresh()
    }
    if (typeof ResizeObserver === 'function') new ResizeObserver(refresh).observe(area)
    else window.addEventListener('resize', refresh)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && active) wake()
    })
    function swipeCatalog(row, flip) {
      let initial = null,
        guard = 0
      row.onpointerdown = (e) => {
        initial = horizontal(e.clientX, e.clientY)
        capture(e.target, e)
      }
      row.onpointerup = (e) => {
        if (initial === null) return
        const dx = horizontal(e.clientX, e.clientY) - initial
        initial = null
        if (Math.abs(dx) > 26) {
          guard = performance.now() + 250
          flip(dx < 0 ? 1 : -1)
        }
      }
      row.onpointercancel = () => {
        initial = null
      }
      if (!row.dataset.bound) {
        row.dataset.bound = 'yes'
        row.addEventListener(
          'click',
          (e) => {
            if (performance.now() < (row.block || 0)) {
              e.stopPropagation()
              e.preventDefault()
            }
          },
          true
        )
      }
      const up = row.onpointerup
      row.onpointerup = (e) => {
        up(e)
        row.block = guard
      }
    }
    return { stopOrbit, showModel, swipeCatalog }
  }

  // =============================================================================
  // 07    Menus, settings, maps and race information
  // =============================================================================

  function makeMenus() {
    const { showModel, stopOrbit, swipeCatalog } = Garage

    const { routes, course, clock } = Drive

    const { places } = World

    const { fleet, showroom, money, modes, buy, recordKey } = Career

    const { songs } = Sound

    const $ = (id) => document.getElementById(id)
    const hide = (id, b = true) => ($(id).hidden = b)
    const txt = (id, t) => {
      if ($(id).textContent !== String(t)) $(id).textContent = t
    }
    const on = (el, sel) => {
      el.classList.toggle('active', sel)
      el.setAttribute('aria-pressed', String(sel))
    }
    const pad = (n) => String(n).padStart(2, '0')
    const distance = (r) => (r.meters / 1000).toFixed(2).replace(/0$/, '') + ' km'
    function menus(p, { save, start, open, close, tune, apply, trial }) {
      const current = () => course(p.map, (p.mode ? p.freeLevel : p.levels)[p.map], p.mode)
      function cash() {
        for (const id of ['balance', 'cashValue']) txt(id, money(p.wallet))
      }
      const bestTime = (r) => p.records[recordKey(p.map, p.mode, r.level)]
      function home() {
        stopOrbit()
        cash()
        const r = current(),
          best = bestTime(r)
        txt('name', r.name + ' · ' + r.place.country)
        $('name').classList.toggle('long', r.name.length + r.place.country.length > 19)
        Array.from($('modes').children).forEach((e, i) => on(e, i === p.mode))
        txt(
          'meta',
          p.mode === 0
            ? 'LV ' + pad(r.level) + ' / 30   ·   ' + r.title + (r.wet ? '   ·   Rain' : '')
            : p.mode === 1
              ? distance(r) + '   ·   Beat the clock'
              : TUNING.rushSeconds + ' sec   ·   Overtake challenge'
        )
        txt(
          'bestTitle',
          p.mode === 2
            ? 'BEST OVERTAKES'
            : p.mode === 0
              ? 'LEVEL ' + pad(r.level) + ' BEST'
              : 'PERSONAL BEST'
        )
        txt('best', best == null ? '—' : p.mode === 2 ? best : clock(best))
        document.querySelector('.best').classList.toggle('has', best != null)
      }
      function pick(n) {
        p.map = (n + 3) % 3
        save()
        home()
      }
      Array.from($('modes').children).forEach(
        (b, i) =>
          (b.onclick = () => {
            p.mode = i
            save()
            home()
          })
      )
      function switchPage(which, title) {
        stopOrbit()
        open(which)
        txt('pageName', title)
        cash()
        for (const page of ['map', 'garage', 'settings']) hide(page + 'Page', page !== which)
        hide('hub', false)
        $('hub').scrollTop = 0
        $('close').focus({ preventScroll: true })
      }
      function stages() {
        const r = current()
        txt('mapTitle', r.name + ' · ' + r.place.country)
        txt('location', r.place.site + '  /  ' + r.place.light)
        const best = bestTime(r)
        txt('stageCount', !p.mode ? p.done[p.map] + ' / 30 cleared' : modes[p.mode])
        hide('grid', false)
        $('grid').replaceChildren()
        for (let l = 1; l <= 30; l++) {
          const b = document.createElement('button'),
            done = !p.mode && l <= p.done[p.map],
            lock = !p.mode && l > p.done[p.map] + 1
          const place = places[p.map * 30 + l - 1]
          b.title = place.city + ' · ' + place.country
          b.disabled = lock
          b.setAttribute(
            'aria-label',
            'Level ' + l + ' ' + place.city + (lock ? ' locked' : done ? ' cleared' : ' available')
          )
          b.classList.toggle('done', done)
          on(b, l === r.level)
          b.innerHTML = pad(l) + (lock ? '<svg><use href="#lock"/></svg>' : done ? '<i>✓</i>' : '')
          b.onclick = () => {
            ;(p.mode ? p.freeLevel : p.levels)[p.map] = l
            save()
            stages()
          }
          $('grid').append(b)
        }
        const title = p.mode ? r.title : 'Level ' + pad(r.level) + ' · ' + r.title
        txt('mission', title + (r.wet ? ' · Rain' : ''))
        txt('target', r.goal)
        txt(
          'pay',
          (p.mode === 2
            ? money(TUNING.passPrize) + ' per pass'
            : distance(r) +
              '  ·  +' +
              money(!p.mode && r.level <= p.done[p.map] ? Math.floor(r.reward / 3) : r.reward)) +
            (best == null ? '' : '  ·  Best ' + (p.mode === 2 ? best : clock(best)))
        )
        Array.from($('mapList').children).forEach((el, i) => {
          const spot = places[30 * i + (p.mode ? p.freeLevel : p.levels)[i] - 1]
          // A slower download must never replace the preview of a newer selection.
          el.dataset.place = String(spot.index)
          el.style.backgroundImage = 'linear-gradient(130deg,#303f60,#080e20)'
          ensurePlace(spot.index)
            .then(() => {
              if (el.dataset.place !== String(spot.index) || !el.isConnected) return
              el.style.backgroundImage =
                'linear-gradient(0deg,#010416e8,transparent 78%),url(' +
                asset('assets/landmarks/' + spot.index + '.webp') +
                '),url(' +
                asset('assets/world/' + spot.index + '.webp') +
                ')'
            })
            .catch(() => {
              /* The place name stays usable if a picture is missing. */
            })
          el.querySelector('span').textContent = 'TOUR 0' + (i + 1) + '   /   ' + spot.city
          el.querySelector('strong').textContent = spot.site
          on(el, i === p.map)
        })
      }
      function maps() {
        switchPage('map', p.mode ? modes[p.mode] + ' maps' : 'Maps & levels')
        $('mapList').replaceChildren()
        routes.forEach((r, i) => {
          const el = document.createElement('button')

          el.innerHTML =
            '<span>' +
            r.jp +
            ' &nbsp; / &nbsp; ' +
            r.terrain +
            '</span><strong>' +
            r.name +
            '</strong><i><b style="width:' +
            (p.done[i] / 30) * 100 +
            '%"></b></i>'
          el.onclick = () => {
            pick(i)
            stages()
          }
          $('mapList').append(el)
        })
        stages()
      }
      $('playLevel').onclick = start
      $('maps').onclick = $('mapPick').onclick = maps
      const cars = fleet.slice().sort((a, b) => a.cost - b.cost || Number(!!b.ref) - Number(!!a.ref))
      const pageSize = 4
      let index = 0
      function model(c) {
        index = cars.indexOf(c)
        showModel(c)
        const owned = p.owned.includes(c.id),
          selected = c.id === p.car,
          short = c.cost - p.wallet
        $('garagePage').style.setProperty('--paint', c.paint)
        const img = $('showcar')
        img.src = showroom(c)
        img.alt = c.name + ' rear view'
        txt('class', pad(index + 1) + ' / ' + cars.length + '   ·   ' + c.class)
        txt('model', c.name)
        $('model').classList.toggle('long', c.name.length > 18)
        $('performance').innerHTML = [
          ['Top speed', Math.round(c.top * 3.6) + ' km/h', c.top / 84],
          ['Nitro', Math.round(c.nitro * 3.6) + ' km/h', c.nitro / 115],
          ['Acceleration', Math.round(c.acc * 68), c.acc * 0.68],
          ['Grip', Math.round(c.grip * 72), c.grip * 0.72]
        ]
          .map(
            ([key, val, fraction]) =>
              '<div><span>' +
              key +
              '</span><i><b style="width:' +
              fraction * 100 +
              '%"></b></i><strong>' +
              val +
              '</strong></div>'
          )
          .join('')
        const btn = $('buy'),
          source = $('source')
        source.removeAttribute('href')
        if (c.ref) {
          source.href = c.ref.url
          source.textContent = 'Reference · ' + c.ref.price + '  /  ' + c.ref.note + ' · ' + c.ref.source
        } else source.textContent = 'Original KM 6769 design'
        btn.disabled = selected || (!owned && short > 0)
        txt('buy', selected ? 'Equipped' : owned ? 'Equip car' : 'Buy · ' + money(c.cost))
        txt(
          'carMsg',
          !owned && short > 0
            ? 'Earn ' + money(short) + ' more in game.'
            : 'Game dollars only · No real payments'
        )
        $('testDrive').onclick = () => {
          stopOrbit()
          trial(c)
        }
        btn.onclick = () => {
          if (!buy(p, c.id)) return
          save()
          cash()
          model(c)
          txt('carMsg', c.name + ' equipped · ' + money(p.wallet) + ' left')
        }
        const base = Math.floor(index / pageSize) * pageSize
        $('lineup').replaceChildren()
        for (const car of cars.slice(base, base + pageSize)) {
          const e = document.createElement('button')
          e.innerHTML =
            '<img src="' +
            showroom(car) +
            '" alt=""><div><strong>' +
            car.name
              .replace('Chevrolet Corvette', 'Corvette')
              .replace('Bugatti Chiron Super Sport 300+', 'Chiron 300+')
              .replace('Bugatti Veyron Super Sport', 'Veyron SS')
              .replace('BYD Yangwang', 'BYD')
              .replace('Koenigsegg Jesko', 'Jesko')
              .replace('Lamborghini ', '')
              .replace('Porsche 911 ', '911 ')
              .replace('Nissan GT-R (R35)', 'GT-R R35')
              .replace('Ford Mustang Shelby', 'Shelby') +
            '</strong><span></span></div>'
          on(e, c.id === car.id)
          e.title = car.name
          e.querySelector('span').textContent =
            car.id === p.car ? 'Equipped' : p.owned.includes(car.id) ? 'Owned' : money(car.cost)
          e.onclick = () => model(car)
          $('lineup').append(e)
        }
        swipeCatalog($('lineup'), (d) => model(cars[(index + d + cars.length) % cars.length]))
        const flip = (d) => model(cars[(base + pageSize * d + cars.length) % cars.length])
        $('prevCars').onclick = () => flip(-1)
        $('nextCars').onclick = () => flip(1)
      }
      function garage(car) {
        switchPage('garage', 'Garage')
        const focus = cars.find((c) => c.id === car?.id) || cars.find((c) => c.id === p.car)
        model(focus)
      }
      $('garage').onclick = $('funds').onclick = garage
      const rules = [
        [
          'Race controls',
          'The car accelerates automatically. Steer with the pads, turn the wheel or slide the stick. Hold Brake to slow down. Hold Nitro to boost. Close passes refill nitro faster.'
        ],
        [
          'Career · 90 levels',
          'Three tours visit 90 countries. Win to unlock the next city in a tour. Every city is open in Time Trial and Rush. Cross both lime gates for time. Traffic hits slow you down and cost time in Career. Rain reduces grip.'
        ],
        [
          'Mission types',
          'Checkpoint races need a timely finish. Overtake counts cars you pass without a hit. Top speed needs a peak speed, even for an instant. In Clean run, traffic and wall hits both count. In Rival duel, beat the blue ghost and the clock. The ghost cannot hit you.'
        ],
        [
          'Time trial & Rush',
          'Time trial awards ' +
            money(TUNING.trialPrize) +
            ' for finishing. Rush gives you ' +
            TUNING.rushSeconds +
            ' seconds to pass as many cars as possible, earning ' +
            money(TUNING.passPrize) +
            ' each. There are no checkpoints in Rush.'
        ],
        [
          'Garage',
          'A first career win pays the displayed prize. Replays pay one third, rounded down. Choose a car, then buy or equip it in Garage. Drag the car to rotate it. Swipe the row underneath to browse cars. Try any car with Test drive. Test drives do not give rewards or change your equipped car.'
        ],
        [
          'Keyboard',
          'Press Enter on the first screen to play as a guest. Press Enter again to race. Steer with A and D or the arrow keys, brake with S or Down, boost with Space, pause with P and mute with M.'
        ]
      ]
      const privacy = [
        [
          'Driver profiles',
          'Choose Create profile, enter a nickname and pick a new six-digit game PIN. To return, log in with the same name and PIN on this device. Do not reuse a PIN from another service.'
        ],
        [
          'Game links',
          'When hosted online, the Share button offers a guest link to this game. It excludes account details, progress and session information.'
        ],
        [
          'Email on this device',
          'The device email option works as a local sign-in name with a game PIN. Only a salted fingerprint of the address is saved. We do not verify the address or send it anywhere. You can also log in with your driver name.'
        ],
        [
          'Your data',
          'For device profiles, your career, settings, best times and garage are encrypted with your game PIN and stored locally. Keep your one-use backup code somewhere private to recover the driver name or change the PIN on this device. To replace the code, log out, fill in your name and PIN and select Get backup code. Guest progress disappears when you leave or reload.'
        ],
        [
          'Clearing your save',
          'Clearing browser data can delete local profiles. Keep playing with the same browser and file path.'
        ],
        ['External links', 'Car price references open external websites. The game has no ads.']
      ]
      const terms = [
        [
          'Personal play',
          'This is a single-player arcade game. The roads are original arcade courses inspired by real places. Car designs are unofficial interpretations. Speeds, handling, rivals and game prices are fictional. Linked real prices are historical listings or estimates, separate from game dollars. Play on a stationary device, never while driving.'
        ],
        [
          'Virtual currency',
          'Dollar amounts use US dollar formatting for the game. They have no cash value. Earn them by racing and spend them on virtual cars only. There is no deposit, transfer, redemption or cash prize.'
        ],
        [
          'Availability',
          'A complete local copy includes the tracks and cars. Online play and price references need a connection. No items can be traded.'
        ]
      ]
      function tab(i) {
        const box = $('options')
        box.replaceChildren()
        Array.from($('tabs').children).forEach((b, j) => on(b, i === j))
        const add = (text, buttons, field, values) => {
          const block = document.createElement('div')
          block.className = 'setting'
          block.innerHTML = '<strong>' + text + '</strong><div></div>'
          buttons.forEach((label, j) => {
            const b = document.createElement('button'),
              v = values ? values[j] : j
            b.textContent = label
            on(b, p[field] === v)
            b.onclick = () => {
              p[field] = v
              if (field === 'track' && v) p.mute = false
              save()
              apply()
              const y = box.scrollTop
              tab(i)
              box.scrollTop = y
            }
            block.lastChild.append(b)
          })
          box.append(block)
        }
        const para = (t) => {
          const el = document.createElement('p')
          el.textContent = t
          box.append(el)
        }
        if (i === 0) {
          add('Steering', ['Buttons', 'Wheel', 'Slider'], 'steering')
          para(
            [
              'Hold the left or right pad to steer.',
              'Drag the rim clockwise to turn right. Release to centre.',
              'Slide left or right for fine control. Release to centre.'
            ][p.steering]
          )
          add('Sensitivity', ['Low', 'Normal', 'High'], 'sensitivity', [0.78, 1, 1.23])
          add('Steering side', ['Left', 'Right'], 'swap', [false, true])
          add('Graphics', ['Auto', 'Smooth', 'Detailed'], 'quality')
          add('Camera shake', ['On', 'Off'], 'shake', [true, false])
          para(
            'The whole game uses landscape. Auto reduces detail when frame times rise. For older phones, try Smooth.'
          )
        } else if (i === 1) {
          add('All sound', ['On', 'Muted'], 'mute', [false, true])
          add('Music', ['Off', ...songs.slice(1)], 'track')
          para('Tap a track to preview it. Your selection plays during races.')
          for (const [field, label] of [
            ['music', 'Music volume'],
            ['effects', 'Engine & effects']
          ]) {
            const row = document.createElement('label')
            row.className = 'setting'
            row.innerHTML =
              '<strong>' +
              label +
              '</strong><input type="range" min="0" max="100" value="' +
              p[field] +
              '"><span>' +
              p[field] +
              '%</span>'
            const inp = row.querySelector('input')
            inp.oninput = () => {
              p[field] = +inp.value
              row.lastChild.textContent = p[field] + '%'
              save()
              tune(true)
            }
            inp.onchange = () => {
              tune(true, field === 'effects')
            }
            box.append(row)
          }
        } else {
          for (const [heading, detail] of [rules, privacy, terms][i - 2]) {
            const h = document.createElement('h3')
            h.textContent = heading
            box.append(h)
            para(detail)
          }
        }
        tune(i === 1)
        box.scrollTop = 0
      }
      function settings(i = 0) {
        switchPage('settings', 'Settings')
        tab(i)
      }
      Array.from($('tabs').children).forEach((b, i) => (b.onclick = () => tab(i)))
      $('settings').onclick = () => settings()
      $('how').onclick = () => settings(2)
      $('close').onclick = close
      return { home, settings, pick, maps, garage }
    }
    return { $, hide, txt, menus }
  }

  // =============================================================================
  // 08    Engine sound and music
  // =============================================================================

  function makeSound() {
    // Original 16-bar synth arrangements. Schedule on the audio clock so the
    // beat stays steady when drawing a slower frame on mobile.
    const songs = ['Off', 'Night Express', 'Bay Lights', 'Petal Drift']
    const arrangements = [
      null,
      [
        142,
        45,
        [0, -5, -2, -4],
        [12, 19, 24, 22, 19, 15, 10, 14, 12, 22, 24, 27, 26, 22, 19, 14],
        'sawtooth'
      ],
      [
        120,
        41,
        [0, 3, -2, 5],
        [19, 22, 24, 27, 31, 29, 22, 15, 19, 24, 27, 34, 31, 27, 24, 22],
        'triangle'
      ],
      [96, 47, [0, -4, -7, -2], [19, 24, 26, 31, 33, 26, 24, 19, 12, 15, 19, 21, 26, 19, 15, 14], 'sine']
    ]
    function player(p) {
      return {
        on: !p.mute,
        active: false,
        selected: 0,
        init() {
          if (!this.on) return
          try {
            if (this.ctx) {
              this.ctx.resume().catch(() => {})
              return
            }
            const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)())
            const mix = (this.mix = ctx.createGain())
            mix.gain.value = p.effects * 0.006
            mix.connect(ctx.destination)
            this.music = ctx.createGain()
            this.music.gain.value = 0
            this.music.connect(ctx.destination)
            const gas = (this.gas = ctx.createGain())
            gas.gain.value = 0
            gas.connect(mix)
            const filter = (this.filter = ctx.createBiquadFilter())
            filter.type = 'lowpass'
            filter.frequency.value = 370
            filter.Q.value = 1.1
            filter.connect(gas)
            this.voices = [1, 1.018, 2, 3.02].map((r, i) => {
              const o = ctx.createOscillator()
              o.type = i < 2 ? 'sawtooth' : 'triangle'
              o.frequency.value = 60 * r
              o.connect(filter)
              o.start()
              return { o, r }
            })
            const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
              data = buf.getChannelData(0)
            for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
            this.noise = buf
            const air = ctx.createBufferSource()
            air.buffer = buf
            air.loop = true
            const wind = (this.wind = ctx.createGain())
            wind.gain.value = 0
            const band = ctx.createBiquadFilter()
            band.type = 'bandpass'
            band.frequency.value = 1350
            band.Q.value = 0.55
            air.connect(band)
            band.connect(wind)
            wind.connect(mix)
            air.start()
          } catch {
            this.ctx = null
            this.on = false
          }
        },
        ping(
          hz = 660,
          length = 0.095,
          when = 0,
          end = hz,
          vol = 0.2,
          out = this.mix,
          type = 'triangle'
        ) {
          if (!this.ctx || !this.on) return
          const a = this.ctx,
            t = a.currentTime + when,
            v = a.createGain(),
            o = hz ? a.createOscillator() : a.createBufferSource()
          if (hz) {
            o.type = type
            o.frequency.setValueAtTime(hz, t)
            o.frequency.exponentialRampToValueAtTime(end, t + length)
          } else o.buffer = this.noise
          v.gain.setValueAtTime(0.0001, t)
          v.gain.exponentialRampToValueAtTime(vol, t + 0.009)
          v.gain.exponentialRampToValueAtTime(0.0001, t + length)
          o.connect(v)
          v.connect(out)
          o.start(t)
          o.stop(t + length + 0.02)
        },
        beat(i, t) {
          const [bpm, key, chords, notes, type] = arrangements[this.selected],
            beat = 60 / bpm
          const root = key + chords[Math.floor(i / 16) % 4],
            freq = (k) => 440 * 2 ** ((root + k - 69) / 12)
          const play = (h, l, tgt, v, voice) => this.ping(h, l, t, tgt, v, this.music, voice)
          if (i % 4 === 0 || (this.selected === 1 && i % 2 === 0)) play(155, 0.24, 42, 0.37, 'sine')
          if (i % 4 === 2) play(0, 0.095, 0, 0.085)
          if (i % 2 || this.selected === 1) play(0, 0.041, 0, i % 2 ? 0.047 : 0.018)
          let f = freq((i % 8 === 6 ? 7 : 0) - 12)
          if (i % 2 === 0 || i % 8 === 3) play(f, beat * 0.89, f, 0.22, 'triangle')
          if (!(i % 8 === 7 || (this.selected === 3 && i % 4 === 1))) {
            f = freq(notes[(i + (Math.floor(i / 64) % 2) * 3) % 16])
            play(f, beat * 0.85, f, type === 'sawtooth' ? 0.043 : 0.09, type)
            if (i % 4 === 0) play(f * 0.5, beat * 2, f * 0.5, 0.081, 'sine')
          }
        },
        sync(run) {
          if (!this.ctx) return
          const a = this.ctx,
            track = run && this.on && p.music ? p.track : 0
          this.mix.gain.setTargetAtTime(this.on ? p.effects * 0.006 : 0, a.currentTime, 0.02)
          this.music.gain.setTargetAtTime(track ? p.music * 0.005 : 0, a.currentTime, 0.035)
          if (this.selected === track) return
          clearInterval(this.handle)
          this.selected = track
          if (!track) return
          let next = a.currentTime + 0.04,
            index = 0
          const schedule = () => {
            const now = a.currentTime
            if (next < now) next = now + 0.01
            while (next < now + 0.19) {
              this.beat(index++, next - now)
              next += 30 / arrangements[track][0]
            }
          }
          schedule()
          this.handle = setInterval(schedule, 50)
        },
        play(g) {
          if (!this.ctx) return
          let run = this.on && !!g,
            t = this.ctx.currentTime
          this.gas.gain.setTargetAtTime(run ? 0.088 : 0, t, 0.06)
          this.wind.gain.setTargetAtTime(
            run ? g.speed / 1550 + (g.boost ? 0.155 : 0) + Math.abs(g.drift) * 0.002 : 0,
            t,
            0.05
          )
          if (!run) return
          let rev = 38 + Math.min(g.speed, 13) * 3.8 + g.speed * 0.77 + (g.speed % 13) * 2.4
          for (const { o, r } of this.voices) o.frequency.setTargetAtTime(rev * r, t, 0.047)
          this.filter.frequency.setTargetAtTime(200 + g.speed * 5.5 + (g.boost ? 240 : 0), t, 0.046)
        }
      }
    }
    return { songs, player }
  }

  // =============================================================================
  // 09    Guest play and local drivers
  // =============================================================================

  function makeDrivers() {
    const { entryTools } = Sharing

    const { accessPanel } = Access

    const { profile } = Career

    const { securityControls } = Security

    const { openCareer } = Profiles

    const el = (id) => document.getElementById(id)
    const visible = (id, on) => (el(id).hidden = !on)
    const message = (id, text = '') => {
      el(id).textContent = text
      visible(id, !!text)
    }
    const warn = (t) => message('saveAlert', t)
    const note = (t) => {
      el('driverNote').textContent = t
      el('driverNote').classList.toggle('error', !!t)
      if (!t) el('driverNote').textContent = el('pinHelp').textContent
    }
    function driverPicker({ p, read, storageKey, enter, leave }) {
      const form = el('driverForm'),
        name = el('handle'),
        pin = el('gamePin'),
        toggle = el('peek')
      let driver = null,
        creating = false,
        busy = false,
        lastSwitch = 0,
        legacy = false,
        dirty = false
      const email = el('localEmail')
      let emailMode = false,
        local = false,
        landing = true
      const mail = () => (emailMode ? email.value : null)
      const access = accessPanel({
        name,
        pin,
        note,
        isBusy: () => busy,
        mail,
        recovered(label) {
          localPage(false)
          select(false)
          name.value = label
        }
      })
      const entry = entryTools(access, start, () => busy)
      const security = securityControls({
        access,
        getDriver: () => driver,
        state: p,
        isBusy: () => busy
      })
      function choices() {
        local = false
        emailMode = false
        email.value = ''
        name.value = ''
        pin.value = ''
        conceal()
        visible('localPanel', false)
        visible('loginChoices', true)
        security.reset()
        el('drivers').scrollTop = 0
      }
      function localPage(useMail) {
        if (busy) return
        local = true
        emailMode = useMail
        email.value = ''
        name.value = ''
        pin.value = ''
        visible('loginChoices', false)
        visible('localPanel', true)
        let found = false
        try {
          for (let n = 0; n < localStorage.length; n++) {
            const key = localStorage.key(n)
            if (!key?.startsWith('km6769:driver:1:')) continue
            try {
              if (!useMail || JSON.parse(localStorage.getItem(key))?.mailTag) {
                found = true
                break
              }
            } catch {}
          }
        } catch {}
        select(!found)
        el('drivers').scrollTop = 0
      }
      function useMail() {
        if (busy) return
        localPage(true)
      }
      el('emailChoice').onclick = useMail
      el('namedChoice').onclick = () => localPage(false)
      el('allChoices').onclick = () => {
        if (!busy) choices()
      }
      function back() {
        if (access.close()) return true
        if (local) {
          if (!busy) choices()
          return true
        }
        return false
      }
      function conceal() {
        pin.type = 'password'
        toggle.setAttribute('aria-label', 'Show PIN')
        toggle.setAttribute('aria-pressed', 'false')
      }
      function select(make) {
        if (busy) return
        creating = make
        visible('mailField', emailMode)
        visible('nameField', !emailMode || make)
        name.required = !emailMode || make
        email.required = emailMode
        if (emailMode && !make) name.value = ''
        el('forgotPin').textContent = emailMode ? 'Forgot PIN?' : 'Forgot name or PIN?'
        el('loginTab').setAttribute('aria-pressed', String(!make))
        el('createTab').setAttribute('aria-pressed', String(make))
        el('submitLabel').textContent = make ? 'Create profile' : 'Log in'
        pin.placeholder = make ? 'Choose 6-digit game PIN' : '6-digit game PIN'
        pin.value = ''
        conceal()
        visible('localHelp', !make)
        el('pinHelp').textContent = emailMode
          ? 'Your email stays on this device. Use a new game PIN.'
          : 'Your career is saved only in this browser.'
        name.placeholder = make ? 'Choose a nickname' : 'Driver name'
        note()
        visible('legacy', legacy && make)
      }
      function choose() {
        access.close(true)
        driver = null
        lastSwitch = 0
        dirty = false
        leave()
        el('app').classList.add('choosing')
        visible('tools', false)
        visible('drivers', true)
        visible('switchDriver', false)
        visible('startpanel', false)
        warn()
        try {
          legacy = !!localStorage.getItem(storageKey)
        } catch {
          legacy = false
        }
        el('bringSave').checked = false
        select(false)
        choices()
        visible('shareChoice', !!Sharing.guestURL)
        visible('shareRace', false)
        if (landing) {
          landing = false
          if (entry.landing()) return
        }
      }
      function start(account) {
        local = false
        email.value = ''
        emailMode = false
        driver = account
        Object.assign(p, profile(driver?.current))
        pin.value = ''
        name.value = ''
        conceal()
        visible('drivers', false)
        visible('tools', true)
        visible('switchDriver', true)
        visible('startpanel', true)
        el('app').classList.remove('choosing')
        el('driverName').textContent = driver?.label || 'Guest'
        visible('shareChoice', false)
        visible('shareRace', !!Sharing.guestURL)
        el('endSession').textContent = driver ? 'Log out' : 'Leave'
        document.activeElement?.blur()
        enter()
        security.signedIn(driver)
      }
      function save() {
        const active = driver
        if (!active) return Promise.resolve()
        return active
          .save(p)
          .then(() => {
            if (driver === active) {
              dirty = false
              warn()
            }
          })
          .catch(() => {
            if (driver === active) {
              dirty = true
              warn('Could not save. Check storage and close other tabs.')
            }
          })
      }
      el('switchDriver').onclick = async () => {
        if (busy) return
        if ((!driver || dirty) && (!lastSwitch || Date.now() - lastSwitch > 4500)) {
          lastSwitch = Date.now()
          warn(
            driver
              ? 'Unsaved progress. Tap Log out again to leave.'
              : 'Guest progress will be lost. Tap Leave again to exit.'
          )
          setTimeout(() => {
            if (lastSwitch && Date.now() - lastSwitch >= 4400) warn()
          }, 4500)
          return
        }
        busy = true
        if (driver) await driver.flush()
        busy = false
        if (dirty && !lastSwitch) {
          warn('Could not save. Check storage before leaving.')
          return
        }
        choose()
      }
      toggle.onclick = () => {
        if (pin.type === 'text') return conceal()
        pin.type = 'text'
        toggle.setAttribute('aria-label', 'Hide PIN')
        toggle.setAttribute('aria-pressed', 'true')
      }
      pin.oninput = () => {
        pin.value = pin.value.replace(/[^0-9]/g, '').slice(0, 6)
        note()
      }
      name.oninput = email.oninput = () => note()
      el('loginTab').onclick = () => select(false)
      el('createTab').onclick = () => select(true)
      el('guestChoice').onclick = () => {
        if (!busy) start(null)
      }
      form.onsubmit = async (e) => {
        e.preventDefault()
        if (busy) return
        const bring = creating && legacy && el('bringSave').checked
        busy = true
        el('submitDriver').disabled = true
        el('submitLabel').textContent = 'Opening…'
        document.activeElement?.blur()
        try {
          const account = await openCareer(
            localStorage,
            name.value,
            pin.value,
            creating,
            bring ? read() : profile(),
            creating,
            mail()
          )
          if (bring) {
            try {
              localStorage.removeItem(storageKey)
            } catch {}
          }
          start(account)
          if (account.code) access.show(account, 'Backup · ')
        } catch (err) {
          note(
            err instanceof SyntaxError
              ? 'Cannot read this save. Try a new profile.'
              : err instanceof Error && err.name === 'Error'
                ? err.message
                : 'Storage unavailable. Play as guest or enable storage.'
          )
        } finally {
          busy = false
          el('submitDriver').disabled = false
          el('submitLabel').textContent = creating ? 'Create profile' : 'Log in'
        }
      }
      return { save, choose, back }
    }
    return { driverPicker }
  }

  // =============================================================================
  // 10    Recovering local saves
  // =============================================================================

  function makeAccess() {
    const { openCareer, resetDevice } = Profiles

    const el = (id) => document.getElementById(id)
    const panes = ['resetForm', 'makeBackup', 'showBackup', 'invitePanel', 'securityPanel', 'changeForm']
    function accessPanel({ name, pin, note, isBusy, mail, recovered }) {
      const modal = el('accountModal')
      let lock = false,
        origin = null
      const say = (s = '') => {
        el('accountStatus').hidden = !s
        el('accountStatus').textContent = s
      }
      function wipe() {
        for (const id of ['backupInput', 'newPin', 'repeatPin', 'changePin', 'confirmPin'])
          el(id).value = ''
        el('backupText').textContent = ''
        el('accountHelp').textContent = ''
        el('accountTitle').textContent = ''
        say()
      }
      function open(pane, title, help) {
        if (modal.hidden) origin = document.activeElement
        wipe()
        el(pane).parentElement?.scrollTo?.(0, 0)
        for (const id of panes) el(id).hidden = id !== pane
        el('accountTitle').textContent = title
        el('accountHelp').textContent = help
        el('closeAccount').hidden = pane === 'showBackup'
        modal.hidden = false
        el('home').inert = true
        el('tools').inert = true
        el(pane === 'showBackup' ? 'copyBackup' : 'closeAccount').focus?.({ preventScroll: true })
      }
      function close(force = false) {
        if (modal.hidden) return false
        if (lock || (!force && !el('showBackup').hidden)) return true
        wipe()
        modal.hidden = true
        el('home').inert = false
        el('tools').inert = false
        if (origin?.tagName === 'BUTTON') origin.focus?.({ preventScroll: true })
        origin = null
        return true
      }
      function show(account, prefix = '') {
        open(
          'showBackup',
          prefix + account.label,
          'Keep this one-use code private. It restores your name and PIN access only here. Clearing app or browser data deletes your save.'
        )
        el('backupText').textContent = account.code
        account.code = undefined
      }
      async function attempt(task, success) {
        if (lock || isBusy()) return
        lock = true
        document.activeElement?.blur()
        say('Checking…')
        try {
          success(await task())
        } catch (err) {
          say(err?.name === 'Error' ? err.message : 'Device storage unavailable. Try again.')
        } finally {
          lock = false
        }
      }
      el('closeAccount').onclick = () => close()
      el('finishBackup').onclick = () => close(true)
      el('copyBackup').onclick = async () => {
        const text = el('backupText').textContent
        try {
          await navigator.clipboard.writeText(text)
          if (el('backupText').textContent === text) say('Copied. Keep this code somewhere private.')
        } catch {
          if (el('backupText').textContent === text) say('Long press the code to select it, then copy.')
        }
      }
      el('forgotPin').onclick = () => {
        if (isBusy()) return
        pin.value = ''
        open(
          'resetForm',
          'Recover a driver',
          'Enter your backup code and choose a new game PIN. This offline game cannot send email codes.'
        )
      }
      el('getBackup').onclick = () => {
        if (isBusy()) return
        if (!(mail() ?? name.value).trim() || !/^\d{6}$/.test(pin.value)) {
          note('Enter your details and PIN, then tap Get backup code.')
          return
        }
        pin.type = 'password'
        el('peek').setAttribute('aria-pressed', 'false')
        el('peek').setAttribute('aria-label', 'Show PIN')
        open(
          'makeBackup',
          'New backup code',
          'This replaces your previous code. Your saved races, cars and PIN will stay the same.'
        )
      }
      el('confirmBackup').onclick = () =>
        attempt(
          () => openCareer(localStorage, name.value, pin.value, false, undefined, true, mail()),
          (result) => {
            pin.value = ''
            note()
            show(result, 'Backup · ')
          }
        )
      el('resetForm').onsubmit = (e) => {
        e.preventDefault()
        return attempt(
          () =>
            resetDevice(
              localStorage,
              el('backupInput').value,
              el('newPin').value,
              el('repeatPin').value
            ),
          (result) => {
            recovered(result.label)
            pin.value = ''
            note()
            show(result, 'PIN changed · ')
          }
        )
      }
      return {
        show,
        open,
        close,
        say,
        locked: (value) => {
          lock = value
        }
      }
    }
    return { accessPanel }
  }

  // =============================================================================
  // 11    Changing a driver PIN
  // =============================================================================

  function makeSecurity() {
    const el = (id) => document.getElementById(id)
    const show = (id, yes) => (el(id).hidden = !yes)
    const explain = (e) =>
      e?.name === 'Error' ? e.message : 'Cancelled or unavailable. You can still use your game PIN.'
    function securityControls({ access, getDriver, state, isBusy }) {
      let running = false,
        opened = 0
      function reset() {
        show('security', false)
      }
      function signedIn(account) {
        opened = Date.now()
        show('security', !!account)
      }
      async function attempt(fn, done) {
        if (running || isBusy()) return
        running = true
        access.locked(true)
        access.say('Please wait…')
        try {
          const result = await fn()
          access.locked(false)
          done(result)
        } catch (err) {
          access.say(explain(err))
        } finally {
          running = false
          access.locked(false)
        }
      }
      function recent() {
        if (Date.now() - opened > 5 * 60000)
          throw Error('Log out and sign in again before changing security settings.')
      }
      function settings() {
        const d = getDriver()
        if (!d) return
        const help = 'Your save stays in this browser. Keep your backup code private.'
        access.open('securityPanel', 'Driver security', help)
      }
      el('security').onclick = settings
      el('editPin').onclick = () =>
        access.open(
          'changeForm',
          'Change game PIN',
          'Choose a new six-digit PIN. You’ll get a fresh backup code.'
        )
      el('changeForm').onsubmit = (e) => {
        e.preventDefault()
        return attempt(
          async () => {
            recent()
            return getDriver().changePin(el('changePin').value, el('confirmPin').value, state)
          },
          (result) => access.show(result, 'PIN changed · ')
        )
      }
      return { reset, signedIn }
    }
    return { securityControls }
  }

  // =============================================================================
  // 12    Share this hosted game without a save or a private file path
  // =============================================================================

  function makeSharing() {
    const el = (id) => document.getElementById(id)
    const hosted =
      /^https?:$/.test(location.protocol) &&
      !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    const guestURL = hosted ? location.origin + location.pathname + '?play=guest' : ''
    function entryTools(access, enter, isBusy) {
      const reveal = (elem, show) => {
        elem.hidden = !show
      }
      function share() {
        if (isBusy()) return
        access.open(
          'invitePanel',
          'Share a race',
          'This link opens the guest race menu. It does not include your driver profile.'
        )
        el('inviteURL').value = guestURL
        reveal(el('sendInvite'), !!globalThis.navigator?.share)
      }
      el('shareChoice').onclick = el('shareRace').onclick = share
      el('copyInvite').onclick = async () => {
        try {
          await navigator.clipboard.writeText(guestURL)
          access.say('Link copied.')
        } catch {
          el('inviteURL').focus()
          el('inviteURL').select()
          access.say('Select Copy to copy the game link.')
        }
      }
      el('sendInvite').onclick = async () => {
        try {
          await navigator.share({
            title: 'KM 6769 · World Tour',
            text: 'Try the Paris race and tell me how the steering feels!',
            url: guestURL
          })
        } catch (e) {
          if (e?.name !== 'AbortError') access.say('Use Copy link to share the race.')
        }
      }
      return {
        landing() {
          if (new URLSearchParams(location.search).get('play') !== 'guest') return false
          enter(null)
          return true
        }
      }
    }
    return { guestURL, entryTools }
  }
}

// =============================================================================
// 13    Device profiles and backup codes
// =============================================================================

function makeProfiles() {
  // Backwards-compatible encrypted device profiles. Only the driver holds the backup code.
  const { profile } = Career

  const codec = new TextEncoder(),
    decode = new TextDecoder()
  const encode = (bytes) =>
    btoa(Array.from(new Uint8Array(bytes), (c) => String.fromCharCode(c)).join(''))
  const unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  const random = (n) => crypto.getRandomValues(new Uint8Array(n))
  const prefix = 'km6769:driver:1:'
  const safeName = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._-]{1,17}$/u
  const hex = (bytes) =>
    Array.from(bytes, (c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  const checkPin = (pin) => {
    if (!/^\d{6}$/.test(pin)) throw new Error('Enter a six-digit game PIN.')
  }
  const spec = (id, iv) => ({ name: 'AES-GCM', additionalData: codec.encode(id), iv })
  const wrapKey = (bytes, usage) => crypto.subtle.importKey('raw', bytes, 'AES-KW', false, [usage])
  function driverId(input) {
    const name = input.trim().normalize('NFC').replace(/ +/g, ' ')
    if (!safeName.test(name)) throw new Error('Use 2–18 letters or numbers for your name.')
    return { name, id: prefix + name.toLowerCase() }
  }
  // A device email is an optional lookup for a nickname. It never leaves the device.
  // A different salt for each profile prevents matching addresses across installations.
  function normalizeMail(value) {
    const mail = String(value).trim().normalize('NFC').toLowerCase()
    if (mail.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(mail))
      throw Error('Enter a valid email address.')
    return mail
  }
  async function mailCode(mail, salt) {
    const input = codec.encode('KM6769/local/v1/' + salt + '/' + mail)
    return encode(await crypto.subtle.digest('SHA-256', input))
  }
  async function lookup(store, mail) {
    for (let i = 0; i < store.length; i++) {
      const id = store.key(i)
      if (!id?.startsWith(prefix)) continue
      let tag
      try {
        tag = JSON.parse(store.getItem(id))?.mailTag
      } catch {
        continue
      }
      if (tag?.salt && tag.code && (await mailCode(mail, tag.salt)) === tag.code) return { id, tag }
    }
    return null
  }
  async function derive(pin, salt, canWrap) {
    const secret = await crypto.subtle.importKey('raw', codec.encode(pin), 'PBKDF2', false, [
      'deriveKey'
    ])
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      secret,
      { name: 'AES-GCM', length: 256 },
      canWrap,
      ['encrypt', 'decrypt']
    )
  }
  async function issueBackup(key) {
    const tag = hex(random(4)),
      secret = random(16)
    const wrapped = encode(
      await crypto.subtle.wrapKey('raw', key, await wrapKey(secret, 'wrapKey'), 'AES-KW')
    )
    const code = (tag + hex(secret)).match(/.{4}/g).join('-')
    secret.fill(0)
    return { code, record: { tag, wrapped } }
  }
  async function read(id, key, data) {
    const buffer = await crypto.subtle.decrypt(spec(id, unpack(data.iv)), key, unpack(data.payload))
    const value = JSON.parse(decode.decode(buffer))
    if (driverId(value.label).id !== id) throw new Error('Wrong profile')
    if ((value.mailCode || null) !== (data.mailTag?.code || null)) throw Error('Driver details changed.')
    return { label: value.label, current: profile(value.state) }
  }
  async function write(store, id, prior, key, salt, recovery, label, state, mailTag) {
    const iv = random(12)
    const payload = await crypto.subtle.encrypt(
      spec(id, iv),
      key,
      codec.encode(JSON.stringify({ label, state, mailCode: mailTag?.code }))
    )
    const value = JSON.stringify({
      salt: encode(salt),
      iv: encode(iv),
      payload: encode(payload),
      recovery,
      mailTag
    })
    if (store.getItem(id) !== prior) throw new Error('Save changed. Log in again.')
    store.setItem(id, value)
    return value
  }
  async function openCareer(store, input, pin, create, seed = profile(), issue = false, email = null) {
    const named = email === null || create ? driverId(input) : null
    checkPin(pin)
    if (!globalThis.crypto?.subtle)
      throw new Error('Update your browser or Android WebView to save. Guest play is available.')
    let match = null,
      newTag
    if (email !== null) {
      const mail = normalizeMail(email)
      match = await lookup(store, mail)
      if (create) {
        if (match) throw Error('Email already used here. Choose Log in.')
        const salt = encode(random(16))
        newTag = { salt, code: await mailCode(mail, salt) }
      } else if (!match) throw Error('No profile for this email here. Choose Create profile.')
    }
    const id = match?.id || named.id
    let prior = store.getItem(id)
    if (create && prior !== null)
      throw new Error('Name in use on this device. Log in or choose another.')
    if (!create && prior === null) throw new Error('No driver here by that name. Choose Create profile.')
    const data = prior === null ? null : JSON.parse(prior)
    let salt = data ? unpack(data.salt) : random(16)
    let key = await derive(pin, salt, true)
    const mailTag = data?.mailTag || newTag
    if (match && match.tag.code !== mailTag?.code) throw Error('Save changed. Log in again.')
    let current = profile(seed),
      label = named?.name
    if (data) {
      try {
        ;({ label, current } = await read(id, key, data))
      } catch {
        throw new Error('PIN incorrect or save damaged. Try again.')
      }
    }
    const issued = issue ? await issueBackup(key) : null
    let recovery = issued?.record || data?.recovery
    let pending = Promise.resolve()
    function enqueue(fn) {
      const result = pending.then(fn)
      pending = result.catch(() => {})
      return result
    }
    function save(state) {
      const snapshot = JSON.parse(JSON.stringify(state))
      return enqueue(async () => {
        prior = await write(store, id, prior, key, salt, recovery, label, snapshot, mailTag)
      })
    }
    if (create || issue) await save(current)
    return {
      label,
      current,
      save,
      flush: () => pending,
      code: issued?.code,
      async changePin(pin, repeat, state) {
        checkPin(pin)
        if (pin !== repeat) throw Error('The PINs do not match.')
        const nextSalt = random(16),
          nextKey = await derive(pin, nextSalt, true)
        const backup = await issueBackup(nextKey)
        await enqueue(async () => {
          prior = await write(store, id, prior, nextKey, nextSalt, backup.record, label, state, mailTag)
          key = nextKey
          salt = nextSalt
          recovery = backup.record
        })
        return { code: backup.code, label }
      }
    }
  }
  async function resetDevice(store, input, pin, repeat) {
    checkPin(pin)
    if (pin !== repeat) throw new Error('The PINs do not match.')
    const code = input.replace(/[\s-]/g, '').toUpperCase()
    const invalid = 'Backup code not recognized on this device.'
    if (!/^[0-9A-F]{40}$/.test(code)) throw new Error(invalid)
    const unlock = await wrapKey(
      Uint8Array.from(code.slice(8).match(/../g), (v) => parseInt(v, 16)),
      'unwrapKey'
    )
    for (let n = 0; n < store.length; n++) {
      const id = store.key(n)
      if (!id?.startsWith(prefix)) continue
      const prior = store.getItem(id)
      let value
      try {
        const data = JSON.parse(prior)
        if (data?.recovery?.tag !== code.slice(0, 8)) continue
        const key = await crypto.subtle.unwrapKey(
          'raw',
          unpack(data.recovery.wrapped),
          unlock,
          'AES-KW',
          'AES-GCM',
          false,
          ['decrypt']
        )
        value = await read(id, key, data)
      } catch {
        continue
      }
      const salt = random(16),
        key = await derive(pin, salt, true)
      const next = await issueBackup(key)
      await write(
        store,
        id,
        prior,
        key,
        salt,
        next.record,
        value.label,
        value.current,
        JSON.parse(prior).mailTag
      )
      return { label: value.label, code: next.code }
    }
    throw new Error(invalid)
  }
  return { driverId, openCareer, resetDevice }
}

// =============================================================================
// 14    Read local and hosted artwork with the same relative paths
// =============================================================================

// Each pack is a classic script. Loading it this way also supports file URLs,
// where a browser may refuse to fetch a binary file or import an ES module.
function loadPack(name) {
  if (seenPacks.has(name)) return Promise.resolve()
  if (pendingPacks.has(name)) return pendingPacks.get(name)
  const request = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timeout = setTimeout(() => finish(false), 30000)
    function finish(ok) {
      clearTimeout(timeout)
      script.onload = script.onerror = null
      script.remove()
      if (ok && seenPacks.has(name)) resolve()
      else reject(new Error('Could not load assets/' + name + '.js'))
    }
    script.onload = () => finish(true)
    script.onerror = () => finish(false)
    script.src = './assets/' + name + '.js'
    document.head.appendChild(script)
  }).finally(() => pendingPacks.delete(name))
  pendingPacks.set(name, request)
  return request
}
function ensurePlace(index) {
  if (index === 0) return Promise.resolve()
  return loadPack('cities-' + String(Math.floor(index / 5) + 1).padStart(2, '0'))
}
function ensureCar(id) {
  return loadPack(carPacks[id])
}
function mediaBytes(path) {
  if (!media[path]) throw new Error('Missing game asset ' + path)
  const binary = atob(media[path])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
function asset(path) {
  if (!media || !media[path]) return './' + path
  if (!assetsInUse.has(path)) {
    const type = path.endsWith('.ttf') ? 'font/ttf' : 'image/webp'
    const blob = new Blob([mediaBytes(path)], { type })
    assetsInUse.set(path, URL.createObjectURL(blob))
  }
  return assetsInUse.get(path)
}
function loadPicture(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Cannot load a picture for this track.'))
    img.src = url
  })
}

// =============================================================================
// 15    City list and car catalogue
// =============================================================================

function makeWorld() {
  const places = [
    ['Paris', 'France', 'Eiffel Tower', 'old', 'night'],
    ['Agra', 'India', 'Taj Mahal', 'old', 'sunset'],
    ['Tokyo', 'Japan', 'Tokyo Tower', 'city', 'night'],
    ['Dubai', 'UAE', 'Burj Khalifa', 'desert', 'dusk'],
    ['London', 'United Kingdom', 'Big Ben', 'old', 'dusk'],
    ['Rome', 'Italy', 'Colosseum', 'old', 'sunset'],
    ['Singapore', 'Singapore', 'Marina Bay Sands', 'bay', 'night'],
    ['Rio de Janeiro', 'Brazil', 'Corcovado', 'tropical', 'sunset'],
    ['Istanbul', 'Türkiye', 'Bosphorus Bridge', 'bay', 'dusk'],
    ['Cairo', 'Egypt', 'Giza Pyramids', 'desert', 'sunset'],
    ['Kuala Lumpur', 'Malaysia', 'Petronas Towers', 'city', 'night'],
    ['Athens', 'Greece', 'Parthenon', 'old', 'sunset'],
    ['Toronto', 'Canada', 'CN Tower', 'bay', 'dusk'],
    ['Barcelona', 'Spain', 'Sagrada Família', 'old', 'dusk'],
    ['Seoul', 'South Korea', 'N Seoul Tower', 'city', 'night'],
    ['Cusco', 'Peru', 'Andes', 'mountain', 'sunset'],
    ['Prague', 'Czechia', 'Prague Castle', 'old', 'night'],
    ['Bangkok', 'Thailand', 'Wat Arun', 'bay', 'dusk'],
    ['Lisbon', 'Portugal', 'Belém Tower', 'bay', 'sunset'],
    ['Shanghai', 'China', 'Oriental Pearl', 'city', 'night'],
    ['Marrakesh', 'Morocco', 'Koutoubia', 'desert', 'dusk'],
    ['Zermatt', 'Switzerland', 'Matterhorn', 'snow', 'dusk'],
    ['Berlin', 'Germany', 'Brandenburg Gate', 'city', 'night'],
    ['Buenos Aires', 'Argentina', 'Obelisco', 'city', 'dusk'],
    ['Brussels', 'Belgium', 'Atomium', 'old', 'sunset'],
    ['Kathmandu', 'Nepal', 'Boudhanath', 'mountain', 'sunset'],
    ['Doha', 'Qatar', 'West Bay', 'bay', 'night'],
    ['Vienna', 'Austria', 'St Stephen’s', 'old', 'night'],
    ['Stockholm', 'Sweden', 'City Hall', 'bay', 'sunset'],
    ['Sydney', 'Australia', 'Opera House', 'bay', 'night'],
    ['Cape Town', 'South Africa', 'Table Mountain', 'mountain', 'sunset'],
    ['Auckland', 'New Zealand', 'Sky Tower', 'bay', 'dusk'],
    ['Hanoi', 'Vietnam', 'Turtle Tower', 'old', 'night'],
    ['Oslo', 'Norway', 'Oslofjord', 'snow', 'dusk'],
    ['Baku', 'Azerbaijan', 'Flame Towers', 'bay', 'night'],
    ['Budapest', 'Hungary', 'Parliament', 'old', 'night'],
    ['Mexico City', 'Mexico', 'Angel of Independence', 'city', 'dusk'],
    ['Santiago', 'Chile', 'Gran Torre', 'mountain', 'sunset'],
    ['Copenhagen', 'Denmark', 'Nyhavn', 'bay', 'dusk'],
    ['Reykjavík', 'Iceland', 'Hallgrímskirkja', 'snow', 'night'],
    ['Manama', 'Bahrain', 'World Trade Center', 'bay', 'night'],
    ['Warsaw', 'Poland', 'Palace of Culture', 'city', 'dusk'],
    ['Amsterdam', 'Netherlands', 'Canal houses', 'old', 'sunset'],
    ['Colombo', 'Sri Lanka', 'Lotus Tower', 'tropical', 'night'],
    ['Manila', 'Philippines', 'Manila Bay', 'bay', 'sunset'],
    ['Tbilisi', 'Georgia', 'Narikala Fortress', 'mountain', 'dusk'],
    ['Dublin', 'Ireland', 'Samuel Beckett Bridge', 'bay', 'night'],
    ['Helsinki', 'Finland', 'Cathedral', 'snow', 'dusk'],
    ['Nairobi', 'Kenya', 'KICC', 'city', 'sunset'],
    ['Muscat', 'Oman', 'Grand Mosque', 'desert', 'night'],
    ['Quito', 'Ecuador', 'Andean peaks', 'mountain', 'sunset'],
    ['Split', 'Croatia', 'Diocletian’s Palace', 'bay', 'dusk'],
    ['Kuwait City', 'Kuwait', 'Kuwait Towers', 'bay', 'night'],
    ['Dhaka', 'Bangladesh', 'National Memorial', 'tropical', 'dusk'],
    ['Castries', 'Saint Lucia', 'Pitons', 'tropical', 'sunset'],
    ['Sofia', 'Bulgaria', 'Alexander Nevsky', 'old', 'dusk'],
    ['Amman', 'Jordan', 'Citadel', 'desert', 'sunset'],
    ['Panama City', 'Panama', 'F&F Tower', 'bay', 'night'],
    ['Havana', 'Cuba', 'Capitolio', 'old', 'sunset'],
    ['Monaco', 'Monaco', 'Port Hercule', 'bay', 'night'],
    ['New York', 'United States', 'Empire State', 'city', 'night'],
    ['Riyadh', 'Saudi Arabia', 'Kingdom Centre', 'desert', 'dusk'],
    ['Jakarta', 'Indonesia', 'Monas', 'city', 'night'],
    ['Luxembourg', 'Luxembourg', 'Adolphe Bridge', 'old', 'sunset'],
    ['San José', 'Costa Rica', 'Poás Volcano', 'tropical', 'dusk'],
    ['Vilnius', 'Lithuania', 'Gediminas Tower', 'old', 'sunset'],
    ['Tallinn', 'Estonia', 'Old Town', 'old', 'night'],
    ['Montevideo', 'Uruguay', 'Palacio Salvo', 'bay', 'dusk'],
    ['Siem Reap', 'Cambodia', 'Angkor Wat', 'tropical', 'sunset'],
    ['Karachi', 'Pakistan', 'Mazar-e-Quaid', 'city', 'night'],
    ['Valletta', 'Malta', 'Grand Harbour', 'bay', 'dusk'],
    ['Ljubljana', 'Slovenia', 'Castle Hill', 'mountain', 'sunset'],
    ['Belgrade', 'Serbia', 'Avala Tower', 'bay', 'night'],
    ['Yerevan', 'Armenia', 'Mount Ararat view', 'snow', 'dusk'],
    ['Vientiane', 'Laos', 'Patuxai', 'old', 'sunset'],
    ['Kotor', 'Montenegro', 'Bay of Kotor', 'mountain', 'dusk'],
    ['Riga', 'Latvia', 'St Peter’s', 'old', 'night'],
    ['Astana', 'Kazakhstan', 'Baiterek', 'city', 'night'],
    ['Bucharest', 'Romania', 'Palace of Parliament', 'old', 'dusk'],
    ['Samarkand', 'Uzbekistan', 'Registan', 'desert', 'sunset'],
    ['Thimphu', 'Bhutan', 'Tashichho Dzong', 'mountain', 'dusk'],
    ['Malé', 'Maldives', 'Atoll road', 'tropical', 'sunset'],
    ['Bogotá', 'Colombia', 'Monserrate', 'mountain', 'night'],
    ['Algiers', 'Algeria', 'Martyrs’ Memorial', 'bay', 'sunset'],
    ['Dakar', 'Senegal', 'Mamelles Light', 'bay', 'dusk'],
    ['Kigali', 'Rwanda', 'Convention Centre', 'mountain', 'night'],
    ['Bratislava', 'Slovakia', 'Bratislava Castle', 'old', 'sunset'],
    ['Limassol', 'Cyprus', 'Marina', 'bay', 'dusk'],
    ['San Marino', 'San Marino', 'Three Towers', 'mountain', 'dusk'],
    ['Ulaanbaatar', 'Mongolia', 'Steppe horizon', 'snow', 'night']
  ].map(([city, country, site, theme, light], index) => ({ city, country, site, theme, light, index }))
  const models = [
    {
      id: 'c0_',
      name: 'BYD Yangwang U9 Xtreme',
      class: 'Electric hypercar',
      cost: 14400,
      top: 81,
      nitro: 113,
      acc: 1.43,
      grip: 1.19,
      paint: '#ff4348',
      ref: {
        price: '>$2,900,000',
        note: '2026 report · over CNY 20M',
        source: 'CnEVPost',
        url: 'https://cnevpost.com/2026/04/30/byd-sells-2-9-million-supercar-beijing-auto-show/'
      }
    },
    {
      id: 'c1_',
      name: 'Koenigsegg Jesko Absolut',
      class: 'Hypercar',
      cost: 15000,
      top: 83,
      nitro: 114,
      acc: 1.4,
      grip: 1.24,
      paint: '#dce3e8',
      ref: {
        price: '$2,840,000',
        note: '2024 listed price',
        source: 'MotorTrend',
        url: 'https://www.motortrend.com/features/2024-koenigsegg-jesko-absolut-first-drive-review'
      }
    },
    {
      id: 'c2_',
      name: 'Bugatti Chiron Super Sport 300+',
      class: 'Hypercar',
      cost: 13900,
      top: 82,
      nitro: 111,
      acc: 1.33,
      grip: 1.15,
      paint: '#202330',
      ref: {
        price: '€3,500,000',
        note: 'Launch price before tax',
        source: 'Bugatti',
        url: 'https://newsroom.bugatti.com/en/press-releases/first-bugatti-chiron-super-sport-300-ready-for-launch'
      }
    },
    {
      id: 'c3_',
      name: 'Bugatti Tourbillon',
      class: 'Hypercar',
      cost: 14500,
      top: 81,
      nitro: 111,
      acc: 1.39,
      grip: 1.22,
      paint: '#428dfc',
      ref: {
        price: '€3,800,000',
        note: 'Starting price before tax',
        source: 'Bugatti',
        url: 'https://newsroom.bugatti.com/en/press-releases/bugatti-tourbillon-debuts-equipe-pur-sang-option'
      }
    },
    {
      id: 'c4_',
      name: 'Hennessey Venom F5',
      class: 'Hypercar',
      cost: 11800,
      top: 80,
      nitro: 108,
      acc: 1.28,
      grip: 1.19,
      paint: '#e4f222',
      ref: {
        price: '$2,100,000',
        note: '2021 production coupe',
        source: 'Motor1',
        url: 'https://www.motor1.com/news/520882/hennessey-venom-f5-customer-car/'
      }
    },
    {
      id: 'c5_',
      name: 'SSC Tuatara',
      class: 'Hypercar',
      cost: 10600,
      top: 80,
      nitro: 109,
      acc: 1.29,
      grip: 1.12,
      paint: '#a5afbc',
      ref: {
        price: '$1,900,000',
        note: 'Reported base price',
        source: 'Motor1',
        url: 'https://www.motor1.com/features/753802/ssc-tuatara-hypercar-first-drive-review/'
      }
    },
    {
      id: 'c6_',
      name: 'Rimac Nevera R',
      class: 'Electric hypercar',
      cost: 11200,
      top: 77,
      nitro: 105,
      acc: 1.45,
      grip: 1.29,
      paint: '#00bfb1',
      ref: {
        price: '$2,500,000',
        note: '2025 launch estimate',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/news/a61888112/2025-rimac-nevera-r-revealed/'
      }
    },
    {
      id: 'c7_',
      name: 'Aston Martin Valkyrie',
      class: 'Hypercar',
      cost: 11900,
      top: 77,
      nitro: 106,
      acc: 1.32,
      grip: 1.36,
      paint: '#1f705f',
      ref: {
        price: '$3,500,000',
        note: '2022 European coupe estimate',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a43138679/2022-aston-martin-valkyrie-drive/'
      }
    },
    {
      id: 'c8_',
      name: 'Mercedes-AMG ONE',
      class: 'Hypercar',
      cost: 10800,
      top: 76,
      nitro: 104,
      acc: 1.35,
      grip: 1.38,
      paint: '#bcc6cb',
      ref: {
        price: '$2,700,000',
        note: 'Reported price estimate',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/news/a33645630/mercedes-amg-one-final-testing-video/'
      }
    },
    {
      id: 'c9_',
      name: 'Pagani Utopia',
      class: 'Hypercar',
      cost: 9500,
      top: 75,
      nitro: 104,
      acc: 1.25,
      grip: 1.31,
      paint: '#f4c88d',
      ref: {
        price: '$2,500,000',
        note: '2024 coupe base estimate',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a63305211/2024-pagani-utopia-drive/'
      }
    },
    {
      id: 'c10_',
      name: 'Ferrari SF90 XX Stradale',
      class: 'Hypercar',
      cost: 7400,
      top: 74,
      nitro: 101,
      acc: 1.3,
      grip: 1.34,
      paint: '#fe2d14',
      ref: {
        price: '$890,000',
        note: '2024 coupe price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a45807218/2024-ferrari-sf90-xx-stradale-drive/'
      }
    },
    {
      id: 'c11_',
      name: 'Ferrari 296 GTB',
      class: 'Sports coupe',
      cost: 2900,
      top: 69,
      nitro: 95,
      acc: 1.18,
      grip: 1.22,
      paint: '#f91b0a',
      ref: {
        price: '$322,986',
        note: '2022 base price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a39342571/2022-ferrari-296gtb-drive/'
      }
    },
    {
      id: 'c12_',
      name: 'Lamborghini Revuelto',
      class: 'Sports coupe',
      cost: 5100,
      top: 73,
      nitro: 99,
      acc: 1.22,
      grip: 1.21,
      paint: '#ff6904',
      ref: {
        price: '$608,358',
        note: '2024 base price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a45415399/2024-lamborghini-revuelto-drive/'
      }
    },
    {
      id: 'c13_',
      name: 'Lamborghini Temerario',
      class: 'Sports coupe',
      cost: 3750,
      top: 71,
      nitro: 97,
      acc: 1.25,
      grip: 1.23,
      paint: '#b5f20e',
      ref: {
        price: '$387,649',
        note: '2026 coupe MSRP',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/lamborghini/temerario/specs/2026/lamborghini_temerario_lamborghini-temerario_2026'
      }
    },
    {
      id: 'c14_',
      name: 'McLaren 750S',
      class: 'Sports coupe',
      cost: 3100,
      top: 70,
      nitro: 96,
      acc: 1.23,
      grip: 1.28,
      paint: '#ff8210',
      ref: {
        price: '$332,740',
        note: '2024 coupe base price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a45840245/2024-mclaren-750s-drive/'
      }
    },
    {
      id: 'c15_',
      name: 'McLaren Speedtail',
      class: 'Hypercar',
      cost: 9100,
      top: 78,
      nitro: 109,
      acc: 1.21,
      grip: 1.19,
      paint: '#96c0cf',
      ref: {
        price: '$2,240,000',
        note: '2018 launch estimate · £1.75M',
        source: 'Road & Track',
        url: 'https://www.roadandtrack.com/new-cars/future-cars/a24231797/mclaren-speedtail-bp23-reveal-photos-specs-price/'
      }
    },
    {
      id: 'c16_',
      name: 'Porsche 911 GT3 RS',
      class: 'Sports coupe',
      cost: 2200,
      top: 66,
      nitro: 93,
      acc: 1.12,
      grip: 1.36,
      paint: '#f1eff1',
      ref: {
        price: '$223,800',
        note: '2023 US base MSRP',
        source: 'Porsche USA',
        url: 'https://newsroom.porsche.com/en_US/2022/products/porsche-911-gt3-rs-world-premiere-29439.html'
      }
    },
    {
      id: 'c17_',
      name: 'Porsche 911 Turbo S',
      class: 'Sports coupe',
      cost: 2450,
      top: 69,
      nitro: 94,
      acc: 1.21,
      grip: 1.26,
      paint: '#48536c',
      ref: {
        price: '$270,300',
        note: '2026 US coupe MSRP',
        source: 'Porsche USA',
        url: 'https://newsroom.porsche.com/en_US/2025/products/new-porsche-911-turbo-s-celebrates-world-premiere-in-munich.html'
      }
    },
    {
      id: 'c18_',
      name: 'Chevrolet Corvette Z06',
      class: 'Sports coupe',
      cost: 1100,
      top: 67,
      nitro: 91,
      acc: 1.14,
      grip: 1.12,
      paint: '#ffcd12',
      ref: {
        price: '$106,395',
        note: '2023 US 1LZ coupe',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/news/a40627322/2023-chevy-corvette-z06-price/'
      }
    },
    {
      id: 'c19_',
      name: 'Chevrolet Corvette ZR1',
      class: 'Sports coupe',
      cost: 1850,
      top: 71,
      nitro: 96,
      acc: 1.19,
      grip: 1.13,
      paint: '#387ef6',
      ref: {
        price: '$174,995',
        note: '2025 US 1LZ incl. freight',
        source: 'Chevrolet',
        url: 'https://news.chevrolet.com/newsroom.detail.html/Pages/news/us/en/2025/jan/0109-zr1.html'
      }
    },
    {
      id: 'c20_',
      name: 'Maserati MC20',
      class: 'Sports coupe',
      cost: 2050,
      top: 68,
      nitro: 95,
      acc: 1.15,
      grip: 1.17,
      paint: '#e1e7ee',
      ref: {
        price: '$215,995',
        note: '2022 US base price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/comparison-test/a39574054/2022-maserati-mc20-vs-2021-porsche-911-turbo-s-lightweight-compared/'
      }
    },
    {
      id: 'c21_',
      name: 'McLaren F1',
      class: 'Heritage',
      cost: 6200,
      top: 75,
      nitro: 102,
      acc: 1.15,
      grip: 1.18,
      paint: '#d2d5dc',
      ref: {
        price: '$815,000',
        note: '1994 reported sticker',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a15142653/mclaren-f1-supercar-road-test-review/'
      }
    },
    {
      id: 'c22_',
      name: 'Ferrari F40',
      class: 'Heritage',
      cost: 3300,
      top: 70,
      nitro: 98,
      acc: 1.1,
      grip: 1.1,
      paint: '#f3160b',
      ref: {
        price: '$399,150',
        note: '1991 US sticker',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a32983963/tested-1991-ferrari-f40/'
      }
    },
    {
      id: 'c23_',
      name: 'Ferrari LaFerrari',
      class: 'Hypercar',
      cost: 8100,
      top: 76,
      nitro: 103,
      acc: 1.31,
      grip: 1.29,
      paint: '#ff2718',
      ref: {
        price: '$1,420,112',
        note: '2014 US coupe MSRP',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/ferrari/laferrari/specs/2014/ferrari_laferrari_2014'
      }
    },
    {
      id: 'c24_',
      name: 'Porsche 918 Spyder',
      class: 'Sports coupe',
      cost: 6300,
      top: 72,
      nitro: 99,
      acc: 1.27,
      grip: 1.33,
      paint: '#93a09f',
      ref: {
        price: '$847,975',
        note: '2015 US base price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/reviews/a15111832/2015-porsche-918-spyder-first-drive-review/'
      }
    },
    {
      id: 'c25_',
      name: 'McLaren P1',
      class: 'Hypercar',
      cost: 7300,
      top: 74,
      nitro: 102,
      acc: 1.3,
      grip: 1.25,
      paint: '#ed8208',
      ref: {
        price: '$1,150,000',
        note: '2014 US base price',
        source: 'Road & Track',
        url: 'https://www.roadandtrack.com/new-cars/road-tests/reviews/a7432/2014-mclaren-p1-chris-harris/'
      }
    },
    {
      id: 'c26_',
      name: 'Bugatti Veyron Super Sport',
      class: 'Heritage',
      cost: 10400,
      top: 79,
      nitro: 105,
      acc: 1.26,
      grip: 1.14,
      paint: '#254188',
      ref: {
        price: '$2,700,000',
        note: '2011 USD estimate · €1.89M list',
        source: 'Road & Track',
        url: 'https://www.roadandtrack.com/new-cars/road-tests/reviews/a17644/2011-bugatti-veyron-164-super-sport-2/'
      }
    },
    {
      id: 'c27_',
      name: 'Nissan GT-R (R35)',
      class: 'Sports coupe',
      cost: 900,
      top: 66,
      nitro: 90,
      acc: 1.15,
      grip: 1.2,
      paint: '#677684',
      ref: {
        price: '$121,090',
        note: '2024 US Premium MSRP',
        source: 'Nissan USA',
        url: 'https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-pricing'
      }
    },
    {
      id: 'c28_',
      name: 'Toyota GR Supra',
      class: 'Sports coupe',
      cost: 0,
      top: 63,
      nitro: 87,
      acc: 1.04,
      grip: 1.04,
      paint: '#f6ce1c',
      ref: {
        price: '$49,990',
        note: '2020 US launch MSRP',
        source: 'Toyota USA',
        url: 'https://pressroom.toyota.com/supra-is-back-with-starting-msrp-of-49-thousand-990-dollars/'
      }
    },
    {
      id: 'c29_',
      name: 'Ford Mustang Shelby GT500',
      class: 'Sports coupe',
      cost: 650,
      top: 66,
      nitro: 91,
      acc: 1.1,
      grip: 1.03,
      paint: '#2053c8',
      ref: {
        price: '$73,995',
        note: '2020 US starting price',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/news/a28221315/2020-ford-mustang-shelby-gt500-price/'
      }
    },
    {
      id: 'c30_',
      name: 'Rolls-Royce Phantom',
      class: 'Grand saloon',
      cost: 4200,
      top: 64,
      nitro: 90,
      acc: 1.08,
      grip: 1.09,
      paint: '#430f23',
      ref: {
        price: '$493,000',
        note: '2024 US sedan MSRP',
        source: 'Car and Driver',
        url: 'https://www.caranddriver.com/rolls-royce/phantom/specs/2024/rolls-royce_phantom_rolls-royce-phantom_2024'
      }
    }
  ]
  return { places, models }
}

// =============================================================================
// 16    Screen layout and appearance
// =============================================================================

function mountInterface() {
  const layout = `
<svg class="defs" xmlns="http://www.w3.org/2000/svg"><defs>
<symbol id="speaker" viewBox="0 0 24 24"><path d="M11 4 5.8 8H2v8h3.8l5.2 4zM15 8q4 4 0 8M18 4q8 8 0 16"/></symbol>
<symbol id="quiet" viewBox="0 0 24 24"><path d="M11 4 5.8 8H2v8h3.8l5.2 4zM16 9l6 6M22 9l-6 6"/></symbol>
<symbol id="expand" viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></symbol>
<symbol id="shrink" viewBox="0 0 24 24"><path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/></symbol>
<symbol id="pad" viewBox="0 0 24 24"><path d="M9 6h6c4-1 5 1 6 5l1 5c.4 4-2.1 4.9-4.4 2.7L15 16H9l-2.6 2.7C4 21 1.3 20 2 16l1-5q1-6 6-5ZM6 11h4M8 9v4M15 12h.1M18 10h.1"/></symbol>
<symbol id="watch" viewBox="0 0 24 24"><circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 0v3m6 3 2-2m-8 8 3-4"/></symbol>
<symbol id="pin" viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></symbol>
<symbol id="flag" viewBox="0 0 24 24"><path d="M3 22 6 2M6 3h16l-2 12H4"/><path stroke="none" fill="currentColor" d="M6 3h4l-.7 4h4l.7-4h4l-.7 4h4l-.7 4h-4l.7-4h-4l-.7 4h4l-.7 4h-4l.7-4h-4l-.7 4H4l.7-4h4l.6-4h-4z"/></symbol>
<symbol id="bolt" viewBox="0 0 24 24"><path fill="currentColor" d="M14 2 4 14h7l-1 8 10-12h-7z"/></symbol>
<symbol id="x" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></symbol>
<symbol id="pause" viewBox="0 0 24 24"><path stroke-width="4" d="M8 5v14m8-14v14"/></symbol>
<symbol id="prev" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></symbol>
<symbol id="next" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></symbol>
<symbol id="brakes" viewBox="0 0 24 24"><path d="M5 5q-6 7 0 14M19 5q6 7 0 14M12 9v3m0 3v.2"/><circle cx="12" cy="12" r="7"/></symbol>
<symbol id="gearIcon" viewBox="0 0 24 24"><path d="m10 2-.7 2.4-2 .9-2.5-.9L2.5 8 4 10v4l-1.5 2 2.3 3.6 2.5-.9 2 .9L10 22h4l.7-2.4 2-.9 2.5.9 2.3-3.6-1.5-2v-4l1.5-2-2.3-3.6-2.5.9-2-.9L14 2z"/><circle cx="12" cy="12" r="3.3"/></symbol>
<symbol id="carIcon" viewBox="0 0 24 24"><path d="M2 16v-4l2-2 2-5h12l2 5 2 2v5H2zm2-6h16M4 17v2h2v-2m12 0v2h2v-2M5 14h2m10 0h2"/></symbol>
<symbol id="mapIcon" viewBox="0 0 24 24"><path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zm7-3v17m6-14v17"/></symbol>
<symbol id="shareIcon" viewBox="0 0 24 24"><circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m7.6 10.6 7.8-4.2M7.6 13.4l7.8 4.2"/></symbol>
<symbol id="cloudIcon" viewBox="0 0 24 24"><path d="M6 19a5 5 0 0 1-.8-9.94A7.1 7.1 0 0 1 19 10a4.52 4.52 0 0 1-1 9Z"/><path d="M9 12.5l2 2 4-4"/></symbol>
<symbol id="mailIcon" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/></symbol>
<symbol id="personIcon" viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 1 1 16 0v2"/></symbol>
<symbol id="lock" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0110 0v3"/></symbol>
<symbol id="wheelIcon" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" stroke-width="9"/><circle cx="50" cy="50" r="10" stroke-width="5"/><path d="M7 46Q28 39 41 48M93 46Q72 39 59 48M49 63V90" stroke-width="8"/><path stroke="#d7ff31" d="M43 6H57" stroke-width="8"/></symbol>
<symbol id="dollar" viewBox="0 0 24 24"><rect x="1" y="5" width="22" height="14" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M5 12h.1M19 12h.1"/></symbol>
</defs></svg>
<main id="app" class="choosing">
<canvas id="track" aria-label="World tour racing track" hidden></canvas>
<section id="home">
<div class="art"></div><canvas id="movie" hidden></canvas><div class="shade"></div>
<div class="badge"><img src="${asset('assets/mark.svg')}" alt=""> WORLD TOUR <span></span> 90 STAGES</div>
<div class="brand"><h1><button id="replayIntro" aria-label="KM 6769 · Replay Paris intro"><img alt="KM 6769" src="${asset('assets/logo.svg')}"></button></h1></div>
<button id="shareChoice" type="button" aria-haspopup="dialog"><svg aria-hidden="true"><use href="#shareIcon"/></svg>Share</button>
<div id="drivers" aria-label="Driver login">
 <div id="loginChoices" role="group" aria-labelledby="loginTitle">
  <h2 id="loginTitle">Choose how to play</h2>
  <button class="provider" type="button" id="guestChoice" aria-keyshortcuts="Enter"><svg aria-hidden="true"><use href="#pad"/></svg><span>Play as guest</span><kbd class="enterKey" aria-hidden="true">Enter ↵</kbd></button>
  <button class="provider" id="emailChoice" type="button" aria-describedby="mailStatus">
   <svg aria-hidden="true"><use href="#mailIcon"/></svg><span>Continue with email</span><small id="mailStatus">This device</small>
  </button>
  <div id="otherChoices">
  <button type="button" id="namedChoice"><svg aria-hidden="true"><use href="#personIcon"/></svg>Driver name &amp; PIN</button>
  </div>
 </div>
 <div id="localPanel" hidden>
 <div class="accessTabs" role="group" aria-label="Driver profile">
  <button id="loginTab" type="button" aria-pressed="true">Log in</button>
  <button id="createTab" type="button" aria-pressed="false">Create profile</button>

 </div>
 <form id="driverForm" autocomplete="off" novalidate>
  <label class="accessField" id="mailField" hidden>
   <svg aria-hidden="true"><use href="#mailIcon"/></svg>
   <input id="localEmail" type="email" aria-label="Email address on this device" placeholder="Email address" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" autocorrect="off" enterkeyhint="next" maxlength="254">
  </label>
  <label class="accessField" id="nameField">
   <svg aria-hidden="true"><use href="#personIcon"/></svg>
   <input id="handle" aria-label="Driver name" placeholder="Driver name" maxlength="18" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" required>
  </label>
  <div class="accessField">
   <label for="gamePin"><svg><use href="#lock"/></svg></label>
   <input type="password" inputmode="numeric" id="gamePin" aria-label="Game PIN" placeholder="6-digit game PIN" maxlength="6" autocomplete="off" enterkeyhint="go" required>
   <button type="button" id="peek" aria-label="Show PIN" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M1.8 12C7 2 17 2 22.2 12 17 22 7 22 1.8 12Z"/><circle cx="12" cy="12" r="3.2"/><path class="strike" d="M3 3l18 18"/></svg></button>
  </div>
  <label id="legacy" hidden><input type="checkbox" id="bringSave"> Import previous device save</label>
  <div id="pinHelp" hidden></div>
  <div id="driverNote" role="status" aria-live="polite">Saved on this device. Guest runs are temporary.</div>
  <div class="loginActions">
   <button type="submit" id="submitDriver"><svg><use href="#flag"/></svg><span id="submitLabel">Log in</span></button>
   <button type="button" id="allChoices">All options</button>
  </div>
 </form>
 <div class="accountLinks" id="localHelp"><button id="forgotPin">Forgot name or PIN?</button><button id="getBackup">Get backup code</button></div>
 </div>
</div>
<div id="driverBar"><button id="switchDriver" hidden><svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 1 1 16 0v2"/></svg><span id="driverName"></span><span id="endSession">Log out</span></button>
<button type="button" id="security" hidden><svg><use href="#lock"/></svg>Security</button>
<button type="button" id="shareRace" aria-label="Share game" title="Share game" aria-haspopup="dialog" hidden><svg aria-hidden="true"><use href="#shareIcon"/></svg></button></div>
<div id="startpanel" hidden>
 <div class="modes" id="modes" role="group" aria-label="Game mode"><button>Career</button><button>Time trial</button><button>Rush</button></div>
 <button id="mapPick" aria-label="Select map and level"><div class="route" aria-live="polite">
  <div class="mapName"><strong id="name">Paris</strong><svg><use href="#mapIcon"/></svg></div>
  <span class="meta" id="meta"></span>
 </div></button>
 <button class="go" id="start" aria-keyshortcuts="Enter"><svg><use href="#flag"/></svg><span id="goText">Start race</span><kbd class="enterKey" aria-hidden="true">Enter ↵</kbd><em></em></button>
 <div id="shortcuts">
 <button id="maps"><svg><use href="#mapIcon"/></svg>Maps</button>
 <button id="garage"><svg><use href="#carIcon"/></svg>Garage</button>
 <button id="how"><svg><use href="#pad"/></svg>Rules</button>
 </div>
</div>
<div id="saveAlert" hidden role="alert"></div>
<div class="best"><svg><use href="#watch"/></svg><div><span id="bestTitle">PERSONAL BEST</span><strong id="best">--:--.--</strong></div></div>
</section>
<section id="race" hidden>
 <div class="topfade"></div>
 <div class="hudLeft"><div id="routeName"></div><div id="raceLandmark"></div><div class="stat"><span id="trip">0.00</span> / <span id="total"></span><span id="units"> KM</span></div><div id="objective"></div></div>
 <div id="timerbox"><span>TIME LEFT</span><b id="timer">29.00</b></div>
 <div class="meter" id="meter"><div id="progress"></div><i></i><i></i><b id="rival" hidden></b><svg><use href="#flag"/></svg></div>
 <div id="notice" role="status"></div>
 <div class="readings">
  <div class="speed"><strong id="speed">0</strong><div><b id="gear">1</b>KM/H</div></div>
  <div class="nitro"><svg><use href="#bolt"/></svg><span>NITRO</span><div><b id="fuel"></b></div></div>
 </div>
 <div class="touch" id="controls">
 <div id="steerArea"><button data-key="left" aria-label="Steer left"><svg><use href="#prev"/></svg></button><button data-key="right" aria-label="Steer right"><svg><use href="#next"/></svg></button>
 <button id="wheel" hidden aria-label="Drag to steer"><svg><use href="#wheelIcon"/></svg></button>
 <button id="stick" hidden aria-label="Slide to steer"><i></i></button></div>
 <div><button data-key="brake"><svg><use href="#brakes"/></svg>Brake</button><button data-key="boost"><svg><use href="#bolt"/></svg>Nitro</button></div>
 </div>
 <div class="keys"><kbd>A</kbd><kbd>D</kbd> Steer <kbd>S</kbd> Brake <kbd>Space</kbd> Nitro</div>
 <div id="launch" hidden><div id="count"></div><div id="hint">Auto acceleration · Pass the green gates for extra time</div></div>
</section>
<nav id="tools" hidden>
 <button id="funds" class="cash" aria-label="Garage and game balance"><svg><use href="#dollar"/></svg><span id="balance">$0</span></button>
 <button id="settings" aria-label="Settings"><svg><use href="#gearIcon"/></svg></button>
 <button id="sound" aria-label="Mute sound"><svg><use href="#speaker"/></svg></button>
 <button id="full" aria-label="Full screen"><svg><use href="#expand"/></svg></button>
 <button id="stop" aria-label="Pause race" hidden><svg><use href="#pause"/></svg></button>
</nav>
<section id="hub" hidden aria-label="Pit menu">
 <div class="hubtop"><h2 id="pageName"></h2><div class="cash"><svg><use href="#dollar"/></svg><span id="cashValue">$0</span></div><button id="close" aria-label="Close menu"><svg><use href="#x"/></svg></button></div>
 <div id="mapPage" hidden>
  <div id="mapList"></div>
  <div id="stageArea">
   <div id="stageHead"><div><strong id="mapTitle"></strong><span id="location"></span></div><span id="stageCount"></span></div>
   <div id="grid" aria-label="Choose level"></div>
   <div id="brief"><div><b id="mission"></b><p id="target"></p><span id="pay"></span></div>
   <button class="go" id="playLevel">Start race</button></div>
  </div>
 </div>
 <div id="garagePage" hidden>
  <div id="display">
   <div id="halo"></div><div id="platform"></div>
   <img id="showcar" alt="" draggable="false"><canvas id="turntable" hidden></canvas>
   <div id="orbit" role="slider" aria-label="Rotate car" aria-valuemin="0" aria-valuemax="360" aria-valuenow="38" tabindex="0"></div>
   <div id="rotation"><button id="spin" aria-label="Start auto rotation"><svg viewBox="0 0 24 24"><path d="M4 6v6h6M4 12a8 8 0 1 1 2 6"/></svg><span>Spin</span></button><span id="rotateHint">Drag to rotate</span><button id="centerCar" aria-label="Reset view">Reset</button></div>
  </div>
  <div id="specs"><div class="kicker" id="class"></div><h2 id="model"></h2><div id="performance"></div><a id="source" rel="noopener noreferrer" target="_blank"></a>
   <div class="purchase"><button id="buy" class="go"></button><button id="testDrive">Test drive</button></div><div id="carMsg" role="status"></div></div>
  <div id="catalog"><button id="prevCars" aria-label="Previous cars"><svg><use href="#prev"/></svg></button><div id="lineup"></div><button id="nextCars" aria-label="Next cars"><svg><use href="#next"/></svg></button></div>
 </div>
 <div id="settingsPage" hidden>
  <div id="tabs"><button>Driving</button><button>Audio</button><button>Rules</button><button>Privacy</button><button>Terms</button></div>
  <div id="options" tabindex="0"></div>
 </div>
</section>
<div id="overlay" hidden>
 <section id="panel" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
  <div class="line"></div>
  <div id="eyebrow"></div><h2 id="dialogTitle"></h2>
  <div id="details"></div>
  <button class="go" id="primary"></button>
  <button class="secondary" id="secondary" hidden></button>
  <div class="extras"><button class="subtle" id="more">Settings</button><button class="subtle" id="back">Main menu</button></div>
 </section>
</div>
<div id="accountModal" role="dialog" aria-modal="true" aria-labelledby="accountTitle" hidden>
 <div class="accountCard">
  <div class="accountHeading"><h2 id="accountTitle">Device profile</h2><button type="button" aria-label="Close" id="closeAccount">×</button></div>
  <p id="accountHelp"></p>
  <form id="resetForm" autocomplete="off" novalidate hidden>
   <input id="backupInput" aria-label="Backup code" placeholder="Paste backup code" spellcheck="false" maxlength="66" autocapitalize="characters" autocomplete="off">
   <div class="twoInputs">
    <input id="newPin" type="password" inputmode="numeric" autocomplete="off" aria-label="New six-digit PIN" placeholder="New 6-digit PIN" maxlength="6">
    <input id="repeatPin" type="password" inputmode="numeric" autocomplete="off" aria-label="Repeat PIN" placeholder="Repeat PIN" maxlength="6">
   </div>
   <button class="accountGold" id="resetSubmit" type="submit">Reset PIN</button>
  </form>
  <div id="makeBackup" hidden>
   <button class="accountGold" id="confirmBackup">Generate code</button>
  </div>
  <div id="showBackup" hidden>
   <output id="backupText" dir="ltr"></output>
   <div class="twoInputs"><button id="copyBackup">Copy code</button><button class="accountGold" id="finishBackup">Done</button></div>
  </div>
  <div id="invitePanel" hidden>
   <input id="inviteURL" aria-label="Guest game link" readonly>
   <button type="button" id="sendInvite" class="accountGold">Share link</button>
   <button type="button" id="copyInvite">Copy link</button>
  </div>
  <div id="securityPanel" hidden>
   <button type="button" id="editPin">Change game PIN</button>
  </div>
  <form id="changeForm" novalidate hidden>
   <div class="twoInputs">
    <input id="changePin" type="password" inputmode="numeric" autocomplete="off" aria-label="New six-digit PIN" placeholder="New 6-digit PIN" maxlength="6">
    <input id="confirmPin" type="password" inputmode="numeric" autocomplete="off" aria-label="Confirm new PIN" placeholder="Repeat PIN" maxlength="6">
   </div>
   <button type="submit" class="accountGold">Save new PIN</button>
  </form>
  <p role="status" aria-live="polite" id="accountStatus" hidden></p>
 </div>
</div>
</main>
`
  const style = document.createElement('style')
  style.textContent = `
@font-face {
  font-family: Race;
  src: url(${asset('assets/race.ttf')});
  font-weight: 700;
  font-display: swap;
}
@font-face {
  font-family: UI;
  src: url(${asset('assets/bold.ttf')});
  font-weight: 700;
  font-display: swap;
}
@font-face {
  font-family: UI;
  src: url(${asset('assets/normal.ttf')});
  font-weight: 400;
  font-display: swap;
}
:root {
  --lime: #d7ff31;
  --ice: #55e7ff;
  --m: clamp(20px, 4.6vw, 92px);
  --sy: max(3.7vh, env(safe-area-inset-top), 18px);
  color-scheme: dark;
}
* {
  box-sizing: border-box;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
body,
html {
  padding: 0;
  margin: 0;
  background: #040819;
  color: #fff;
  font:
    16px UI,
    Arial,
    sans-serif;
  overflow: hidden;
  overscroll-behavior: none;
}
main,
section,
#track,
.shade,
.art,
#overlay,
#launch,
#race {
  position: absolute;
  inset: 0;
}
main {
  position: fixed;
  overflow: hidden;
  touch-action: none;
}
[hidden] {
  display: none !important;
}
button {
  background: none;
  border: 0;
  color: inherit;
  font: inherit;
  padding: 0;
  cursor: pointer;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
button:focus-visible {
  outline: 3px solid white;
  outline-offset: 3px;
}
button svg {
  pointer-events: none;
}
svg {
  width: 1.5em;
  height: 1.5em;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.defs {
  position: fixed;
  height: 0;
  width: 0;
}
.art {
  background: url(${asset('assets/paris.webp')}) 59% center / cover no-repeat;
  animation: fade 0.5s ease-out;
}
.shade {
  background:
    linear-gradient(90deg, #020718e8 0%, #03081bba 15%, #050a2000 52%),
    linear-gradient(0deg, #03061bc9 0%, transparent 33%, transparent 90%, #02041445);
}
.badge,
.best,
#tools,
.instructions,
.meta,
.choose,
.dots,
.nitro,
.speed,
.keys,
.keys kbd,
.touch,
.touch > div {
  display: flex;
  align-items: center;
}
.badge {
  position: absolute;
  top: var(--sy);
  left: var(--m);
  height: 44px;
  gap: 12px;
  font-size: clamp(12px, 1.15cqw, 16px);
  font-weight: 700;
  letter-spacing: 0.18em;
  white-space: nowrap;
}
.badge i {
  height: 22px;
  width: 22px;
  border-radius: 50%;
  background: linear-gradient(
    to bottom,
    #ff3558 50%,
    transparent 51% 55%,
    #ff3558 56% 68%,
    transparent 69% 74%,
    #ff3558 75% 83%,
    transparent 84% 89%,
    #ff3558 90%
  );
}
.badge span {
  height: 14px;
  width: 1px;
  background: #ccd6f68c;
}
#tools {
  position: absolute;
  right: max(var(--m), env(safe-area-inset-right));
  top: var(--sy);
  gap: 12px;
}
#tools button,
.choose button {
  width: 46px;
  height: 46px;
  border: 1px solid #d6edff4d;
  border-radius: 50%;
  background: #0a12237d;
  transition: background 0.12s;
  backdrop-filter: blur(8px);
}
#tools svg {
  width: 21px;
  height: 21px;
}
#home {
  --x: max(6.4cqw, env(safe-area-inset-left));
  --size: min(33cqw, 57cqh, 580px);
  --bw: min(27.7cqw, 43cqh, 435px);
  --mid: 47%;
}
.brand {
  position: absolute;
  left: calc(var(--x) - 1cqw);
  bottom: calc(100% - var(--mid));
  width: var(--size);
  filter: drop-shadow(0 10px 24px #0102106b);
}
.brand h1 {
  margin: 0;
}
.brand img {
  display: block;
  width: 100%;
}
#startpanel {
  position: absolute;
  left: var(--x);
  top: calc(var(--mid) + 5.8cqh);
  width: var(--bw);
}
.choose {
  justify-content: space-between;
  gap: 5px;
}
.choose button {
  width: 40px;
  height: 40px;
  flex: none;
  background: #0d16294d;
  border-color: #bac4dc63;
}
.choose svg {
  width: 19px;
  height: 19px;
}
.route {
  text-align: center;
  white-space: nowrap;
}
.route strong {
  display: block;
  font: 700 clamp(22px, min(2.24cqw, 3.65cqh), 36px) / 1 Race;
  letter-spacing: 0.035em;
  text-transform: uppercase;
  transform: skew(-8deg);
}
.meta {
  justify-content: center;
  gap: 10px;
  text-transform: uppercase;
  color: #d7dbec;
  font-size: clamp(12px, min(0.99cqw, 1.62cqh), 15px);
  letter-spacing: 0.105em;
  margin-top: 8px;
}
.meta i {
  width: 3px;
  height: 3px;
  background: #ccd6ed;
  border-radius: 50%;
}
.dots {
  justify-content: center;
  gap: 6px;
  margin: 1.8cqh auto 3.5cqh;
}
.dots b {
  width: 19px;
  height: 3px;
  transform: skewX(-25deg);
  background: #dddeef57;
}
.dots b.on {
  background: var(--lime);
}
.go,
.secondary {
  width: 100%;
  height: clamp(56px, 8.4cqh, 82px);
  background: var(--lime);
  color: #071016;
  gap: 14px;
  text-transform: uppercase;
  font: 700 clamp(24px, min(2.42cqw, 4.1cqh), 40px) Race;
  letter-spacing: 0.024em;
  transform: skew(-11deg);
  border-radius: 4px;
  box-shadow: 0 6px 32px #baff2721;
  transition:
    filter 0.15s,
    scale 0.15s;
  position: relative;
}
.go svg {
  height: 0.93em;
  width: 0.93em;
  stroke-width: 2;
}
.go em,
.go em:before {
  position: absolute;
  content: '';
  right: 9px;
  top: 0;
  height: 100%;
  background: #0410262b;
  width: 6px;
}
.go em:before {
  right: 10px;
  opacity: 0.56;
}
.instructions {
  gap: 10px;
  color: #ecf1ff;
  font-size: clamp(14px, 1.25cqw, 17px);
  font-weight: 700;
  margin: 1.56cqh auto 0;
  height: 44px;
}
.best {
  position: absolute;
  bottom: max(4.5cqh, env(safe-area-inset-bottom));
  right: var(--m);
  gap: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #dbe1fb;
  font-size: 12px;
  text-shadow: 0 2px 7px #030412;
}
.best svg {
  font-size: 23px;
  stroke-width: 1.65;
  align-self: center;
  color: var(--lime);
}
.best strong {
  display: block;
  color: white;
  font: 700 28px/1 Race;
  letter-spacing: 0.04em;
  transform: skew(-8deg);
  margin-top: 5px;
}
@media (hover: hover) {
  button.go:hover {
    filter: brightness(1.1);
    scale: 1.035;
  }
  #tools button:hover,
  .choose button:hover {
    background: #ffffff40;
  }
  .instructions:hover,
  .subtle:hover {
    color: var(--lime);
  }
}
button:active {
  filter: brightness(0.79);
}
#track {
  width: 100%;
  height: 100%;
}
#race {
  font-weight: 700;
  text-shadow: 0 2px 7px #01020a;
}
.topfade {
  position: absolute;
  inset: 0;
  background: linear-gradient(#030719bb, transparent 23%, transparent 70%, #0207198c);
}
.hudLeft,
#timerbox,
.meter,
.speed,
.nitro,
.keys,
.touch,
#notice {
  position: absolute;
}
.hudLeft {
  left: var(--m);
  top: var(--sy);
  text-transform: uppercase;
}
#routeName {
  font: 700 clamp(24px, 2.5cqw, 40px) / 1 Race;
  letter-spacing: 0.025em;
  transform: skew(-9deg);
}
.stat {
  font-size: 14px;
  letter-spacing: 0.07em;
  color: #dce4ff;
  margin-top: 7px;
}
#trip {
  color: var(--lime);
}
#timerbox {
  top: var(--sy);
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
}
#timerbox span {
  font-size: 12px;
  letter-spacing: 0.16em;
  color: #c8d3ec;
  display: block;
}
#timer {
  font: 700 clamp(37px, 6cqh, 69px) / 1 Race;
  transform: skew(-8deg);
  display: block;
  font-variant-numeric: tabular-nums;
}
.low {
  color: #ff5461;
}
.meter {
  height: 4px;
  top: calc(var(--sy) + 10.5cqh);
  width: clamp(200px, 24cqw, 410px);
  left: 50%;
  transform: translateX(-50%);
  background: #939eb774;
}
.meter i {
  position: absolute;
  top: -3px;
  left: 33.333%;
  width: 3px;
  height: 10px;
  background: #f3f9ff;
}
.meter i + i {
  left: 66.666%;
}
.meter svg {
  position: absolute;
  left: 100%;
  top: -13px;
  width: 18px;
}
#progress {
  height: 100%;
  width: 0;
  background: var(--lime);
  box-shadow: 0 0 10px #d7ff3180;
}
#notice {
  top: 22%;
  text-align: center;
  left: 0;
  right: 0;
  font: 700 clamp(23px, 3cqw, 42px) Race;
  color: var(--lime);
  text-transform: uppercase;
  transform: skew(-10deg);
  letter-spacing: 0.045em;
}
.speed {
  bottom: calc(5.5% + 24px);
  left: var(--m);
  gap: 10px;
  transform: skew(-9deg);
  align-items: end;
}
.speed strong {
  font: 700 clamp(60px, 6.7cqw, 112px) / 0.9 Race;
}
.speed div {
  font-size: 13px;
  color: #e5edff;
}
.speed b {
  display: block;
  text-align: center;
  font: 700 27px Race;
  color: var(--lime);
  margin-bottom: 1px;
}
.nitro {
  gap: 6px;
  bottom: 5%;
  left: var(--m);
  color: var(--ice);
  font-size: 13px;
  letter-spacing: 0.04em;
}
.nitro svg {
  width: 18px;
}
.nitro div {
  width: clamp(95px, 9cqw, 165px);
  height: 10px;
  background: #11213baa;
  transform: skewX(-17deg);
  mask: repeating-linear-gradient(90deg, #000 0 8%, transparent 8% 10%);
}
#fuel {
  display: block;
  background: var(--ice);
  height: 100%;
}
.keys {
  bottom: 5%;
  right: var(--m);
  color: #d7e1fb;
  font-size: 14px;
  gap: 5px;
}
kbd {
  min-width: 29px;
  justify-content: center;
  color: white;
  background: #091627b0;
  border: 1px solid #dce2ff7d;
  font: 700 14px UI;
  padding: 5px 8px;
  border-radius: 6px;
  margin-left: 10px;
}
kbd + kbd {
  margin-left: 0;
}
.touch {
  display: none;
  bottom: max(4cqh, env(safe-area-inset-bottom), 14px);
  left: max(3cqw, env(safe-area-inset-left));
  right: max(3cqw, env(safe-area-inset-right));
  justify-content: space-between;
}
.touch > div {
  gap: clamp(6px, 2cqw, 18px);
}
.touch button {
  width: clamp(57px, 16cqw, 94px);
  height: clamp(57px, 16.5cqw, 82px);
  font: bold 14px Race;
  background: #0b1c388c;
  backdrop-filter: blur(3px);
  border: 1.5px solid #c8deff88;
  border-radius: 20px;
  flex-direction: column;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  gap: 3px;
  box-shadow: inset 0 0 20px #96beff10;
}
.touch svg {
  font-size: 20px;
  stroke-width: 2.5;
}
.touch button[data-key='left'] svg,
.touch button[data-key='right'] svg {
  font-size: 27px;
}
.touch button[data-key='boost'] {
  border-color: #5fe8ffc9;
  color: #8df3ff;
  background: #0a436896;
}
.touch button.down {
  background: #e8ffffba !important;
  color: #00102c;
  transform: scale(0.96);
}
#launch {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  padding: 0 8%;
  text-align: center;
  background: linear-gradient(transparent 20%, #05071b69 47%, transparent 75%);
}
#count {
  font: 700 min(21cqw, 20cqh) / 1 Race;
  color: var(--lime);
  transform: skew(-12deg);
  text-shadow: 0 3px 18px #0009;
  margin-top: -11cqh;
}
#hint {
  font-size: clamp(14px, 1.4cqw, 18px);
  line-height: 1.5;
  max-width: 520px;
}
#overlay {
  z-index: 4;
  display: grid;
  place-items: center;
  background: #03081ed9;
  backdrop-filter: blur(8px);
  padding: 16px;
  overflow: auto;
  touch-action: pan-y;
}
#panel {
  position: relative;
  width: min(100%, 430px);
  padding: 28px 32px 21px;
  background: linear-gradient(130deg, #15233df7, #080d21fa);
  border: 1px solid #5c769859;
  box-shadow: 0 22px 70px #0007;
  inset: auto;
  border-radius: 13px;
  overflow: hidden;
  animation: fade 0.19s;
}
.line {
  height: 4px;
  background: var(--lime);
  position: absolute;
  top: 0;
  left: 0;
  width: 24%;
  transform: skewX(-30deg);
}
#eyebrow {
  text-transform: uppercase;
  font-size: 12px;
  color: var(--lime);
  font-weight: bold;
  letter-spacing: 0.16em;
}
h2 {
  font: 700 46px/1 Race;
  transform: skewX(-9deg);
  margin: 10px 0 18px;
  text-transform: uppercase;
}
#details {
  color: #ced9f1;
  line-height: 1.5;
  margin-bottom: 24px;
}
#details p {
  margin: 12px 0;
}
#details strong {
  color: #fff;
}
#details .row {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid #b2c8ec23;
  padding: 9px 0;
}
#panel .go,
.secondary {
  height: 54px;
  font-size: 23px;
}
.secondary {
  background: #15203c;
  border: 1px solid #8192b9;
  color: white;
  margin-top: 12px;
  box-shadow: none;
}
.subtle {
  height: 40px;
  font-weight: bold;
  font-size: 15px;
  margin: 8px auto 0;
}
@keyframes fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (pointer: coarse), (max-width: 850px) {
  .touch {
    display: flex;
  }
  .keys {
    display: none;
  }
  .speed,
  .nitro {
    bottom: calc(max(4cqh, env(safe-area-inset-bottom), 14px) + clamp(57px, 16.5cqw, 82px) + 15px);
  }
  .nitro {
    left: auto;
    right: 4cqw;
  }
  .speed strong {
    font-size: 48px;
  }
  .speed b {
    display: none;
  }
  .speed {
    left: 4cqw;
    align-items: baseline;
  }
  .speed div {
    font-size: 11px;
  }
}
@container (max-aspect-ratio: 6/5) and (min-aspect-ratio: 93/100) {
  #home {
    --size: 41cqw;
    --bw: 35cqw;
  }
  .art {
    background-position: 56% 50%;
  }
}
@container (max-height:540px) and (orientation:landscape) {
  #home,
  #tools,
  #race {
    --sy: max(10px, env(safe-area-inset-top));
  }
  #home {
    --size: min(33cqw, 54cqh);
    --bw: min(32cqw, 55cqh);
    --mid: 43%;
  }
  #startpanel {
    top: 47%;
  }
  .badge {
    height: 30px;
    font-size: 12px;
    gap: 8px;
  }
  .badge i {
    height: 15px;
    width: 15px;
  }
  .choose button {
    width: 32px;
    height: 32px;
  }
  .choose svg {
    width: 16px;
  }
  .route strong {
    font-size: clamp(17px, 4.9cqh, 21px);
  }
  .meta {
    font-size: 11px;
    margin-top: 3px;
  }
  .go {
    height: 12cqh;
    font-size: 22px;
  }
  .instructions {
    font-size: 14px;
    height: 34px;
  }
  #tools button {
    height: 38px;
    width: 38px;
  }
  #tools {
    gap: 8px;
  }
  .best {
    font-size: 11px;
  }
  .best strong {
    font-size: 19px;
  }
  .meter {
    top: calc(var(--sy) + 52px);
  }
  #timer {
    font-size: 31px;
  }
  .hudLeft {
    font-size: 13px;
  }
  .stat {
    font-size: 12px;
    margin-top: 3px;
  }
  #routeName {
    font-size: 21px;
  }
  .speed strong {
    font-size: 38px;
  }
  .speed,
  .nitro {
    bottom: calc(4cqh + 75px);
  }
  .touch button {
    width: 77px;
    height: 62px;
    border-radius: 15px;
  }
  .touch button svg {
    width: 26px;
    height: 26px;
  }
  #panel {
    padding: 15px 28px;
    width: min(100%, 530px);
  }
  #panel h2 {
    font-size: 32px;
    margin: 6px 0 10px;
  }
  #details {
    margin-bottom: 12px;
    font-size: 15px;
  }
  #details p {
    margin: 6px 0;
  }
  #details .row {
    padding: 4px 0;
  }
  #panel .go,
  .secondary {
    height: 40px;
    font-size: 20px;
  }
  .subtle {
    height: 30px;
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}

@container (max-width:350px) {
  .badge {
    font-size: 10px;
    gap: 5px;
  }
  .stat {
    font-size: 10px;
  }
  #timer {
    font-size: 30px;
  }
  #tools {
    gap: 5px;
  }
  #tools button {
    width: 36px;
    height: 36px;
  }
  .touch button {
    width: 18cqw;
  }
  .hudLeft {
    left: 3cqw;
  }
}
@container (max-height:380px) and (orientation:landscape) {
  #startpanel {
    top: 45%;
  }
  .dots {
    margin: 1cqh auto 2cqh;
  }
  .instructions {
    margin-top: 3px;
  }
  .route strong {
    font-size: 16px;
  }
}

/* The race uses the phone's long edge even in browsers that deny rotation. */
#app {
  container-type: size;
  --inL: max(4vw, env(safe-area-inset-left));
  --inR: max(4vw, env(safe-area-inset-right));
}
#app.rotated {
  inset: 0 auto auto 0;
  transform-origin: 0 0;
  transform: rotate(90deg) translateY(-100%);
  --inL: max(4vh, env(safe-area-inset-top));
  --inR: max(4vh, env(safe-area-inset-bottom));
  --m: 4vh;
  --sy: 12px;
}
#home {
  --bw: clamp(315px, min(30cqw, 43cqh), 435px);
  --mid: 43%;
  --size: min(35cqw, 55cqh, 530px);
}
.shade {
  background:
    linear-gradient(90deg, #020718e8, #03081bc0 17%, #050a2000 57%),
    linear-gradient(0deg, #03061bc9, transparent 33%, transparent 90%, #02041445);
}
#startpanel {
  top: calc(var(--mid) + 4cqh);
}
.cash {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 17px;
  font-weight: bold;
  letter-spacing: 0.01em;
}
.cash svg {
  color: var(--lime);
}
#tools .cash {
  width: auto;
  padding: 0 19px;
  border-radius: 24px;
  background: #070f23b8;
}
.modes,
#shortcuts {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.modes {
  border-bottom: 1px solid #c3deff52;
  gap: 1px;
}
.modes button {
  flex: auto;
  font: bold 15px UI;
  min-height: 42px;
  position: relative;
  color: #c4cfe6;
}
.modes button.active {
  color: var(--lime);
}
.modes button.active:after {
  content: '';
  position: absolute;
  inset: auto 0 -2px;
  height: 3px;
  background: var(--lime);
  box-shadow: 0 0 15px #cdff3338;
  transform: skew(-24deg);
}
#mapPick {
  margin: 1.2cqh 0 1.65cqh;
  padding: 10px 0;
  width: 100%;
}
.mapName {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.mapName svg {
  height: 20px;
  width: 20px;
  color: var(--ice);
  stroke-width: 1.8;
}
.meta {
  letter-spacing: 0.085em;
  white-space: pre;
}
#shortcuts {
  margin-top: 1.3cqh;
}
#shortcuts button {
  gap: 7px;
  font-size: 15px;
  font-weight: 700;
  min-height: 44px;
}
#shortcuts svg {
  width: 21px;
  height: 21px;
}
#shortcuts button:hover,
#mapPick:hover,
.modes button:hover {
  color: var(--lime);
}
.best:not(.has) {
  display: none;
}
#saveAlert {
  position: absolute;
  right: 5%;
  bottom: 2%;
  font-size: 13px;
  background: #281609;
  padding: 6px;
}
#hub {
  position: absolute;
  inset: 0;
  z-index: 6;
  background:
    radial-gradient(ellipse at 10% 15%, #182b49ab, transparent 62%),
    linear-gradient(135deg, #0c1329, #070b19 65%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(12px, 3cqh, 28px);
  padding: max(22px, 4cqh, env(safe-area-inset-top)) var(--inR)
    max(20px, 4cqh, env(safe-area-inset-bottom)) var(--inL);
  overflow: auto;
  touch-action: pan-y;
}
#hub button,
#panel button {
  touch-action: manipulation;
}
.hubtop,
#mapPage,
#garagePage,
#settingsPage {
  width: min(100%, 1250px);
}
.hubtop {
  display: flex;
  align-items: center;
  gap: 22px;
  flex: none;
  border-bottom: 1px solid #b7deff30;
  padding: 0 0 clamp(12px, 2cqh, 24px);
}
.hubtop h2 {
  font-size: clamp(34px, 5.5cqh, 58px);
  margin: 0 auto 0 0;
  letter-spacing: 0.02em;
}
.hubtop h2:before {
  content: '';
  display: inline-block;
  width: 0.14em;
  height: 0.73em;
  margin-right: 0.3em;
  background: var(--lime);
  box-shadow: 0.19em 0 #d7ff3138;
}
.hubtop .cash {
  font-size: 18px;
}
#close {
  height: 46px;
  width: 46px;
  border-radius: 50%;
  background: #f0f5ff0d;
  border: 1px solid #bbd9ff42;
  flex: none;
}
#mapPage {
  flex: 1;
  display: grid;
  grid-template-columns: 29% 1fr;
  gap: 4%;
  align-items: stretch;
  min-height: 455px;
  max-height: 700px;
  margin: auto;
}
#mapList {
  display: grid;
  grid-template-rows: repeat(3, 1fr);
  gap: 14px;
}
#mapList button {
  position: relative;
  border-radius: 11px;
  border: 2px solid #94b2fa32;
  overflow: hidden;
  background-position: center;
  background-size: cover;
  align-items: flex-start;
  justify-content: flex-end;
  flex-direction: column;
  padding: 6%;
  gap: 6px;
  text-align: left;
  text-shadow: 0 1px 8px #000;
}
#mapList button.active {
  border-color: var(--lime);
}
#mapList span {
  font-size: 13px;
  letter-spacing: 0.05em;
  font-weight: 700;
  text-transform: uppercase;
}
#mapList strong,
#stageHead strong,
#brief b,
#lineup strong {
  font: 700 clamp(24px, 2.35cqw, 38px) / 1 Race;
  text-transform: uppercase;
  transform: skew(-8deg);
  letter-spacing: 0.016em;
}
#mapList i,
#performance i {
  display: block;
  width: 100%;
  background: #a5beed44;
  height: 4px;
}
#mapList i {
  position: absolute;
  bottom: 0;
  left: 0;
}
#mapList b,
#performance b {
  background: var(--lime);
  height: 100%;
  display: block;
}
#stageArea {
  display: flex;
  flex-direction: column;
  gap: clamp(14px, 2.7cqh, 28px);
  justify-content: center;
}
#stageHead,
#brief,
.extras {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
#stageHead span,
#carMsg,
#brief span {
  font-size: 14px;
  color: #bfcce6;
}
#stageHead strong {
  font-size: clamp(28px, 3cqw, 48px);
}
#grid {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: clamp(6px, 0.65cqw, 12px);
}
#grid button {
  background: #142139;
  border: 1px solid #88b1ff45;
  position: relative;
  border-radius: 6px;
  height: clamp(49px, 8cqh, 82px);
  font: 700 clamp(22px, 2.1cqw, 34px) Race;
  letter-spacing: 0.05em;
}
#grid button:disabled {
  color: #8193b0;
  background: #101a2f;
  border-color: #486b993b;
  cursor: default;
}
#grid svg,
#grid i {
  position: absolute;
  top: 5px;
  right: 4px;
  width: 13px;
  height: 13px;
  color: #bccce5;
}
#grid i {
  color: inherit;
  font: 700 13px UI;
}
#grid button.done {
  border-color: #61cceb88;
  color: var(--ice);
}
#grid button.active,
.setting button.active,
#tabs button.active {
  background: var(--lime);
  color: #071016;
  border-color: var(--lime);
}
#brief {
  border-top: 1px solid #7a99d746;
  padding: clamp(16px, 3.2cqh, 32px) 4px 0 0;
}
#brief b {
  font-size: clamp(22px, 2cqw, 30px);
  color: var(--lime);
}
#brief p {
  font-size: 16px;
  line-height: 1.4;
  color: #edf1fa;
  margin: 6px 0;
}
#brief span {
  color: var(--ice);
  font-weight: bold;
}
#brief button,
#buy {
  max-width: 280px;
  height: clamp(48px, 7cqh, 70px);
  font-size: clamp(22px, 2.1cqw, 34px);
}
#brief button {
  width: 32%;
  flex: none;
}
#garagePage {
  display: grid;
  flex: 1;
  min-height: 425px;
  max-height: 750px;
  grid-template-columns: 58% 1fr;
  grid-template-rows: 1fr min(17cqh, 140px);
  gap: 3cqh 4%;
  margin: auto;
}
#display {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 12px;
  background: linear-gradient(145deg, #141a2f, #0a0d1a);
}
#display:before {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    115deg,
    transparent 0 10%,
    #cfefff0b 10% 11%,
    transparent 11% 13%
  );
}
#halo {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 60%, var(--paint), transparent 65%);
  opacity: 0.37;
}
#platform {
  position: absolute;
  bottom: 14%;
  height: 21%;
  left: 10%;
  width: 80%;
  border: 1px solid var(--paint);
  border-radius: 50%;
  background: radial-gradient(#010515 42%, transparent 72%);
  box-shadow: 0 0 33px #41bbff21;
}
#showcar {
  position: absolute;
  inset: 0;
  object-fit: contain;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 14px 7px #020616bf);
  transform: translateX(6%) scale(1.13);
}
#specs {
  align-self: center;
  padding-right: 7px;
}
.kicker {
  font-size: 14px;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: var(--paint);
}
#model {
  font-size: clamp(40px, 5cqw, 80px);
  margin: 5px 0 2cqh;
}
#performance {
  margin: 0 0 3cqh;
}
#performance > div {
  display: flex;
  align-items: center;
  gap: 16px;
  height: clamp(25px, 4.1cqh, 44px);
  font-size: 15px;
  color: #d5e1ff;
}
#performance strong {
  white-space: nowrap;
  color: #fff;
  width: 95px;
  text-align: right;
  flex: none;
}
#performance span {
  width: 95px;
  flex: none;
}
#performance i {
  height: 6px;
  transform: skew(-16deg);
}
#performance b {
  background: var(--paint);
}
#buy:disabled {
  background: #24334e;
  color: #e2edff;
  box-shadow: none;
  cursor: default;
}
#carMsg {
  margin-top: 10px;
}
#lineup {
  grid-column: 1/-1;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
}
#lineup button {
  position: relative;
  overflow: hidden;
  background: linear-gradient(165deg, #23324d99, #11192f);
  border: 1px solid #5873a45c;
  border-radius: 9px;
}
#lineup button.active {
  border: 2px solid var(--paint);
  background: #22314d;
}
#lineup img {
  width: 58%;
  height: 100%;
  object-fit: contain;
  transform: translateX(4%) scale(1.17);
}
#lineup div {
  text-align: left;
  width: 42%;
}
#lineup strong,
#lineup span {
  display: block;
}
#lineup strong {
  font-size: clamp(16px, 1.55cqw, 22px);
}
#lineup span {
  font-size: 14px;
  color: #b7cae6;
  margin-top: 4px;
}
#settingsPage {
  display: grid;
  grid-template-columns: min(25%, 244px) 1fr;
  gap: 4%;
  min-height: 0;
  flex: 1;
}
#tabs {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
#tabs button,
.setting button {
  font-weight: bold;
  min-height: 43px;
  font-size: 16px;
  border: 1px solid #6a8ac156;
  border-radius: 7px;
  background: #141f38;
}
#tabs button {
  justify-content: start;
  font-size: 18px;
  padding: 0 20px;
  height: clamp(44px, 7cqh, 68px);
}
#options {
  overflow-y: auto;
  touch-action: pan-y;
  overscroll-behavior: contain;
  max-width: 860px;
  padding: 0 18px 2cqh 0;
  scrollbar-color: #667896 #10192e;
}
#options p {
  font-size: 16px;
  line-height: 1.59;
  margin: 8px 0 20px;
  color: #c6d6f1;
}
#options h3 {
  font-size: 20px;
  margin: 15px 0 6px;
  color: var(--lime);
}
#options h3:first-child {
  margin-top: 0;
}
.setting {
  display: flex;
  align-items: center;
  gap: 14px;
  border-bottom: 1px solid #35496b;
  padding: 15px 0;
}
.setting > strong {
  margin-right: auto;
  flex: none;
}
.setting div {
  display: flex;
  gap: 8px;
  justify-content: end;
  flex-wrap: wrap;
}
.setting button {
  padding: 6px 15px;
  font-size: 15px;
}
.setting input {
  accent-color: var(--lime);
  height: 38px;
  width: 50%;
  touch-action: none;
}
.setting > span {
  width: 46px;
  text-align: end;
}
@media (hover: hover) {
  #hub button:not(.active):not(:disabled):hover {
    border-color: #fff;
    filter: brightness(1.25);
  }
}
@container (max-aspect-ratio:6/5) and (min-aspect-ratio:93/100) {
  #home {
    --size: 39cqw;
    --bw: 39cqw;
  }
  #grid {
    grid-template-columns: repeat(6, 1fr);
  }
}
@container (max-height:600px) and (orientation:landscape) {
  #home {
    --size: min(29cqw, 41cqh);
    --mid: 36%;
    --bw: clamp(226px, 34cqw, 332px);
  }
  #startpanel {
    top: calc(var(--mid) + 2cqh);
  }
  .modes button,
  #shortcuts button {
    font-size: 14px;
    min-height: clamp(32px, 9cqh, 44px);
  }
  #shortcuts {
    margin-top: 1cqh;
  }
  #shortcuts svg {
    width: 17px;
  }
  #mapPick {
    margin: 1.5cqh 0 2.5cqh;
    padding: 1.3cqh 0;
  }
  #name {
    font-size: clamp(20px, 5.72cqh, 27px);
  }
  .go {
    height: clamp(40px, 12.3cqh, 62px);
    font-size: clamp(21px, 5.8cqh, 28px);
  }
  .mapName svg {
    width: 16px;
    height: 16px;
  }
  .meta {
    font-size: 12px;
    margin-top: 4px;
  }
  #hub {
    gap: 2.6cqh;
    padding-top: max(2.6cqh, env(safe-area-inset-top));
    padding-bottom: max(3cqh, env(safe-area-inset-bottom));
  }
  .hubtop {
    padding-bottom: 2cqh;
    gap: 14px;
  }
  .hubtop h2 {
    font-size: 30px;
  }
  .hubtop .cash {
    font-size: 15px;
  }
  #close {
    width: 36px;
    height: 36px;
  }
  #mapPage {
    min-height: 236px;
    grid-template-columns: 26% 1fr;
    gap: 3%;
  }
  #mapList {
    gap: 6px;
  }
  #mapList button {
    padding: 9px;
    gap: 3px;
  }
  #mapList span {
    font-size: 12px;
    text-transform: none;
  }
  #mapList strong {
    font-size: 21px;
  }
  #stageArea {
    gap: 2.6cqh;
  }
  #stageHead strong {
    font-size: 24px;
  }
  #stageHead span,
  #brief span,
  #carMsg {
    font-size: 13px;
  }
  #grid {
    gap: 5px;
    grid-template-columns: repeat(10, 1fr);
  }
  #grid button {
    height: clamp(34px, 11cqh, 58px);
    font-size: 19px;
    border-radius: 4px;
  }
  #grid svg,
  #grid i {
    width: 9px;
    height: 9px;
    right: 2px;
    top: 2px;
    font-size: 9px;
  }
  #brief {
    padding-top: 2.3cqh;
    gap: 6px;
  }
  #brief b {
    font-size: 19px;
  }
  #brief p {
    font-size: 14px;
    margin: 3px 0;
  }
  #brief button,
  #buy {
    font-size: 20px;
    height: clamp(40px, 11.2cqh, 55px);
  }
  #garagePage {
    min-height: 248px;
    grid-template-columns: 51% 1fr;
    grid-template-rows: 1fr 17cqh;
    gap: 2.3cqh 3%;
  }
  #model {
    font-size: clamp(27px, 8.6cqh, 45px);
    margin: 3px 0 0.8cqh;
  }
  .kicker {
    font-size: 12px;
  }
  #performance {
    margin: 0 0 1.8cqh;
  }
  #performance > div {
    font-size: 13px;
    height: clamp(17px, 5.4cqh, 26px);
    gap: 5px;
  }
  #performance strong,
  #performance span {
    width: 79px;
  }
  #carMsg {
    margin-top: 5px;
  }
  #lineup {
    gap: 7px;
  }
  #lineup span {
    font-size: 12px;
    margin-top: 2px;
  }
  #lineup img {
    width: 51%;
  }
  #lineup div {
    width: 49%;
  }
  #tabs {
    gap: 6px;
  }
  #tabs button {
    height: auto;
    min-height: 0;
    flex: 0 1 48px;
    font-size: 16px;
    padding: 0 12px;
  }
  .setting {
    padding: 9px 0;
    gap: 6px;
    font-size: 15px;
  }
  .setting button {
    font-size: 14px;
    padding: 6px 9px;
    min-height: 37px;
  }
  .setting div {
    gap: 4px;
  }
  #options p {
    font-size: 15px;
    margin: 6px 0 14px;
  }
}
#objective {
  position: absolute;
  left: var(--m);
  top: calc(var(--sy) + clamp(56px, 2.5cqw + 28px, 83px));
  font-size: 14px;
  color: var(--ice);
}
#rival {
  position: absolute;
  top: -5px;
  height: 14px;
  width: 5px;
  transform: skew(-12deg);
  background: var(--ice);
}
.rush #units {
  display: none;
}
.extras {
  gap: 16px;
}
#overlay {
  align-items: safe center;
}
#panel {
  overflow: visible;
}
.touch.swap {
  flex-direction: row-reverse;
}
#race.analog .touch {
  display: flex;
}
#race.analog .keys {
  display: none;
}
#race.analog .speed,
#race.analog .nitro {
  bottom: calc(6cqh + clamp(90px, 19cqh, 138px));
}
#race.analog .nitro {
  right: var(--inR);
  left: auto;
}
#race.analog .speed strong {
  font-size: clamp(38px, 6cqh, 62px);
}
#steerArea #wheel {
  border: none;
  box-shadow: none;
  border-radius: 50%;
  width: clamp(90px, 19cqh, 138px);
  height: clamp(90px, 19cqh, 138px);
  background: #0c142177;
  color: #dceaffed;
}
#steerArea #wheel svg {
  width: 100%;
  height: 100%;
}
#steerArea #stick {
  height: clamp(54px, 13cqh, 72px);
  width: clamp(132px, 20cqw, 186px);
  border-radius: 42px;
}
#stick i {
  width: 33%;
  height: 90%;
  background: var(--ice);
  border-radius: 50%;
  border: 4px solid #11203a;
  box-shadow: 0 0 14px #2dd2ffd1;
}
@media (pointer: coarse), (max-width: 1050px) {
  .touch {
    display: flex;
    align-items: end;
  }
  .keys {
    display: none;
  }
  .speed,
  .nitro {
    bottom: calc(6cqh + clamp(58px, 16cqh, 88px));
  }
  .speed strong {
    font-size: clamp(38px, 6cqh, 58px);
  }
  .nitro {
    left: auto;
    right: var(--inR);
  }
}
@container (aspect-ratio > 1) and (height < 610px) {
  .driving #tools {
    gap: 9px;
    right: var(--inR);
  }
  .driving #tools button {
    width: 40px;
    height: 40px;
  }
  .hudLeft,
  #objective,
  .speed {
    left: var(--inL);
  }
  #routeName {
    font-size: clamp(18px, 3.1cqw, 25px);
  }
  .stat {
    font-size: 12px;
    margin-top: 3px;
  }
  #objective {
    top: calc(var(--sy) + clamp(40px, 3.1cqw + 21px, 48px));
    font-size: 13px;
  }
  #timer {
    font-size: 32px;
  }
  .meter {
    top: calc(var(--sy) + 53px);
    width: 26cqw;
  }
  #notice {
    top: 23%;
    font-size: clamp(18px, 3.2cqw, 27px);
  }
  .touch {
    display: flex;
    align-items: end;
    bottom: max(3.7cqh, 9px);
    left: var(--inL);
    right: var(--inR);
  }
  .touch > div {
    gap: clamp(8px, 1.8cqw, 16px);
  }
  .touch button {
    height: clamp(51px, 16cqh, 77px);
    width: clamp(61px, 10cqw, 97px);
    border-radius: 15px;
    font-size: 14px;
  }
  .touch button svg {
    width: 26px;
    height: 26px;
  }
  .keys {
    display: none;
  }
  .speed,
  .nitro {
    bottom: calc(6.5cqh + clamp(51px, 16cqh, 77px));
  }
  .speed {
    gap: 7px;
    align-items: baseline;
  }
  .speed strong {
    font-size: clamp(34px, 9cqh, 44px);
  }
  .speed b {
    display: none;
  }
  .nitro {
    font-size: 12px;
    gap: 4px;
    left: auto;
    right: var(--inR);
  }
  .nitro div {
    width: clamp(70px, 12cqw, 124px);
  }
  #count {
    font-size: 22cqh;
    margin-top: -8cqh;
  }
  #hint {
    font-size: 15px;
  }
  #overlay {
    padding: 10px;
  }
  #panel {
    width: min(91%, 580px);
    padding: 16px 24px;
    display: grid;
    grid-template-columns: 1.24fr 1fr;
    column-gap: 28px;
    align-items: center;
    grid-template-rows: auto auto 1fr;
  }
  #eyebrow {
    grid-area: 1/1;
    font-size: 12px;
  }
  #panel h2 {
    font-size: clamp(27px, 8cqh, 40px);
    grid-area: 2/1;
    margin: 7px 0 10px;
  }
  #details {
    grid-area: 3/1;
    font-size: 14px;
    margin-bottom: 0;
  }
  #details .row {
    padding: 5px 0;
    gap: 10px;
  }
  #details strong {
    text-align: right;
  }
  #primary {
    grid-area: 1/2/3/3;
    align-self: end;
  }
  #panel .go,
  #secondary {
    height: clamp(39px, 12cqh, 51px);
    font-size: 20px;
  }
  #secondary {
    grid-area: 3/2;
    align-self: start;
    margin-top: 12px;
  }
  .extras {
    grid-area: 3/2;
    align-self: end;
    font-size: 14px;
    margin-top: calc(23px + clamp(39px, 12cqh, 51px));
    gap: 8px;
  }
  .extras button {
    font-size: 14px;
    height: 32px;
    margin: 0 auto;
  }
}
@container (aspect-ratio <= 1) {
  #objective {
    top: calc(var(--sy) + 48px);
    font-size: 12px;
  }
  #routeName {
    font-size: 4.05cqw;
  }
  .meter {
    top: calc(var(--sy) + 75px);
  }
  #steerArea #wheel {
    height: 105px;
    width: 105px;
  }
  #race.analog .speed,
  #race.analog .nitro {
    bottom: calc(6cqh + 105px);
  }
}
@container (max-height:321px) and (orientation:landscape) {
  #home {
    --mid: 34%;
    --size: 35cqh;
  }
  .badge {
    font-size: 11px;
    height: 24px;
  }
  #mapPick {
    margin: 0.5cqh 0 1cqh;
  }
  #shortcuts button {
    font-size: 13px;
    min-height: 31px;
  }
}
@container (max-width:680px) and (orientation:landscape) {
  #lineup button img {
    width: 42%;
  }
  #lineup button div {
    width: 58%;
  }
  #grid button {
    font-size: 17px;
  }
  #grid svg {
    opacity: 0.5;
    top: 1px;
    right: 1px;
    width: 8px;
  }
  #mapList span {
    font-size: 11px;
  }
  #mapList strong {
    font-size: 18px;
  }
  .setting div {
    gap: 4px;
  }
  .setting button {
    font-size: 13px;
    padding: 5px 7px;
  }
}
#panel .extras {
  flex-wrap: wrap;
  column-gap: 8px;
  row-gap: 4px;
}
@container (aspect-ratio > 1) and (height < 610px) {
  #panel .extras button {
    font-size: 14px;
  }
  #details .row:last-child {
    flex-wrap: wrap;
    gap: 4px;
  }
}
@container (max-width:360px) {
  .hubtop {
    gap: 7px;
  }
  .hubtop h2 {
    font-size: 26px;
  }
  .hubtop .cash {
    font-size: 13px;
  }
  #mapList button {
    padding: 6px;
  }
  #mapList strong {
    font-size: 17px;
  }
  #lineup strong {
    font-size: 13px;
  }
  #lineup span {
    font-size: 11px;
  }
  .badge {
    left: 4%;
  }
  #tools .cash {
    gap: 3px;
    padding: 0 9px;
  }
  #shortcuts button {
    font-size: 13px;
  }
}

:root {
  --lime: #ff9d3c;
  --ice: #8ce6ff;
}
@media (orientation: portrait) {
  #app {
    inset: 0 auto auto 0;
    width: 100dvh;
    height: 100dvw;
    transform-origin: 0 0;
    transform: rotate(90deg) translateY(-100%);
  }
}
#app {
  touch-action: manipulation;
}
#home {
  --x: max(5.8cqw, var(--inL));
  --mid: 38%;
  --size: min(41cqw, 78cqh, 640px);
  --bw: min(35cqw, 62cqh, 448px);
}
.art {
  background-position: 66% 50%;
  background-size: 100% 100%;
  animation: none;
}
#movie {
  position: absolute;
  inset: 0;
  pointer-events: none;
  width: 100%;
  height: 100%;
}
.shade {
  background:
    linear-gradient(90deg, #010816e3 0%, #02091ac2 21%, #05071b00 56%),
    linear-gradient(0deg, #020718ab, transparent 22%, transparent 85%, #01041755);
}
.badge {
  left: var(--x);
  gap: 1.1cqw;
  letter-spacing: 0.19em;
  text-shadow: 0 2px 8px #000;
}
.badge img {
  width: clamp(26px, 3.1cqw, 52px);
}
.brand {
  bottom: calc(100% - var(--mid));
  left: calc(var(--x) - 0.6cqw);
  filter: drop-shadow(0 5px 10px #02051b8c);
}
#replayIntro {
  width: 100%;
}
#startpanel {
  top: calc(var(--mid) + 5cqh);
}
.modes button.active:after {
  box-shadow: 0 2px 14px #fe8f4166;
}
#mapPick {
  margin: 1.8cqh 0;
  padding: 1.4cqh 0;
}
.mapName svg {
  flex: none;
}
#name {
  white-space: normal;
  line-height: 1;
}
#name.long {
  font-size: clamp(16px, 2cqw, 25px);
}
.meta {
  letter-spacing: 0.06em;
  white-space: normal;
}
.go:not(:disabled) {
  background: linear-gradient(100deg, #ffb148, #ff8726);
  box-shadow: 0 7px 30px #ff57192b;
}
.go em,
.go em:before {
  background: #8517003d;
}
.hubtop h2:before {
  box-shadow: 0.19em 0 #ff8a2a33;
}
#mapList button {
  background-size:
    100% 100%,
    auto 90%,
    cover;
  background-position:
    center,
    78% 68%,
    center;
  background-repeat: no-repeat;
}
#mapList span,
#mapList strong {
  text-shadow:
    0 2px 6px #010615,
    0 2px 13px #010615;
}
#stageHead > div {
  display: flex;
  gap: 5px;
  flex-direction: column;
}
#stageHead #location {
  color: var(--ice);
  text-transform: capitalize;
}
#stageCount {
  flex: none;
}
#garagePage {
  grid-template-columns: 48% minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) min(16cqh, 132px);
  gap: 2.5cqh 4%;
}
#catalog {
  grid-column: 1/-1;
  display: grid;
  grid-template-columns: 4.8% minmax(0, 1fr) 4.8%;
  gap: 1%;
}
#catalog > button {
  border-radius: 8px;
  border: 1px solid #5368867a;
  background: #142039;
}
#catalog > button svg {
  width: 65%;
  height: 28px;
}
#lineup {
  grid-column: auto;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  min-height: 0;
}
#lineup button {
  min-width: 0;
  min-height: 0;
}
#lineup img {
  width: 46%;
  height: 94%;
}
#lineup div {
  width: 54%;
  padding: 0 4px;
}
#lineup strong {
  font-size: clamp(13px, 1.6cqw, 23px);
  letter-spacing: 0.005em;
  overflow-wrap: anywhere;
}
#specs {
  min-width: 0;
}
#model {
  margin: 0.7cqh 0 1.2cqh;
  font-size: clamp(30px, min(4.15cqw, 7.5cqh), 64px);
}
#model.long {
  font-size: clamp(23px, min(2.76cqw, 5.4cqh), 48px);
}
#performance {
  margin: 0;
}
#performance > div {
  height: clamp(23px, 3.8cqh, 37px);
}
#source {
  display: block;
  color: #b5c7df;
  font-size: clamp(12px, 1.23cqw, 15px);
  margin: 1.7cqh 0;
  line-height: 1.3;
}
#source[href] {
  color: var(--ice);
  text-decoration: underline;
  text-decoration-color: #8ce6ff60;
  text-underline-offset: 3px;
  cursor: pointer;
}
#source[href]:after {
  content: ' ↗';
}
.purchase {
  display: flex;
  align-items: stretch;
  gap: 4%;
  padding: 0 4px;
}
#buy {
  width: 55%;
  max-width: none;
}
#testDrive {
  flex: 1;
  border: 1px solid #ffac5cbb;
  font: 700 clamp(20px, 2cqw, 30px) Race;
  transform: skew(-11deg);
  border-radius: 4px;
  text-transform: uppercase;
  background: #301c17;
}
#raceLandmark {
  font-size: clamp(11px, 1.15cqw, 15px);
  margin-top: 0.6cqh;
  text-transform: none;
  color: #ffca8c;
  max-width: 31cqw;
}
#objective {
  position: static;
  margin-top: 4px;
}
.hudLeft {
  max-width: 34cqw;
  text-shadow: 0 1px 3px #000;
}
.touch button,
.driving #tools button {
  backdrop-filter: none;
  touch-action: none;
}
#track,
#race,
.touch {
  touch-action: none;
}
#options,
#hub,
#overlay {
  touch-action: pan-y;
}
#app.rotated #options,
#app.rotated #hub,
#app.rotated #overlay {
  touch-action: pan-x pan-y;
}
@container (aspect-ratio < 1.6) {
  .art {
    background-size: 132% 100%;
    background-position: 78% center;
  }
  .shade {
    background: linear-gradient(90deg, #010718ee, #02071ba1 36%, transparent 72%);
  }
  #home {
    --bw: 39cqw;
    --size: 45cqw;
  }
}
@container (height < 615px) {
  #home {
    --mid: 33%;
    --size: min(42cqw, 83cqh);
    --bw: clamp(223px, 35cqw, 370px);
  }
  #startpanel {
    top: 38%;
  }
  .badge {
    font-size: clamp(10px, 1.5cqw, 13px);
    height: 36px;
  }
  #tools {
    right: var(--inR);
    gap: 8px;
  }
  #tools .cash {
    font-size: 14px;
    gap: 6px;
    padding: 0 12px;
  }
  #tools button {
    height: 38px;
    width: 38px;
  }
  #mapPick {
    margin: 1cqh 0 2cqh;
    padding: 1.5cqh 0;
  }
  #shortcuts button,
  .modes button {
    font-size: clamp(12px, 1.85cqw, 16px);
  }
  .meta {
    font-size: clamp(11px, 1.5cqw, 14px);
  }
  #garagePage {
    grid-template-columns: 45% minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) clamp(55px, 17cqh, 93px);
    gap: 2cqh 3%;
  }
  #specs {
    padding: 0 5px 0 0;
  }
  #model {
    font-size: clamp(23px, 7.4cqh, 38px);
    margin: 0.6cqh 0 0.82cqh;
  }
  #model.long {
    font-size: clamp(18px, min(3.16cqw, 6.2cqh), 32px);
  }
  #performance > div {
    height: clamp(14px, 4.6cqh, 23px);
    font-size: 12px;
  }
  #source {
    margin: 1.4cqh 0;
    font-size: 12px;
  }
  #carMsg {
    font-size: 12px;
    margin-top: 1cqh;
  }
  #buy,
  #testDrive {
    height: clamp(35px, 10.5cqh, 48px);
    font-size: 19px;
  }
  #stageHead > div {
    gap: 2px;
  }
  #stageArea {
    gap: 2cqh;
  }
  #stageHead strong {
    font-size: clamp(19px, 3cqw, 26px);
  }
  #brief {
    padding-top: 1.7cqh;
  }
  #grid button {
    height: clamp(31px, 10.5cqh, 54px);
  }
  #grid {
    gap: 4px;
  }
  #lineup {
    gap: 5px;
  }
  #lineup strong {
    font-size: clamp(12px, 1.72cqw, 18px);
  }
  #lineup span {
    font-size: 11px;
  }
  #raceLandmark {
    margin-top: 2px;
  }
  #objective {
    font-size: 12px;
    margin-top: 3px;
  }
}
@container (height < 365px) {
  #home {
    --mid: 32%;
    --size: min(40cqw, 80cqh);
  }
  #startpanel {
    top: 35%;
  }
  #mapPick {
    padding: 0.8cqh 0;
    margin: 1cqh 0;
  }
  #shortcuts {
    margin-top: 0.8cqh;
  }
  #hub {
    padding-top: 2cqh;
    gap: 1.6cqh;
    padding-bottom: 2cqh;
  }
  #garagePage {
    min-height: 234px;
  }
  .hubtop {
    padding-bottom: 1.5cqh;
  }
  #stageArea {
    gap: 1.4cqh;
  }
  #stageHead strong {
    font-size: 19px;
  }
  #brief p,
  #stageHead span {
    font-size: 12px;
  }
  #model {
    font-size: 22px;
    margin: 2px 0;
  }
  #performance > div {
    height: 13px;
    font-size: 11px;
  }
  #source {
    margin: 3px 0;
    font-size: 11px;
  }
  #carMsg {
    font-size: 11px;
    margin-top: 3px;
  }
  #lineup strong {
    font-size: 12px;
  }
  #lineup img {
    width: 38%;
  }
  #lineup div {
    width: 62%;
  }
  #lineup span {
    font-size: 10px;
  }
  .kicker {
    font-size: 11px;
  }
}
@container (width < 650px) {
  .badge {
    font-size: 10px;
    letter-spacing: 0.1em;
  }
  .badge img {
    width: 20px;
  }
  #tools {
    gap: 5px;
  }
  #shortcuts button {
    gap: 3px;
  }
  #lineup strong {
    font-size: 11px;
  }
  #lineup img {
    display: none;
  }
  #lineup div {
    width: 100%;
    text-align: center;
  }
  #performance span,
  #performance strong {
    width: 62px;
  }
  #performance strong {
    width: 69px;
  }
  #mapList strong {
    font-size: 16px;
  }
  #mapList button {
    padding: 6px;
  }
  #mapList span {
    font-size: 10px;
  }
  #stageCount {
    font-size: 11px !important;
  }
  #stageHead strong {
    font-size: 17px;
  }
  #grid button {
    font-size: 15px;
  }
}
#app.loading button {
  pointer-events: none;
}
#app.loading {
  cursor: progress;
}
#class {
  color: color-mix(in srgb, var(--paint) 44%, #fff);
}
#performance b {
  background: color-mix(in srgb, var(--paint) 60%, #fff);
}
#lineup button.active {
  border-color: color-mix(in srgb, var(--paint) 50%, #fff);
}
#source[href]:after {
  content: ' ↗';
}
#source[href] {
  text-wrap: balance;
}
#stageHead #location,
#raceLandmark {
  line-height: 1.12;
}
@container (height < 340px) {
  #source {
    margin: 3px 0;
    font-size: 10.5px;
  }
  #model.long {
    font-size: 18px;
  }
  #stageArea {
    gap: 4px;
  }
  #brief {
    padding-top: 5px;
  }
  #grid button {
    height: 31px;
  }
}

#switchDriver {
  position: absolute;
  left: var(--x);
  top: var(--sy);
  gap: 8px;
  color: white;
  font-size: clamp(14px, 1.25cqw, 18px);
  font-weight: bold;
  background: #0b1428dc;
  border: 1px solid #ffffff40;
  padding: 0 15px;
  height: clamp(36px, 6cqh, 48px);
  border-radius: 25px;
}
#switchDriver svg {
  width: 1.2em;
  height: 1.2em;
  color: var(--lime);
}
#switchDriver span:last-child {
  color: var(--ice);
  font-size: 0.88em;
  border-left: 1px solid #ffffff4f;
  padding-left: 10px;
}
#saveAlert {
  z-index: 4;
  padding: 10px 16px;
  max-width: 48cqw;
  background: #0b1428ed;
  border-left: 3px solid var(--lime);
  border-radius: 7px;
  line-height: 1.4;
}
#display {
  background: radial-gradient(ellipse at 50% 110%, #334369 0, #10182c 54%, #080e1e);
}
#platform {
  bottom: 14%;
  height: 24%;
  width: 82%;
  left: 9%;
  background: radial-gradient(#020616 10%, #080c19b8 40%, #24354a80 64%, #161d30);
  border-color: #90afcc55;
}
#turntable,
#orbit {
  position: absolute;
  inset: 0 0 10% 0;
  width: 100%;
  height: 90%;
}
#turntable {
  pointer-events: none;
}
#orbit {
  cursor: grab;
  touch-action: none;
  outline-offset: -3px;
}
#orbit:active {
  cursor: grabbing;
}
#orbit:focus-visible {
  outline: 2px solid var(--ice);
}
#rotation {
  position: absolute;
  inset: auto 3% 2.4%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  color: #c1d1e8;
  font-size: 14px;
  pointer-events: none;
}
#rotation button {
  pointer-events: auto;
  color: #fff;
  font-weight: bold;
  background: #131f37eb;
  border: 1px solid #9aacce4d;
  padding: 0 12px;
  border-radius: 18px;
  height: clamp(32px, 5cqh, 42px);
  gap: 6px;
}
#rotation button[aria-pressed='true'] {
  color: var(--lime);
}
#rotation button svg {
  width: 16px;
}
#lineup,
#lineup button {
  touch-action: none;
}
#showcar,
#lineup img {
  pointer-events: none;
}
@container (height < 625px) {
  #rotation {
    font-size: 12px;
    gap: 3px;
  }
  #rotation button {
    height: 29px;
    padding: 0 9px;
  }
  #rotation button svg {
    width: 14px;
    height: 14px;
  }
  #platform {
    bottom: 18%;
    height: 26%;
  }
  #turntable,
  #orbit {
    height: 86%;
  }
  #showcar {
    height: 88%;
  }
}
@container (height < 350px) {
  #rotation button {
    height: 26px;
    padding: 0 7px;
  }
  #rotation button svg {
    display: none;
  }
}
@container (width < 565px) {
  #rotateHint {
    display: none;
  }
}
#display #platform {
  bottom: auto;
  left: 50%;
  transform: translate(-50%, -50%);
  border-color: #c8d4eb30;
  background: radial-gradient(ellipse, #02040b 27%, #050815b8 50%, #1f2844a3 78%);
}

#driverName {
  max-width: 20cqw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#app.choosing .best,
#app:not(.choosing) .badge {
  display: none;
}
#app.choosing #home {
  --size: min(39cqw, 61cqh, 500px);
  --block: clamp(316px, 34cqw, 458px);
  --mid: 31%;
}
#app.choosing .shade {
  background:
    linear-gradient(90deg, #020510 0%, #030816f2 14%, #071125ce 33%, #03112427 61%, transparent 78%),
    linear-gradient(0deg, #03071690, transparent 36%);
}
#app.choosing .brand {
  left: calc(var(--x) - 0.35cqw);
}
#app.choosing .badge {
  font-size: clamp(12px, 1.1cqw, 17px);
  height: 4.2cqh;
  top: 7.5cqh;
}
#drivers {
  position: absolute;
  left: var(--x);
  top: calc(var(--mid) + 5cqh);
  width: var(--block);
  --gap: clamp(8px, 1.6cqh, 15px);
  --field: clamp(45px, 7cqh, 62px);
  --type: clamp(15px, 1.4cqw, 20px);
  color: #f7f8ff;
}
.accessTabs {
  display: flex;
  gap: clamp(24px, 3cqw, 44px);
  border-bottom: 1px solid #bfd4f644;
  margin-bottom: calc(var(--gap) * 1.4);
}
.accessTabs button {
  position: relative;
  font-size: clamp(17px, 1.68cqw, 23px);
  font-weight: 700;
  color: #b4bdcf;
  padding: 0 2px var(--gap);
}
.accessTabs button[aria-pressed='true'] {
  color: white;
}
.accessTabs button[aria-pressed='true']::after {
  content: '';
  position: absolute;
  bottom: -1px;
  width: 100%;
  height: 3px;
  background: linear-gradient(90deg, #ff8a2b, #ffd276);
  transform: skewX(-20deg);
}
#driverForm {
  display: grid;
  gap: var(--gap);
}
.accessField {
  height: var(--field);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 0 0 4%;
  background: linear-gradient(110deg, #192538ed, #101928ef);
  border: 1px solid #8ea2c04d;
  border-radius: 8px;
  color: #b4c6df;
}
.accessField:focus-within {
  border-color: #ffaf4f;
  color: #ffaf4f;
}
.accessField label {
  display: flex;
}
.accessField svg,
.loginActions svg {
  height: 1.25em;
  width: 1.25em;
  flex: none;
}
.accessField input {
  flex: 1;
  min-width: 0;
  height: 100%;
  font:
    400 max(16px, var(--type)) UI,
    sans-serif;
  user-select: text;
  -webkit-user-select: text;
  -webkit-touch-callout: default;
  touch-action: manipulation;
  background: transparent;
  color: #fff;
  border: none;
  outline: none;
  caret-color: #ffb352;
}
.accessField input::placeholder {
  color: #c1cad9;
  opacity: 1;
}
#peek {
  color: #c9d4e1;
  width: var(--field);
  height: 100%;
}
#peek[aria-pressed='false'] .strike {
  display: none;
}
#driverNote,
#legacy {
  font-size: clamp(13px, 1.13cqw, 16px);
  line-height: 1.32;
  color: #c4cede;
  text-shadow: 0 1px 5px #000;
}
#driverNote.error {
  color: #ffbb89;
}
#legacy {
  display: flex;
  align-items: center;
  gap: 0.45em;
}
#legacy input {
  accent-color: #ff983e;
  width: 16px;
  height: 16px;
  margin: 0;
}
.loginActions {
  display: flex;
  gap: 10px;
  margin-top: 3px;
}
.loginActions button {
  border-radius: 8px;
  font-size: var(--type);
  font-weight: 700;
  display: flex;
  height: calc(var(--field) + 3px);
  gap: 8px;
  white-space: nowrap;
  flex: 1;
}
#submitDriver {
  background: linear-gradient(105deg, #ff8229, #ffc85f);
  color: #150e06;
  box-shadow: 0 5px 26px #ff811825;
  flex: 1.08;
  padding: 0 0.35em;
}
#submitDriver:disabled {
  opacity: 0.75;
}
#allChoices {
  color: #fff;
  border: 1px solid #a6bbd08a;
  background: #0a1426db;
}
.loginActions button:hover {
  filter: brightness(1.16);
}
.loginActions button:active {
  transform: scale(0.98);
}
@container (height < 625px) {
  #app.choosing #home {
    --mid: 26%;
    --block: clamp(288px, 38cqw, 404px);
    --size: min(38cqw, 64cqh, 400px);
  }
  #app.choosing .badge {
    top: 5.1cqh;
    height: 5cqh;
    font-size: clamp(11px, 1.45cqw, 14px);
  }
  #drivers {
    --gap: clamp(6px, 1.9cqh, 11px);
    --field: clamp(38px, 10.9cqh, 54px);
    --type: clamp(14px, 1.75cqw, 17px);
    top: calc(var(--mid) + 4cqh);
  }
  .accessTabs button {
    font-size: clamp(16px, 2.12cqw, 20px);
  }
  .accessTabs {
    margin-bottom: var(--gap);
  }
  #driverNote,
  #legacy {
    font-size: clamp(12px, 1.44cqw, 14px);
  }
  .loginActions {
    gap: 7px;
    margin-top: 0;
  }
  .loginActions button {
    gap: 5px;
  }
}
@container (width < 760px) {
  #app.choosing #home {
    --block: max(268px, 41cqw);
  }
  .loginActions svg {
    display: none;
  }
  .accessField {
    gap: 8px;
  }
}
@container (height < 355px) {
  #app.choosing #home {
    --mid: 20%;
    --size: min(38cqw, 62cqh);
  }
  #app.choosing .badge {
    display: none;
  }
  #drivers {
    --gap: 5px;
    --field: 36px;
    top: 24%;
  }
  #driverNote {
    font-size: 12px;
  }
}
@container (height < 295px) {
  #app.choosing .brand {
    display: none;
  }
  #drivers {
    top: 0;
    left: 0;
    padding: 8px 5%;
    overflow: auto;
    touch-action: pan-y;
    max-height: 100%;
    width: 100%;
    background: #030816de;
  }
  .accessTabs {
    margin-bottom: 6px;
  }
  #driverForm {
    grid-template-columns: 1fr 1fr;
    align-items: center;
  }
  #legacy,
  #driverNote,
  .loginActions {
    grid-column: 1/-1;
  }
  .loginActions {
    max-width: 450px;
  }
}

/* Device recovery and online access */
.accountLinks {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-top: calc(0.6 * var(--gap));
}
.accountLinks button {
  min-height: 34px;
  color: #ffcd8a;
  text-shadow: 0 1px 5px #070c18;
  font-size: clamp(13px, 1.13cqw, 16px);
  font-weight: bold;
}
.accountLinks button:hover {
  text-decoration: underline;
}
#accountModal {
  position: absolute;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: #030816ca;
  padding: 2cqh 3cqw;
  touch-action: pan-y;
  overflow: auto;
}
.accountCard {
  max-height: 94cqh;
  width: min(460px, 90cqw);
  border-radius: 15px;
  border: 1px solid #788fa570;
  box-shadow: 0 12px 54px #0006;
  background: linear-gradient(120deg, #15243c, #08101f 86%);
  padding: clamp(14px, 3.6cqh, 28px);
  touch-action: pan-y;
  overflow: auto;
  color: white;
  font-size: clamp(14px, 1.5cqw, 16px);
}
.accountHeading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.accountHeading h2 {
  font:
    700 clamp(21px, 2.4cqw, 26px) UI,
    sans-serif;
  margin: 0;
  color: #fff;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-transform: none;
}
#closeAccount {
  min-width: 36px;
  min-height: 36px;
  font-size: 26px;
  border-radius: 50%;
  color: #d3ddf0;
}
.accountCard p {
  margin: 6px 0 14px;
  color: #c8d6e9;
  line-height: 1.39;
}
#accountStatus {
  color: #ffcb8b;
  margin: 10px 0 0;
  overflow-wrap: anywhere;
}
.accountCard form,
#showBackup,
#cloudOptions {
  display: grid;
  gap: 10px;
}
.twoInputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  min-width: 0;
}
.accountCard input,
.accountCard button:not(#closeAccount),
#backupText {
  width: 100%;
  min-width: 0;
  margin: 0;
  background: #101e33;
  border-radius: 8px;
  border: 1px solid #90adc961;
  padding: 9px 12px;
  color: #fff;
  font: inherit;
  min-height: 42px;
  touch-action: manipulation;
}
.accountCard button:not(#closeAccount) {
  font-weight: bold;
}
.accountCard input,
#backupText {
  font-size: 16px;
  user-select: text;
  -webkit-user-select: text;
  -webkit-touch-callout: default;
}
.accountCard input:focus {
  outline: 1px solid #ff9930;
}
.accountCard button.accountGold:not(#closeAccount) {
  background: linear-gradient(105deg, #ff892b, #ffcb62);
  color: #180e06;
  border: none;
}
.accountCard button:disabled {
  opacity: 0.62;
}
.accountCard button:hover {
  filter: brightness(1.15);
}
#backupText {
  font: 700 clamp(17px, 2.1cqw, 21px) / 1.6 monospace;
  overflow-wrap: anywhere;
  color: #ffce86;
  text-align: center;
  letter-spacing: 0.02em;
  background: #040c19;
  user-select: all;
  -webkit-user-select: all;
}
#drivers {
  max-height: calc(94% - var(--mid));
  overflow: auto;
  touch-action: pan-y;
  scrollbar-width: thin;
}
@container (height < 480px) {
  #app.choosing #home {
    --mid: 24%;
  }
  #drivers {
    --gap: clamp(5px, 1.53cqh, 7px);
    top: calc(var(--mid) + 3cqh);
    max-height: calc(96% - var(--mid));
  }
  #app.choosing .badge {
    top: 3.2cqh;
  }
  .accountLinks button {
    min-height: 32px;
  }
  .accountCard {
    padding: 12px 18px;
  }
  .accountCard p {
    margin: 3px 0 9px;
  }
}
@container (height < 355px) {
  #app.choosing #home {
    --mid: 19%;
  }
  #drivers {
    top: 22%;
    max-height: 77%;
  }
}
@container (height < 295px) {
  #drivers {
    top: 0;
    max-height: 100%;
  }
  .accountLinks {
    max-width: 450px;
  }
}

/* Sign-in screen. The art and logo remain on the same stage as the race menu. */
#app.choosing #home {
  --block: min(49cqw, clamp(348px, 34.4cqw, 448px));
  --size: min(var(--block), 60cqh);
  --mid: 27.5%;
}
#app.choosing .badge {
  top: 6.7cqh;
}
#app.choosing .brand {
  left: var(--x);
}
#drivers {
  top: calc(var(--mid) + 4cqh);
  max-height: calc(94% - var(--mid));
  overflow-x: hidden;
  overscroll-behavior: contain;
}
#loginChoices {
  display: grid;
  gap: clamp(9px, 1.5cqh, 15px);
}
#loginTitle {
  font:
    700 clamp(21px, 2.05cqw, 29px) / 1.15 UI,
    sans-serif;
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 0 0 0.55cqh;
  color: #fff;
  letter-spacing: -0.02em;
  text-transform: none;
}
#loginTitle:after {
  content: '';
  height: 1px;
  flex: 1;
  background: linear-gradient(90deg, #a1b3cc75, transparent);
}
#loginChoices button {
  touch-action: manipulation;
}
#loginChoices button:focus-visible,
#localPanel button:focus-visible {
  outline: 2px solid #ffb453;
  outline-offset: -3px;
}
#loginChoices .provider {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  min-width: 0;
  min-height: clamp(47px, 7.25cqh, 61px);
  gap: clamp(11px, 1.13cqw, 17px);
  padding: 0 clamp(12px, 1.4cqw, 20px);
  border-radius: 9px;
  font:
    700 clamp(15px, 1.32cqw, 18px) UI,
    Arial,
    sans-serif;
  box-shadow: 0 5px 18px #01041229;
  transition:
    filter 0.14s ease,
    transform 0.12s ease;
  white-space: nowrap;
}
#loginChoices .provider:hover {
  filter: brightness(1.1);
}
#loginChoices .provider:active {
  transform: scale(0.98);
}
.provider svg {
  height: 1.45em;
  width: 1.45em;
  flex: none;
}
.provider svg.socialMark {
  stroke: none;
}
.provider small {
  margin-left: auto;
  font:
    400 clamp(12px, 1cqw, 14px) UI,
    Arial,
    sans-serif;
}
#googleChoice {
  background: #fff;
  color: #18202a;
  border: 1px solid #d2d8df;
}
#googleStatus {
  color: #4c586a;
}
#facebookChoice {
  background: #1161d8;
  color: #fff;
  border: 1px solid #4087ef;
}
#emailChoice {
  background: #16263cee;
  border: 1px solid #51647e;
  color: #fff;
}
#mailStatus {
  color: #c1d5ed;
}
#guestChoice {
  background: linear-gradient(110deg, #ff8923, #ffcb63);
  color: #190e04;
  border: 1px solid #ffb043;
  position: relative;
  overflow: hidden;
}
#guestChoice::after {
  content: '';
  position: absolute;
  right: 5%;
  width: 12px;
  height: 115%;
  transform: skew(-20deg);
  background: #fff3;
  box-shadow: 20px 0 #fff3;
}
#loginChoices #guestChoice {
  justify-content: center;
  font-size: clamp(17px, 1.5cqw, 21px);
  margin-top: 0.55cqh;
}
#namedChoice {
  gap: 9px;
  color: #fff;
  font-size: clamp(14px, 1.13cqw, 16px);
  font-weight: 700;
  min-height: clamp(36px, 5.6cqh, 50px);
  text-shadow: 0 1px 3px #030412;
}
#namedChoice svg {
  color: #ffc779;
  width: 1.2em;
  height: 1.2em;
}
#namedChoice:hover {
  color: #ffc779;
}
#providerHelp {
  display: grid;
  gap: 9px;
}
#app.rotated #drivers,
#app.rotated #accountModal,
#app.rotated .accountCard {
  touch-action: pan-x pan-y;
}
@container (height < 630px) {
  #app.choosing #home {
    --mid: 25%;
    --size: min(var(--block), 61cqh);
    --block: min(49cqw, clamp(332px, 39cqw, 414px));
  }
  #app.choosing .badge {
    top: 4cqh;
  }
  #drivers {
    top: calc(var(--mid) + 3cqh);
    max-height: calc(95% - var(--mid));
  }
  #loginChoices {
    gap: clamp(6px, 1.72cqh, 11px);
  }
  #loginTitle {
    font-size: clamp(19px, 4.2cqh, 23px);
    margin-bottom: 0;
  }
  #loginChoices .provider {
    min-height: clamp(38px, 10.6cqh, 51px);
    font-size: clamp(14px, 1.72cqw, 16px);
    padding: 0 13px;
    gap: 11px;
    border-radius: 8px;
  }
  #loginChoices #guestChoice {
    font-size: clamp(16px, 2cqw, 18px);
    margin-top: 0.4cqh;
  }
  #namedChoice {
    min-height: clamp(30px, 7.9cqh, 39px);
  }
}
@container (width < 720px) {
  #app.choosing #home {
    --block: min(59cqw, 330px);
  }
  #loginChoices .provider {
    font-size: 14px;
    gap: 9px;
    padding: 0 10px;
  }
  .provider small {
    font-size: 12px;
  }
}
@container (height < 385px) {
  #app.choosing #home {
    --mid: 22%;
    --size: min(57cqh, var(--block));
  }
  #app.choosing .badge {
    top: 2.3cqh;
  }
  #loginChoices {
    gap: 5px;
  }
  #loginChoices .provider {
    min-height: clamp(36px, 10.9cqh, 42px);
  }
  #drivers {
    max-height: 74%;
  }
}
@container (height < 343px) {
  #app.choosing .badge {
    display: none;
  }
  #app.choosing #home {
    --mid: 16%;
  }
  #drivers {
    top: 18%;
    max-height: 81%;
  }
  #loginTitle {
    display: none;
  }
}
@container (height < 295px) {
  #drivers {
    top: 0;
    max-height: 100%;
  }
  #loginChoices {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  #namedChoice {
    grid-column: 1/-1;
  }
  #loginChoices #guestChoice {
    margin: 0;
  }
}
@container (width < 535px) {
  #app.choosing #home {
    --block: min(89cqw, 324px);
  }
  #loginChoices .provider {
    padding: 0 9px;
    gap: 8px;
  }
  #app.choosing .shade {
    background: #010614ae;
  }
}
@container (width < 675px) and (height < 295px) {
  #loginChoices {
    grid-template-columns: 1fr;
  }
}
#driverForm {
  grid-template-columns: minmax(0, 1fr);
}
#driverForm > * {
  min-width: 0;
}
#driverForm .accessField,
#driverForm .loginActions {
  width: 100%;
}
#driverForm .loginActions button {
  min-width: 0;
}
@container (height < 295px) {
  #driverForm {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  #driverForm #mailField {
    grid-column: 1/-1;
  }
}
@container (width < 720px) {
  #driverForm .accessField {
    gap: 7px;
  }
}
@container (height < 360px) {
  #driverForm .accessField {
    height: 36px;
  }
  #localPanel .accessTabs button {
    font-size: 15px;
  }
}

/* Driver security */
#driverBar {
  display: flex;
  align-items: center;
  gap: 8px;
  left: var(--x);
  top: var(--sy);
  position: absolute;
}
#driverBar #switchDriver {
  position: static;
}
#security {
  gap: 6px;
  height: clamp(36px, 6cqh, 48px);
  padding: 0 14px;
  color: white;
  background: #0b1428dc;
  border: 1px solid #ffffff40;
  border-radius: 28px;
  font-size: clamp(14px, 1.15cqw, 18px);
  font-weight: 700;
}
#security svg,
#quickChoice svg {
  width: 1.15em;
  height: 1.15em;
  color: #ffc779;
}
#securityPanel,
#quickPanel {
  display: grid;
  gap: 9px;
}
#otherChoices {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  grid-column: 1/-1;
}
#quickChoice {
  min-height: 32px;
  font-weight: 700;
  gap: 7px;
  font-size: clamp(14px, 1.13cqw, 16px);
  text-shadow: 0 1px 3px #030412;
}
#quickChoice:before {
  content: '';
  height: 16px;
  width: 1px;
  background: #b1c6e778;
  margin-right: 7px;
}
#stopActivity {
  color: #ffc199 !important;
}
#loginChoices #namedChoice {
  gap: 6px;
}
#securityPanel button,
#quickPanel button {
  overflow-wrap: anywhere;
}
@container (height < 450px) {
  #driverBar {
    top: 3cqh;
    gap: 5px;
  }
  #driverBar #switchDriver,
  #security {
    padding: 0 9px;
    font-size: 14px;
    gap: 5px;
  }
  #securityPanel {
    gap: 6px;
  }
  #securityPanel button:not(#closeAccount) {
    min-height: 36px;
    padding: 7px 9px;
  }
}
@container (width < 730px) {
  #driverName {
    max-width: 13cqw;
  }
  #security {
    font-size: 13px;
    padding: 0 9px;
  }
  #security svg {
    display: none;
  }
  #otherChoices {
    gap: 7px;
  }
}
@container (width < 585px) {
  #security {
    padding: 0 8px;
    font-size: 12px;
  }
  #driverBar #switchDriver {
    padding: 0 6px;
  }
  #driverName {
    max-width: 12cqw;
  }
}

@container (height < 380px) {
  #loginChoices #namedChoice,
  #loginChoices #quickChoice {
    font-size: 13px;
  }
  #driverForm {
    gap: 4px;
  }
  #localPanel .accessTabs {
    margin-bottom: 5px;
  }
  #localPanel .accountLinks {
    margin-top: 0;
  }
}
@container (height < 295px) {
  #otherChoices #namedChoice {
    grid-column: auto;
  }
}
@container (width < 605px) {
  #driverBar #driverName {
    max-width: 10cqw;
  }
  #driverBar #switchDriver {
    gap: 4px;
  }
}

/* Entry controls stay reachable in a short landscape viewport. */
#loginChoices #guestChoice {
  margin-top: 0;
}
#hostedChoice {
  background: #f5f8ff;
  color: #101d32;
  border: 1px solid #fff;
}
#hostedChoice small {
  color: #394c68;
}
#hostedChoice svg {
  color: #145dae;
}
#shareChoice,
#shareRace {
  display: flex;
  align-items: center;
  gap: 8px;
  height: clamp(38px, 5.6cqh, 48px);
  border-radius: 28px;
  background: #09142bd9;
  color: #fff;
  border: 1px solid #b5c9e462;
  touch-action: manipulation;
}
#shareChoice {
  position: absolute;
  z-index: 2;
  right: var(--x);
  top: max(4cqh, env(safe-area-inset-top));
  padding: 0 16px;
  font-size: 16px;
  font-weight: 700;
}
#shareRace {
  width: clamp(36px, 5.6cqh, 48px);
  height: clamp(36px, 5.6cqh, 48px);
}
#shareChoice svg,
#shareRace svg {
  width: 19px;
  height: 19px;
  color: #ffc568;
}
#invitePanel,
#hostedPanel,
#leavePanel {
  display: grid;
  gap: 10px;
}
#invitePanel input {
  font-size: 14px;
}
#accountModal .onlineLink {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  text-align: center;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
  border-radius: 9px;
  text-decoration: none;
  color: #d1e6ff;
  border: 1px solid #90adc961;
  touch-action: manipulation;
}
#accountModal .onlineLink.accountGold {
  color: #1e0e00;
  background: linear-gradient(100deg, #ff9229, #ffcb63);
  border: 0;
}
#accountModal .onlineLink:focus-visible,
#shareChoice:focus-visible,
#shareRace:focus-visible {
  outline: 2px solid #ffc466;
  outline-offset: 2px;
}
#drivers {
  overflow-y: auto;
  touch-action: pan-y;
}
#app.choosing #drivers {
  padding-bottom: 3px;
}
#loginChoices .provider span {
  min-width: 0;
}
#loginChoices .provider small {
  padding-left: 3px;
}
@container (height < 435px) {
  #shareChoice {
    top: 2.7cqh;
    padding: 0 12px;
    font-size: 14px;
  }
  #hostedPanel,
  #invitePanel,
  #leavePanel {
    gap: 7px;
  }
}
@container (width < 715px) {
  #driverBar:has(#security:not([hidden])) #shareRace {
    display: none;
  }
  #shareChoice {
    padding: 0 10px;
    font-size: 14px;
  }
}
@container (width < 555px) {
  #driverBar #shareRace {
    display: none;
  }
  #shareChoice {
    gap: 3px;
    padding: 0 8px;
  }
  #loginChoices .provider {
    padding: 0 8px;
    font-size: 14px;
    gap: 6px;
  }
}
@container (height < 295px) {
  #app.choosing #drivers {
    padding-top: 42px;
  }
  #loginChoices {
    grid-template-columns: 1fr;
  }
  #shareChoice {
    top: 3px;
    height: 33px;
  }
}
`
  style.textContent += `
.enterKey { display:none }
@media (pointer:fine) and (min-width:920px) and (min-height:510px) {
  #app:not(.rotated) .enterKey {
    display:inline-flex; flex:none; align-items:center; justify-content:center;
    background:#fff3; color:#201506; border:1px solid #28140169; border-bottom-width:2px;
    font:700 12px/1.15 UI, sans-serif; text-transform:none; padding:4px 7px; border-radius:5px;
    letter-spacing:0; position:relative; z-index:1
  }
  #start .enterKey { transform:skew(11deg) }
  #app.loading #start .enterKey { display:none }
}
#app button:focus-visible { outline: 3px solid #8be7ff; outline-offset: 3px }
`
  document.head.append(style)
  document.body.insertAdjacentHTML('afterbegin', layout)
}
