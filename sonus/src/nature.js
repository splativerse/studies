// Adapted from Matthias Humt, Nature sounds (MIT), 44205bc. See ../NATURE-SOUNDS-LICENSE.txt.
import { spectra } from './spectra.js'
const stats = {"wind":{"spread":[0,8.28,13.74,7.46,3.83,4.05],"mods":[[0.73,1.05,0.87,0.31,0.16,0.13],[0.92,0.67,0.46,0.24,0.17,0.1],[1.13,0.64,0.56,0.22,0.15,0.12],[1.49,0.77,0.43,0.19,0.13,0.09],[1.56,0.62,0.34,0.18,0.14,0.08],[1.07,0.45,0.28,0.16,0.19,0.17],[0.75,0.59,0.37,0.23,0.16,0.13],[0.7,0.68,0.44,0.26,0.19,0.16],[0.64,0.75,0.43,0.28,0.26,0.21],[0.51,0.55,0.43,0.27,0.23,0.23],[0.27,0.3,0.22,0.15,0.12,0.1],[0.1,0.05,0.04,0.03,0.02,0.02]],"coherence":[0.71,0.81,0.84,0.83,0.81,0.77,0.71,0.63,0.5,0.37,0.31,0.22,0.21,0.17,0.15,0.18,0.18,0.15,0.12,0.08,0.04,0.01,0,0,0,0,0,0,0,0,0,0.01],"timing":[]},"waves":{"spread":[0,17.46,4.68,4.07,2.3,3.29],"mods":[[3.11,2.53,1.5,0.31,0.17,0.2],[3.82,6.49,2.11,0.66,0.56,0.37],[3.79,4.15,1.39,0.61,0.56,0.37],[3.05,3.96,1.18,0.58,0.38,0.29],[2.39,2.23,1.05,0.51,0.35,0.21],[2.78,1.75,0.77,0.51,0.36,0.26],[2.19,1.57,0.73,0.55,0.35,0.26],[1.92,1.19,0.59,0.46,0.37,0.3],[1.44,0.97,0.55,0.46,0.39,0.29],[0.9,0.62,0.37,0.31,0.26,0.25],[0.38,0.31,0.19,0.15,0.13,0.11],[0.1,0.05,0.03,0.03,0.03,0.02]],"coherence":[0.62,0.61,0.65,0.68,0.76,0.7,0.64,0.57,0.52,0.48,0.38,0.23,0.24,0.21,0.19,0.15,0.12,0.13,0.1,0.09,0.08,0.05,0.02,0,0,0,0.04,0.09,0.1,0.09,0.05,0.08],"timing":[6.05,0.38,0.45]},"rain":{"spread":[0,18.72,17.56,8.64,13.06,7.4],"mods":[[0.37,0.87,0.55,0.25,0.14,0.07],[0.36,1.05,0.43,0.26,0.13,0.07],[0.49,0.81,0.5,0.27,0.16,0.1],[0.91,0.68,0.58,0.41,0.23,0.14],[2.27,0.94,0.65,0.53,0.24,0.16],[3.41,1.14,0.9,0.67,0.35,0.27],[5.13,1.67,1.37,0.93,0.42,0.38],[5.71,1.88,1.5,0.98,0.49,0.42],[7.61,2.4,1.93,1.37,0.69,0.59],[7.16,1.91,1.66,1.15,0.58,0.5],[3.62,1.02,0.89,0.53,0.27,0.22],[0.42,0.13,0.12,0.09,0.05,0.04]],"coherence":[0.41,0.62,0.68,0.72,0.74,0.77,0.79,0.82,0.82,0.79,0.75,0.69,0.64,0.6,0.6,0.59,0.54,0.53,0.48,0.43,0.32,0.2,0.14,0.12,0.09,0.03,0,0,0.05,0.01,0,0.01],"timing":[]}}
const model = Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,{ ...v, colour:spectra[k] }]))
const LAYERS = {"wind":["original","open","mountain","forest"],"waves":["swell","breakers"],"rain":["distant","drops","plinks","heavy","leaves","tent","roof","metal"],"storm":["thunder"]}
const BALANCE = {"original":-6,"open":-5,"mountain":-9,"forest":-6,"swell":0,"breakers":0,"distant":-1,"drops":4,"plinks":6,"heavy":3,"leaves":3,"tent":3,"roof":4,"metal":4,"thunder":1}

// Each stem has its own random stream, Gaussian table and running state.
export function createEngine(rng, sampleRate, layer) {
  const N = 2048, HOP = 512, HALF = N / 2, BANDS = 32, LEVELS = 10, COMPS = 6, MODS = 12;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const uniform = (lo, hi) => lo + (hi - lo) * rng();
  const logUniform = ([lo, hi]) => lo * (hi / lo) ** rng();
  const smoothstep = (x) => x * x * (3 - 2 * x);

  const GAUSS = Float32Array.from({ length: 65536 }, () =>
    Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()));
  let state = (rng() * 2 ** 32) | 1;
  function gauss() {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return GAUSS[state & 65535];
  }

  const SINE = Float32Array.from({ length: 4097 }, (_, i) => Math.sin((2 * Math.PI * i) / 4096));
  /** Sine of an angle in turns (at least 0); much faster than Math.sin, above all on phones. */
  function sine(turns) {
    const at = turns * 4096, i = Math.floor(at), low = SINE[i & 4095];
    return low + (SINE[(i & 4095) + 1] - low) * (at - i);
  }

  /** Random walk that is pulled back to 0, with unit spread and a memory of `seconds`. */
  class Drift {
    constructor(seconds, dt) {
      this.keep = Math.exp(-dt / seconds);
      this.kick = Math.sqrt(1 - this.keep ** 2);
      this.value = gauss();
    }
    next() { return (this.value = this.value * this.keep + this.kick * gauss()); }
  }

  /** Like Drift but without jitter: a curve that changes smoothly over about `seconds`. */
  class Smooth {
    constructor(seconds, dt) {
      this.drift = new Drift(0.35 * seconds, dt);
      this.follow = 1 - Math.exp(-dt / (0.35 * seconds));
      this.value = this.drift.value / Math.SQRT2;
    }
    next() {
      this.value += (this.drift.next() - this.value) * this.follow;
      return this.value * Math.SQRT2;
    }
  }
  /** Calm, ramp up, strong, ramp down, forever; every length and height is random. */
  class Tide {
    constructor(calm, strong, ramp) {
      Object.assign(this, { calm, strong, ramp, from: uniform(0.1, 0.8), rising: rng() < 0.5, age: 0 });
      this.plan();
      this.age = rng() * (this.hold + this.move);
    }
    plan() {
      this.hold = logUniform(this.rising ? this.calm : this.strong);
      this.move = logUniform(this.ramp);
      this.to = this.rising ? uniform(0.6, 1) : uniform(0, 0.3);
    }
    next(dt) {
      this.age += dt;
      if (this.age >= this.hold + this.move) {
        this.from = this.to;
        this.rising = !this.rising;
        this.age = 0;
        this.plan();
      }
      return this.from + (this.to - this.from) * smoothstep(clamp((this.age - this.hold) / this.move, 0, 1));
    }
  }

  /** Band fluctuations with the measured strength per speed, in dB. */
  class Flutter {
    constructor(mods, dt) {
      this.parts = [];
      for (let m = 0; m < MODS; m++) {
        const lo = 0.1 * 120 ** (m / MODS), hi = 0.1 * 120 ** ((m + 1) / MODS);
        const keep = Math.exp(-Math.PI * (hi - lo) * dt), turn = Math.PI * (lo + hi) * dt;
        const kick = Math.sqrt(1 - keep * keep);
        for (let c = 0; c < COMPS; c++) {
          this.parts.push({ c, amp: Math.sqrt(mods[m][c]), cos: keep * Math.cos(turn), sin: keep * Math.sin(turn), kick, x: gauss(), y: gauss() });
        }
      }
      this.out = new Float64Array(BANDS);
      this.sum = new Float64Array(COMPS);
    }
    next(basis) {
      this.sum.fill(0);
      for (const p of this.parts) {
        const x = p.x * p.cos - p.y * p.sin + p.kick * gauss();
        p.y = p.x * p.sin + p.y * p.cos + p.kick * gauss();
        p.x = x;
        this.sum[p.c] += p.amp * x;
      }
      for (let b = 0; b < BANDS; b++) {
        let v = 0;
        for (let c = 0; c < COMPS; c++) v += basis[b][c] * this.sum[c];
        this.out[b] = v;
      }
      return this.out;
    }
  }

  const unit = (grain) => {
    let energy = 0;
    for (let i = 0; i < grain.length; i++) energy += grain[i] * grain[i];
    const scale = 1 / Math.sqrt(energy);
    for (let i = 0; i < grain.length; i++) grain[i] *= scale;
    return grain;
  };

  /** Soft-edged drops: noise between `low` and `high` Hz that fades within `length` seconds, plus a faint `echo`. */
  function taps(rate, low, high, length, attack = 0.0008, echo = 0, count = 150) {
    const pole = (f) => 1 - Math.exp((-2 * Math.PI * f) / rate), up = pole(high), down = pole(low);
    return Array.from({ length: count }, () => {
      const fade = uniform(...length), out = new Float32Array(Math.min(N + HOP, Math.ceil((echo ? 0.09 : 7 * fade) * rate)));
      const rise = Math.exp(-1 / rate / attack), fall = Math.exp(-1 / rate / fade), linger = Math.exp(-1 / rate / 0.02);
      let a = 0, b = 0, c = 0, late = 1, loud = 1, rest = echo;
      for (let i = 0; i < out.length; i++) {
        a += up * (gauss() - a);
        b += up * (a - b);
        c += down * (b - c);
        out[i] = (b - c) * (1 - late) * (loud + rest);
        late *= rise;
        loud *= fall;
        rest *= linger;
      }
      return unit(out);
    });
  }

  /** Drops on something that sounds itself: a dull tap plus `body` times a short ring of a few of the pitches `modes`. */
  function hits(rate, tap, modes, ring, body) {
    return taps(rate, ...tap).map((dull) => {
      const fade = uniform(...ring), out = new Float32Array(Math.min(N + HOP, Math.ceil(6 * fade * rate)));
      for (let n = 0; n < 3; n++) {
        const step = (2 * Math.PI * modes[Math.floor(rng() * modes.length)] * uniform(0.98, 1.02)) / rate, rise = Math.exp(-1 / rate / 0.0012), fall = Math.exp(-1 / rate / (fade * uniform(0.6, 1)));
        let late = 1, loud = uniform(0.3, 1);
        for (let i = 0; i < out.length; i++) {
          out[i] += loud * Math.sin(step * i) * (1 - late) * (1 - i / out.length);
          late *= rise;
          loud *= fall;
        }
      }
      const ringing = unit(out), long = ringing.length > dull.length ? ringing : dull;
      const sum = new Float32Array(long.length);
      for (let i = 0; i < dull.length; i++) sum[i] = dull[i];
      for (let i = 0; i < ringing.length; i++) sum[i] += body * ringing[i];
      return unit(sum);
    });
  }

  /** Drops on leaves: a soft tap, often followed by smaller ones from the leaves below. */
  function patter(rate, high) {
    const single = taps(rate, 380, high, [0.002, 0.0045], 0.0016, 0.1);
    return single.map((first) => {
      const out = new Float32Array(N + HOP);
      out.set(first.subarray(0, out.length));
      for (let n = Math.floor(3 * rng()); n > 0; n--) {
        const at = Math.floor(uniform(0.012, 0.045) * rate), loud = uniform(0.15, 0.5), next = single[Math.floor(single.length * rng())];
        for (let i = 0; i < next.length && at + i < out.length; i++) out[at + i] += loud * next[i];
      }
      return unit(out);
    });
  }

  /** Drops falling into water: short rings of fixed pitch; low ones are longer and louder. */
  function bubbles(rate, low, high) {
    return Array.from({ length: 150 }, () => {
      const pitch = logUniform([low, high]), fade = 0.005 * (800 / pitch) ** 0.6 * uniform(0.6, 1.5);
      const out = new Float32Array(Math.min(N, Math.ceil(6 * fade * rate)));
      for (let i = 0; i < out.length; i++) {
        const t = i / rate;
        out[i] = Math.sin(2 * Math.PI * pitch * t) * (1 - Math.exp(-t / 0.001)) * Math.exp(-t / fade);
      }
      const weight = (800 / pitch) ** 0.4;
      return unit(out).map((v) => v * weight);
    });
  }

  /** Random crooked line from `a` to `b` (points in km), made by shifting the middle of ever shorter pieces. */
  function crooked(a, b, rough = 0.16) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (length < 0.04) return [a];
    const middle = a.map((v, i) => (v + b[i]) / 2 + rough * length * 0.6 * gauss());
    return [...crooked(a, middle, rough), ...crooked(middle, b, rough)];
  }

  /** Shock waves of lightning (a jump up, a slide down, a jump back), from short and sharp to long and dull. */
  function shocks(rate) {
    return Array.from({ length: 24 }, (_, n) => {
      // Even the sharpest shock needs several samples across its edge at 6 kHz.
      const long = 0.0045 * 2 ** (n / 7), soft = 0.00036 + 0.00012 * 2 ** (n / 4), edge = (t) => 1 / (1 + Math.exp((-1.7 * t) / soft));
      const wave = Float32Array.from({ length: Math.ceil((long + 6 * soft) * rate) }, (_, i) => {
        const t = i / rate - 3 * soft;
        return (1 - 2 * clamp(t / long, 0, 1)) * edge(t) * edge(long - t);
      });
      const mean = wave.reduce((a, b) => a + b, 0) / wave.length;
      return unit(wave.map((v) => v - mean));
    });
  }

  /**
   * One flash and its thunder. Every piece of the channel sends out its own shock wave, which arrives as late as its distance
   * demands: many at once are a clap, one after another they roll. Trees, ground and air scatter each of them into many small
   * ones; without that it sounds like wind hitting a microphone. Hills and clouds throw them back, ever duller. Lengths in km.
   */
  class Strike {
    /** `waves`: the `shocks` at `rate`, which is also the sample rate of the finished `sound`. */
    constructor({ waves, rate, distance, power, pan, brightness }) {
      const inCloud = rng() < 0.25 + 0.02 * distance; // never reaches the ground: a glow and a soft roll
      const top = [uniform(-1, 1) * (0.3 + 0.6 * power), distance + uniform(-0.4, 0.4), uniform(2.2, 3.6)];
      const lines = []; // [points, loudness]
      if (!inCloud) {
        const trunk = crooked(top, [0, distance, 0]);
        lines.push([trunk, 1]);
        for (let n = Math.round(uniform(1, 3) + 5 * power); n > 0; n--) {
          const from = trunk[Math.floor(uniform(0.1, 0.75) * trunk.length)], long = uniform(0.3, 1.3) * (0.5 + 0.7 * power), side = uniform(0.4, 1.1) * (rng() < 0.5 ? -1 : 1);
          lines.push([crooked(from, [from[0] + side * long, from[1] + uniform(-0.4, 0.4) * long, Math.max(0.15, from[2] - 0.75 * long)]), 0.35]);
        }
      }
      for (let n = inCloud ? 3 : 2; n > 0; n--) {
        const long = uniform(1, 3) * (0.5 + power), turn = uniform(0, 2 * Math.PI);
        lines.push([crooked(top, [top[0] + long * Math.cos(turn), Math.max(0.3, top[1] + long * Math.sin(turn)), top[2] + uniform(-0.3, 0.6)]), 0.45]);
      }
      const strokes = [[0, 1]]; // the same channel often lights up again
      while (strokes.length < 4 && rng() < 0.35 + 0.25 * power) strokes.push([strokes.at(-1)[0] + uniform(0.04, 0.13), uniform(0.3, 0.8)]);
      const delay = Math.min(...lines.flatMap(([points]) => points.map((point) => Math.hypot(...point)))) / 0.343; // seconds until it is heard
      this.flash = { distance, power, pan, inCloud, strokes, delay, lines: lines.map(([points, loud]) => ({ loud, points: points.map(([x, , z]) => [x, z]) })) };

      // the air swallows high tones on the way
      const dull = 1.5 * Math.log2(1 + distance) - 3 * brightness, hits = []; // [seconds after the first, loudness, pan, dullness]
      let energy = 0;
      for (const [points, loud] of lines) {
        for (let n = 1; n < points.length; n++) {
          const from = points[n - 1], step = points[n].map((v, i) => v - from[i]), long = Math.hypot(...step);
          for (let k = 0; k < 3; k++) {
            const u = (k + rng()) / 3;
            const point = from.map((v, i) => v + step[i] * u), far = Math.hypot(...point);
            const along = point.reduce((sum, v, i) => sum + v * step[i], 0) / (far * long); // loudest at right angles to the channel
            const level = (loud * (1.15 - along * along) * Math.exp(0.5 * gauss())) / far;
            energy += level * level;
            hits.push([Math.max(0, far / 0.343 - delay), level, pan + (0.7 * point[0]) / far, dull + 0.8 * (far - distance)]);
          }
        }
      }
      // far thunder is quieter, but by less than in reality, or one would never hear it next to the rain
      this.loud = (inCloud ? 0.8 : 1) * (0.4 + 0.6 * power) * (1 + distance / 1.5) ** -0.3;
      Object.assign(this, { rate, dull, wait: delay, at: 0, work: this.build(waves, rate, dull, hits, energy) });
    }
    /** Compute the `sound` in small steps, one per `work.next()`, so that slow phones can do it while the thunder is on its way. */
    *build(waves, rate, dull, hits, energy) {
      const count = Math.floor(26 * rate), sound = [new Float32Array(count), new Float32Array(count)];
      const add = (seconds, loud, side, dullness) => {
        const wave = waves[clamp(Math.round(dullness + uniform(-2.5, 2.5)), 0, waves.length - 1)], start = Math.floor(seconds * rate);
        const angle = ((clamp(side, -1, 1) + 1) * Math.PI) / 4, end = Math.min(wave.length, count - start);
        const l = loud * Math.cos(angle), r = loud * Math.sin(angle);
        for (let i = 0; i < end; i++) { sound[0][start + i] += l * wave[i]; sound[1][start + i] += r * wave[i]; }
      };
      // Distance and orientation already weight every hit. A later bend
      // can produce a stronger clap than the closest part of the channel.
      for (const [n, [at, level, side, dullness]] of hits.entries()) {
        if (n % 200 === 199) yield;
        add(at, 0.5 * level, side, dullness);
        for (let n = 0; n < 8; n++) {
          const late = -0.09 * Math.log(1 - rng());
          add(at + late, 0.33 * level, side + uniform(-0.4, 0.4), dullness + 1 + 6 * late);
        }
      }
      for (let late = 0.25; late < 21; late += uniform(0.4, 2.2)) { // one echo after another
        yield;
        const loud = 0.64 * 10 ** ((-19 - 0.8 * late + 6 * clamp(gauss(), -2, 1.5)) / 20), side = uniform(-0.9, 0.9);
        for (const [at, level] of hits) {
          for (let n = 0; n < 3; n++) add(at + late + 0.4 * (1 + late) * rng() ** 2, level * loud, side + uniform(-0.3, 0.3), dull + 2 + 0.35 * late);
        }
      }
      for (let at = 0.1; at < 23; at += uniform(0, 0.006)) add(at, Math.sqrt(energy) * 10 ** ((-46 - 0.8 * at) / 20), uniform(-1, 1), dull + 3 + 0.35 * at); // and from everywhere
      yield;
      this.even(sound, rate);
      this.sound = sound;
    }
    /** Bring the loudest moment to 1 and the long tail closer to it, slowly enough to leave every clap its punch. */
    even([left, right], rate) {
      const size = Math.round(0.1 * rate), power = [];
      for (let i = 0; i < left.length; i += size) {
        let sum = 0;
        for (let k = i; k < Math.min(left.length, i + size); k++) sum += left[k] ** 2 + right[k] ** 2;
        power.push(sum / (2 * size));
      }
      const around = (reach) => power.map((_, n) => { let sum = 0; for (let k = -reach; k <= reach; k++) sum += power[n + k] ?? 0; return sum / (2 * reach + 1); });
      const top = Math.sqrt(Math.max(...around(1))), slow = around(5), most = Math.max(...slow);
      const gain = slow.map((v, n) => (Math.max(v / most, 1e-4) ** -0.08 * Math.min(1, (slow.length - 1 - n) / 40)) / top); // the last 4 s fade out
      for (let i = 0; i < left.length; i++) {
        const n = Math.floor(i / size), g = gain[n] + ((gain[n + 1] ?? 0) - gain[n]) * (i / size - n);
        left[i] *= g; right[i] *= g;
      }
    }
    /** Seconds until the loud part is over. */
    get left() { return this.wait + Math.max(0, 10 - this.at / this.rate); }
  }
  const AUDIBLE = 0.003, MASTER = 0.17;
  /** Sound profiles hold the power of a layer at this many pitches, evenly spaced by ear between 35 and 12000 Hz. */
  const POINTS = 48, pointPitch = (p) => 35 * (12000 / 35) ** (p / (POINTS - 1));
  /** Power passed between the pitches `low` and `high`; all pitches are logarithms of Hz. */
  const between = (x, low, high, steep) => 1 / ((1 + Math.exp(2 * steep * (low - x))) * (1 + Math.exp(2 * steep * (x - high))));

  class Engine {
    constructor() {
      this.rate = sampleRate;
      this.dt = HOP / sampleRate;
      const silent = () => Object.fromEntries(Object.values(LAYERS).flat().map((layer) => [layer, 0]));
      this.params = {
        ...silent(),
        strength: 0.25, swing: 1.4, pace: 1, spacing: 6.5, brightness: -0.25, width: 1,
        lightning: 0, strikes: 2, distance: 4, power: 0.5, // strikes per minute, distance in km; lightning is only seen, never heard
      };
      this.volume = silent(); // follows the levels in `params` smoothly
      this.centres = Array.from({ length: BANDS }, (_, b) => 50 * 300 ** ((b + 0.5) / BANDS));
      this.basis = this.centres.map((_, b) => Array.from({ length: COMPS }, (_, c) =>
        Math.cos((Math.PI * (b + 0.5) * c) / BANDS) * Math.sqrt((c ? 2 : 1) / BANDS)));
      this.binBand = new Int32Array(HALF);
      this.binFrac = new Float32Array(HALF);
      this.binRoll = new Float32Array(HALF);
      this.binFreq = Float64Array.from({ length: HALF }, (_, k) => (k * sampleRate) / N);
      this.binTint = new Float64Array(HALF); // tone balance for the `tintedFor` brightness
      this.tintedFor = NaN;
      this.echo = new Float64Array(HALF);
      this.held = [new Float32Array(HOP), new Float32Array(HOP)];
      this.heldPeak = 0;
      this.limit = 1;
      for (let k = 1; k < HALF; k++) {
        const f = (k * sampleRate) / N;
        const pos = clamp((Math.log(f / 50) / Math.log(300)) * BANDS - 0.5, 0, BANDS - 1.001);
        this.binBand[k] = Math.floor(pos);
        this.binFrac[k] = pos % 1;
        this.binRoll[k] = (1 / (1 + (70 / f) ** 4)) * (f > 14000 ? (14000 / f) ** 4 : 1);
      }
      this.binWall = this.binFreq.map((f) => 0.5 / (1 + (f / 1500) ** 2) ** 2); // rock swallows high sounds
      // Spectra are smooth: they're worked out at these bins, about 5% apart, with straight lines in between.
      const knots = [1];
      while (knots.at(-1) < HALF - 1) knots.push(Math.min(HALF - 1, knots.at(-1) + Math.max(1, Math.floor(knots.at(-1) / 20))));
      this.knots = Int32Array.from(knots);
      this.knotPitch = Float64Array.from(knots, (k) => Math.log(this.binFreq[k]));
      this.knotPower = new Float64Array(knots.length);
      this.knotShared = new Float64Array(knots.length);
      // sound profiles, only worked out while someone looks at them
      this.watched = false;
      this.profile = Object.fromEntries(Object.keys(this.volume).map((layer) => [layer, new Float32Array(POINTS)]));
      this.tap = undefined; // the profile that the noise being added belongs to
      this.tracks = {}; // the last N samples of layers made without noise shaping
      this.points = Array.from({ length: POINTS }, (_, p) => {
        const pitch = pointPitch(p), low = (pointPitch(p - 0.5) * N) / sampleRate, high = (pointPitch(p + 0.5) * N) / sampleRate, bin = Math.max(1, Math.floor((pitch * N) / sampleRate));
        const knot = clamp(knots.findIndex((k) => k > (pitch * N) / sampleRate), 1, knots.length - 1);
        return { pitch, low, high, bin, part: Math.max(0, (pitch * N) / sampleRate - bin), knot, share: clamp(((pitch * N) / sampleRate - knots[knot - 1]) / (knots[knot] - knots[knot - 1]), 0, 1), bins: high - low };
      });
      this.flashes = []; // lightning since the last look
      this.window = Float32Array.from({ length: N }, (_, i) => Math.sin((Math.PI * i) / N));
      this.cos = Float64Array.from({ length: HALF }, (_, i) => Math.cos((2 * Math.PI * i) / N));
      this.sin = Float64Array.from({ length: HALF }, (_, i) => Math.sin((2 * Math.PI * i) / N));
      this.re = new Float64Array(N);
      this.im = new Float64Array(N);
      this.ll = new Float64Array(HALF);
      this.rr = new Float64Array(HALF);
      this.lr = new Float64Array(HALF);
      this.db = new Float64Array(BANDS);
      this.tail = [new Float32Array(2 * N), new Float32Array(2 * N)];
      this.out = [new Float32Array(HOP), new Float32Array(HOP)];
      this.kinds = {};
      for (const [name, stats] of Object.entries(model)) this.kinds[name] = this.prepare(stats);
      this.kinds.storm = {
        tint: [], tone: new Float64Array(BANDS), strikes: [], wait: 0, cell: new Smooth(200, this.dt), heard: false,
        waves: shocks(sampleRate / 8), shapes: [], // thunder is so dull that an eighth of the samples will do
      };
      this.setupScene();
    }

    /** Add running state: the tone colour wanders around the average by the typical `spread`. */
    prepare(stats) {
      const kind = { ...stats, tint: stats.spread.map(() => new Drift(150, this.dt)), tone: new Float64Array(BANDS) };
      // unit loudness at three quarters intensity
      let power = 0;
      for (let k = 1; k < HALF; k++) {
        const b = this.binBand[k];
        power += this.binRoll[k] * 10 ** (kind.colour[7][b] / 10);
      }
      kind.offset = -10 * Math.log10(power);
      // single waves are modelled as events, so keep only flutter faster than about 2 Hz
      kind.quick = kind.mods.map((row, m) => row.map((v) => (m < 7 ? 0 : 0.4 * v)));
      return kind;
    }

    setupScene() {
      const slow = [[10, 150], [8, 90], [6, 40]];
      const { wind, waves, rain } = this.kinds;
      const source = (kind, pan, tilt, gain, local, mods = kind.mods) => ({
        pan, tilt, gain, local: new Tide(...local), wander: new Drift(4, this.dt), roar: new Drift(9, this.dt), rustle: new Drift(3, this.dt), sway: new Drift(25, this.dt), flutter: new Flutter(mods, this.dt),
      });
      const gusts = [[4, 25], [3, 12], [2, 7]], showers = [[10, 60], [8, 40], [5, 20]];
      wind.tide = new Tide(...slow);
      wind.direction = new Drift(60, this.dt);
      wind.past = new Float32Array(Math.ceil(12 / this.dt)); // gusts reach each group of trees at a different time
      wind.at = 0;
      wind.past.fill(wind.tide.next(0));
      wind.sources = [source(wind, -0.85, 0, -4, gusts), source(wind, -0.3, -5, -5, gusts), source(wind, 0.35, -2, -4, gusts), source(wind, 0.9, -4, -4, gusts)];
      const place = (pan, more = {}) => ({
        pan, ...more, local: new Tide(...gusts), gust: new Smooth(2.5, this.dt), flurry: new Smooth(0.6, this.dt), eddy: new Smooth(1.2, this.dt),
        wobble: new Smooth(0.8, this.dt), turn: new Smooth(5, this.dt), swish: new Smooth(0.12, this.dt), brush: new Smooth(0.4, this.dt), moving: 0,
      });
      wind.open = [place(-0.7), place(0), place(0.7)];
      wind.gaps = [[-0.9, 210], [-0.5, 340], [0.1, 270], [0.5, 460], [0.9, 610]].map(([pan, pitch]) => place(pan, { pitch, narrow: uniform(0.09, 0.14) }));
      wind.trees = [[-0.95, 1], [-0.55, 0.7], [-0.15, 1.2], [0.25, 0.8], [0.6, 1.1], [0.95, 0.75]].map(([pan, size]) => place(pan, { size }));
      waves.tide = new Tide(...slow);
      waves.far = source(waves, 0, -6, -23, showers, waves.quick);
      waves.wait = 0;
      waves.period = new Smooth(60, this.dt); // the beat itself slowly speeds up and slows down
      waves.groups = new Smooth(50, this.dt); // several bigger waves in a row, then smaller ones
      waves.breakers = [];
      rain.tide = new Tide(...slow);
      rain.local = new Tide(...showers);
      rain.sides = [[-0.6, new Smooth(4, this.dt)], [0.6, new Smooth(4, this.dt)]];
      if (layer === "drops") rain.dark = taps(this.rate, 180, 900, [0.004, 0.011], 0.002, 0.12);
      if (layer === "drops" || layer === "distant") rain.bright = taps(this.rate, 300, 2200, [0.003, 0.008], 0.0015, 0.12);
      if (layer === "heavy") rain.heavy = taps(this.rate, 120, 1200, [0.006, 0.014], 0.002, 0.15);
      if (layer === "plinks") rain.plinks = bubbles(this.rate, 700, 2600);
      if (layer === "swell" || layer === "breakers") waves.foam = bubbles(this.rate, 700, 2400); // bursting foam and gurgling water, which no wind ever does
      if (layer === "swell" || layer === "breakers") waves.gurgle = bubbles(this.rate, 260, 900);
      // What the drops hit, after the measured recordings. `bed`: countless drops as noise between two pitches and its share,
      // `each`: drops per second in light and heavy rain, `variety`: how much their loudness differs.
      const sheet = Array.from({ length: 14 }, () => logUniform([620, 2300])); // one piece of metal keeps its pitches
      const surface = (bed, share, each, variety, bank) => {
        const [low, high] = bed.map(Math.log);
        let sum = 0;
        for (let k = 1; k < HALF; k++) sum += this.binRoll[k] * between(Math.log(this.binFreq[k]), low, high, 0.9);
        return { low, high, share: share / sum, each, variety, dark: bank(0.75), bright: bank(1.5) };
      };
      rain.surfaces = {
        leaves: layer === "leaves" && surface([500, 2600], 1.2, [8, 60], 0.7, (tone) => patter(this.rate, 2600 * tone)),
        tent: layer === "tent" && surface([200, 1500], 0.8, [10, 70], 0.65, (tone) => hits(this.rate, [220, 1500 * tone, [0.0025, 0.005], 0.001], [130, 165, 210, 260, 330], [0.006, 0.011], 0.6)),
        roof: layer === "roof" && surface([110, 900], 1.6, [10, 60], 0.6, (tone) => hits(this.rate, [150, 950 * tone, [0.003, 0.006], 0.002], [95, 130, 180, 240], [0.006, 0.012], 0.5)),
        metal: layer === "metal" && surface([600, 1900], 1, [8, 45], 0.7, (tone) => hits(this.rate, [500, 1700 * tone, [0.002, 0.004], 0.001], sheet, [0.008, 0.018], 1.1)),
      };
    }

    level(raw) {
      const { strength, swing } = this.params;
      // soft floor: quiet stretches keep moving instead of sticking at the minimum
      return Math.min(1, 0.08 * Math.log1p(Math.exp((strength + (raw - 0.5) * swing) / 0.08)));
    }

    /** Add one source; `low` and `high` are its intensities below and above about 1.5 kHz, `cut` removes what lies below it. */
    add(kind, low, high, extraDb, tilt, pan, flutter, cut = 0) {
      const { brightness, width } = this.params;
      for (let b = 0; b < BANDS; b++) {
        const f = this.centres[b], up = 1 / (1 + (1500 / f) ** 2);
        const at = clamp(low + (high - low) * up, 0, 1) * (LEVELS - 1.001), i = Math.floor(at), frac = at - i;
        const v = kind.colour[i][b] * (1 - frac) + kind.colour[i + 1][b] * frac;
        this.db[b] = v + kind.tone[b] + flutter[b] + tilt * up + 3 * brightness * Math.log2(f / 700) + extraDb + kind.offset - 10 * Math.log10(1 + (cut / f) ** 4);
      }
      const angle = ((clamp(pan * width, -1, 1) + 1) * Math.PI) / 4;
      const left = Math.SQRT2 * Math.cos(angle), right = Math.SQRT2 * Math.sin(angle);
      const { knots, knotPower, knotShared } = this;
      for (let n = 0; n < knots.length; n++) {
        const b = this.binBand[knots[n]], t = this.binFrac[knots[n]];
        knotPower[n] = Math.exp((this.db[b] * (1 - t) + this.db[b + 1] * t) * 0.2302585);
        knotShared[n] = left * right * (1 - (1 - kind.coherence[b]) * Math.min(1, width));
      }
      this.lay(left * left, right * right, this.binRoll, false);
    }

    /** Remember what a layer without noise shaping adds, for its profile. */
    track(layer, block, gain) {
      const track = (this.tracks[layer] ??= new Float32Array(N));
      for (let i = 0; i < HOP; i++) track[N - HOP + i] += gain * block[i];
    }

    /** The average profile of every layer since the last call, one after the other in the order of LAYERS. */
    look(blocks) {
      const out = new Float32Array(Object.keys(this.profile).length * POINTS), waiting = Object.keys(this.tracks);
      const { re, im, window } = this;
      while (waiting.length) { // two layers fit into one transform
        const pair = waiting.splice(0, 2), [a, b] = pair.map((layer) => this.tracks[layer]);
        for (let i = 0; i < N; i++) { re[i] = a[i] * window[i]; im[i] = b ? b[i] * window[i] : 0; }
        this.transform();
        pair.forEach((layer, second) => {
          const sums = (this.sums ??= new Float64Array(HALF + 1)), target = this.profile[layer];
          for (let k = 1; k < HALF; k++) {
            const x = second ? im[k] + im[N - k] : re[k] + re[N - k], y = second ? re[N - k] - re[k] : im[k] - im[N - k];
            sums[k + 1] = sums[k] + (x * x + y * y) / (N * N);
          }
          const until = (bin) => { const k = Math.min(HALF - 1, Math.floor(bin + 0.5)); return sums[k] + (sums[k + 1] - sums[k]) * (bin + 0.5 - k); };
          this.points.forEach(({ low, high }, p) => { target[p] = blocks * Math.max(0, until(high) - until(low)); });
          if (sums[HALF] < 1e-12) delete this.tracks[layer]; // silent again
        });
      }
      Object.values(this.profile).forEach((profile, n) => {
        for (let p = 0; p < POINTS; p++) out[n * POINTS + p] = (MASTER ** 2 * profile[p]) / blocks;
        profile.fill(0);
      });
      return out;
    }

    /** Add noise with the power `knotPower` (times `tone` of each bin), of which `knotShared` is the same in both ears. */
    lay(left, right, tone, echo) {
      const { knots, knotPower, knotShared, ll, rr, lr, tap } = this;
      if (tap) {
        for (let p = 0; p < POINTS; p++) {
          const { knot, share, bins, bin, part } = this.points[p];
          tap[p] += 0.5 * (left + right) * bins * (tone[bin] * (1 - part) + tone[bin + 1] * part) * (knotPower[knot - 1] * (1 - share) + knotPower[knot] * share);
        }
      }
      for (let n = 1; n < knots.length; n++) {
        const from = knots[n - 1], to = knots[n], shared = knotShared[n - 1];
        let value = knotPower[n - 1];
        const slope = (knotPower[n] - value) / (to - from);
        if (value < 1e-13 && knotPower[n] < 1e-13) continue;
        for (let k = from; k < to; k++) {
          const p = value * tone[k];
          ll[k] += p * left;
          rr[k] += p * right;
          lr[k] += p * shared;
          if (echo) this.echo[k] += p * 0.0567; // steady level equals the direct sound at the decay below
          value += slope;
        }
      }
    }

    /** Add noise whose power at the pitch x (logarithm of Hz) is `power(x)`; `echo` also sends it to the rock walls. */
    paint(power, gain, pan, echo = false) {
      const { width, brightness } = this.params, { binFreq, binTint, knotPower, knotPitch } = this;
      if (brightness !== this.tintedFor) {
        this.tintedFor = brightness;
        for (let k = 1; k < HALF; k++) binTint[k] = this.binRoll[k] * (binFreq[k] / 700) ** brightness;
      }
      const angle = ((clamp(pan * width, -1, 1) + 1) * Math.PI) / 4;
      const left = 2 * Math.cos(angle) ** 2, right = 2 * Math.sin(angle) ** 2;
      for (let n = 0; n < knotPower.length; n++) knotPower[n] = gain * power(knotPitch[n]);
      this.knotShared.fill(Math.sqrt(left * right) * (1 - 0.75 * width));
      this.lay(left, right, binTint, echo);
    }

    /** Wind speed at one place, about 0.5 (calm) to 2 (gale). */
    speed(kind, s, direction, dt) {
      const delay = Math.round((4 + 2.5 * direction * s.pan) / this.dt);
      const shared = kind.past[(kind.at - delay + kind.past.length) % kind.past.length];
      const i = this.level(0.6 * shared + 0.4 * s.local.next(dt));
      return (0.5 + 1.2 * i) * Math.exp(0.15 * s.gust.next() + 0.07 * s.flurry.next() + 0.1 * s.eddy.next());
    }

    /** Turbulence around the ears: stronger wind carries smaller eddies, so its cutoff rises. */
    openWind(kind, gain, direction, dt) {
      for (const s of kind.open) {
        const v = this.speed(kind, s, direction, dt), low = Math.log(45), cutoff = Math.log(260 * v ** 1.3);
        this.paint((x) => between(x, low, cutoff, 1.2), gain * v ** 4, s.pan);
      }
    }

    /** Gaps between rocks: hollow tones whose pitch follows the wind speed, with a long echo. */
    mountainWind(kind, gain, direction, dt) {
      const keep = 1 - 0.0567; // power falls 60 dB in about 2.8 s
      for (let k = 1; k < HALF; k++) this.echo[k] *= keep;
      for (const s of kind.gaps) {
        const v = this.speed(kind, s, direction, dt);
        const pitch = Math.log(s.pitch * v ** 0.6) + 0.03 * s.wobble.next(), second = pitch + Math.log(2.1), low = Math.log(150), high = Math.log(900);
        const blows = clamp(0.6 + 0.5 * s.turn.next(), 0.05, 1.5) / (1 + Math.exp(-(v - 0.95) / 0.12));
        const tone = 1.7 * blows * blows;
        this.paint((x) => {
          const a = (x - pitch) / s.narrow, b = (x - second) / s.narrow;
          return tone * (Math.exp(-a * a) + 0.06 * Math.exp(-b * b)) + 0.0144 * between(x, low, high, 1);
        }, gain * v ** 5, s.pan, true);
      }
      for (let k = 1; k < HALF; k++) {
        const p = this.echo[k] * this.binWall[k];
        this.ll[k] += p;
        this.rr[k] += p;
        this.lr[k] += p * (1 - this.params.width);
      }
      if (this.tap) this.points.forEach(({ bin, bins }, p) => { this.tap[p] += bins * this.echo[bin] * this.binWall[bin]; });
    }

    /** Leaves start moving above a certain speed, keep moving a little after a gust and brush in swishes. */
    forestWind(kind, gain, direction, dt) {
      for (const s of kind.trees) {
        const v = this.speed(kind, s, direction, dt);
        s.moving += (Math.max(v - 0.45, 0) - s.moving) * Math.min(1, this.dt / 0.5);
        const swish = Math.exp(2 * (0.22 * s.swish.next() + 0.2 * s.brush.next()));
        const wood = Math.log(220), crown = Math.log(900 * Math.sqrt(v / s.size)), low = Math.log(900), leaves = Math.log(2600 / Math.sqrt(s.size));
        this.paint((x) => 0.64 * between(x, wood, crown, 1) + 0.2 * between(x, low, leaves, 1.5), gain * s.moving ** 2.8 * swish, s.pan);
      }
    }

    /** Noise added from now on belongs to `layer`. */
    tapInto(layer) { this.tap = this.watched ? this.profile[layer] : undefined; }

    /** Flashes at random times; the thunder of each arrives as late as its distance demands. */
    storm(kind) {
      const { strikes, distance, power, lightning } = this.params;
      const cell = kind.cell.next();
      kind.wait -= (this.dt * strikes) / 60; // counted in flashes, so a new rate applies at once
      // whoever turns the thunder on hears some right away: it belongs to a flash from before
      const audible = this.volume.thunder > AUDIBLE, before = audible && !kind.heard;
      kind.heard = audible;
      if ((before || kind.wait <= 0) && (audible || lightning > 0)) {
        kind.wait = before ? uniform(0.1, 0.4) : clamp(-Math.log(1 - rng()), 0.1, 1.8);
        const strike = kind.ready ?? new Strike({
          waves: kind.waves, rate: this.rate / 8, brightness: this.params.brightness, distance: clamp(distance * 2 ** uniform(-0.6, 0.6), 0.25, 25), power: clamp(power * uniform(0.5, 1.4), 0.05, 1),
          pan: clamp(0.35 * cell + uniform(-0.45, 0.45), -0.9, 0.9),
        });
        if (!before && kind.strikes.some((s) => s.left > strike.wait)) { // two claps at once sound like surf: keep it for later
          Object.assign(kind, { ready: strike, wait: 0.04 });
          return this.roll(kind, audible);
        }
        kind.ready = undefined;
        kind.strikes.push(strike);
        if (before) strike.wait = Math.min(strike.wait, uniform(1, 2));
        else this.flashes.push({ ...strike.flash, light: lightning, heard: audible });
      }
      this.roll(kind, audible);
    }

    /** Add the thunder of all strikes on their way. */
    roll(kind, audible) {
      const { width, brightness } = this.params, [left, right] = this.tail, size = HOP / 8;
      this.tapInto("thunder");
      kind.strikes = kind.strikes.filter((strike) => {
        strike.work.next();
        if (strike.wait > 0) { strike.wait -= this.dt; return true; }
        while (!strike.sound) strike.work.next();
        const { sound: [l, r], at } = strike;
        strike.at += size;
        if (strike.at + 2 >= l.length) return false;
        if (!audible) return true;
        const gain = 1.7 * this.volume.thunder * strike.loud * 2 ** (0.3 * brightness), same = (gain * (1 + width)) / 2, other = (gain * (1 - width)) / 2;
        let power = 0;
        for (let k = 0; k < size; k++) {
          const n = at + k, curve = (x) => { // smooth curve through the samples
            const a = x[n - 1] ?? 0, b = x[n], c = x[n + 1], d = x[n + 2];
            return [b, 0.5 * (c - a), a - 2.5 * b + 2 * c - 0.5 * d, 0.5 * (3 * (b - c) + d - a)];
          };
          const [l0, l1, l2, l3] = curve(l), [r0, r1, r2, r3] = curve(r);
          power += l0 * l0 + r0 * r0;
          for (let i = 0; i < 8; i++) {
            const t = i / 8, x = l0 + t * (l1 + t * (l2 + t * l3)), y = r0 + t * (r1 + t * (r2 + t * r3));
            left[8 * k + i] += same * x + other * y;
            right[8 * k + i] += same * y + other * x;
          }
        }
        if (this.tap) {
          const n = clamp(Math.round(strike.dull + (0.35 * at) / strike.rate), 0, kind.waves.length - 1), shape = (kind.shapes[n] ??= this.shape([kind.waves[n]], strike.rate, 1));
          for (let p = 0; p < POINTS; p++) this.tap[p] += ((gain * gain * power) / (2 * size)) * shape[p];
        }
        return true;
      });
    }

    wind(kind, dt) {
      const { original, open, mountain, forest } = this.volume;
      kind.at = (kind.at + 1) % kind.past.length;
      kind.past[kind.at] = kind.tide.next(dt);
      const direction = clamp(kind.direction.next(), -1.5, 1.5);
      this.tapInto("mountain");
      if (mountain > AUDIBLE) this.mountainWind(kind, 0.012 * mountain ** 2, direction, dt);
      this.tapInto("forest");
      if (forest > AUDIBLE) this.forestWind(kind, 0.005 * forest ** 2, direction, dt);
      // mountains and forest carry a little open wind of their own
      const air = 0.006 * open ** 2 + 0.001 * (mountain ** 2 + forest ** 2);
      this.tapInto(open > AUDIBLE ? "open" : mountain > forest ? "mountain" : "forest");
      if (air > 0.006 * AUDIBLE ** 2) this.openWind(kind, air, direction, dt);
      if (original <= AUDIBLE) return;
      this.tapInto("original");
      const gainDb = 20 * Math.log10(original);
      for (const s of kind.sources) {
        const delay = Math.round((4 + 2.5 * direction * s.pan) / this.dt);
        const shared = kind.past[(kind.at - delay + kind.past.length) % kind.past.length];
        const i = this.level(0.6 * shared + 0.4 * s.local.next(dt) + 0.05 * s.wander.next());
        const low = i + 0.1 * s.roar.next(), high = i + 0.12 * s.rustle.next();
        this.add(kind, low, high, gainDb + s.gain + 8 * (i - 0.75), s.tilt, s.pan + 0.15 * s.sway.next(), s.flutter.next(this.basis));
      }
    }

    /** The louder of the two levels sets the loudness, their ratio how many waves are of each type. */
    waves(kind, dt) {
      const { swell, breakers } = this.params;
      const gainDb = 20 * Math.log10(Math.max(this.volume.swell, this.volume.breakers));
      // pace stretches the calm and strong periods; single waves keep their real speed
      const tide = this.level(kind.tide.next(dt * this.params.pace));
      const far = kind.far, bed = 0.25 + 0.35 * tide;
      this.tapInto(swell > breakers ? "swell" : "breakers");
      this.add(kind, bed, bed, gainDb + far.gain, far.tilt, 0.3 * far.sway.next(), far.flutter.next(this.basis));
      const group = kind.groups.next();
      kind.beat = kind.period.next();
      kind.wait -= dt / this.params.spacing; // counted in waves, so a new spacing applies at once
      if (kind.wait <= 0) {
        const size = clamp(0.9 + 0.12 * group, 0.65, 1.1);
        const start = uniform(-0.8, 0.8);
        // a steady beat with small deviations
        kind.wait = clamp(1 + 0.08 * kind.beat + 0.07 * gauss(), 0.75, 1.3);
        kind.breakers.push({
          soft: rng() * (swell + breakers) < swell,
          age: 0, up: uniform(1.4, 2), crash: logUniform([0.25, 0.7]), down: logUniform([0.45, 0.9]), foam: logUniform([0.9, 1.9]),
          height: (0.5 + 0.5 * tide) * uniform(0.7, 1) * size, pan: start, travel: uniform(-0.12, 0.12),
          tilt: uniform(-3, 1), wash: uniform(-10, -5), flutter: new Flutter(kind.quick, this.dt),
        });
      }
      kind.breakers = kind.breakers.filter((w) => w.age < w.up + 6 * w.foam);
      for (const w of kind.breakers) {
        w.age += dt;
        const after = w.age - w.up, pan = w.pan + w.travel * w.age, flutter = w.flutter.next(this.basis);
        const loud = gainDb + 4 + 8 * (w.height - 0.75), h = w.height;
        // low build-up that tips over into the crash
        const hit = smoothstep(clamp(after / w.crash, 0, 1));
        this.tapInto(w.soft ? "swell" : "breakers");
        if (!w.soft) {
          this.breaker(kind, w, hit, after, loud, pan, flutter);
          continue;
        }
        const body = 0.4 * clamp(w.age / w.up, 0, 1) ** 2 * (1 - hit) + hit * Math.exp(-Math.max(0, after - w.crash) / w.down);
        this.add(kind, h, h, loud - 2 + 20 * Math.log10(body + 1e-3), w.tilt - 3 + 7 * hit, pan, flutter);
        if (after <= 0) continue;
        // water running back
        const wash = hit * Math.exp(-after / w.foam);
        this.add(kind, 0.6 * h, 0.6 * h, loud + w.wash + 20 * Math.log10(wash + 1e-3), w.tilt + 4, 0.7 * pan, flutter, 250 + 400 * after);
        this.bubble(kind, wash, after, 10 ** (loud / 20), pan, 0.7);
      }
    }

    /** Foam bursts all along the beach while the water runs back, and gurgles between the stones towards the end. */
    bubble(kind, wash, after, level, pan, foam) {
      const late = smoothstep(clamp(after / 1.5, 0, 1));
      this.scatter(kind.foam, 260 * wash, 0.036 * foam * level * wash, 0.7 * pan, 0.6, 0.5);
      this.scatter(kind.gurgle, 30 * Math.sqrt(wash) * late, 0.027 * level * Math.sqrt(wash) * late, 0.7 * pan, 0.5, 0.5);
    }

    /** One wave in clear stages: dark build-up, thump, bright crash, then water hissing back down the beach. */
    breaker(kind, w, hit, after, loud, pan, flutter) {
      const h = w.height, db = (x) => 20 * Math.log10(x + 1e-3);
      const rising = 0.35 * clamp(w.age / w.up, 0, 1) ** 3 * (1 - hit);
      this.add(kind, h, h, loud - 2 + db(rising), -14, pan, flutter);
      if (after <= 0) return;
      const crash = hit * Math.exp(-Math.max(0, after - w.crash) / (0.8 * w.down));
      const thump = hit * Math.exp(-Math.max(0, after - 0.5 * w.crash) / 0.35);
      const back = hit * Math.exp(-after / w.foam);
      this.add(kind, h, h, loud - 1 + db(crash), w.tilt + 3, pan, flutter);
      this.add(kind, 0.6 * h, 0.6 * h, loud + w.wash + db(back), w.tilt + 2, 0.7 * pan, flutter, 300 + 400 * after);
      this.bubble(kind, back, after, 10 ** (loud / 20), pan, 1);
      this.paint((x) => Math.exp(-(((x - Math.log(110)) / 0.7) ** 2)) / 6, 0.6 * h * thump * thump * 10 ** (loud / 10), 0.5 * pan);
    }

    /** Light rain is a few separate drops; the hiss of countless distant ones only builds up as it gets heavier. */
    rain(kind, dt) {
      // never stops completely
      const i = 0.05 + 0.95 * this.level(0.8 * kind.tide.next(dt) + 0.2 * kind.local.next(dt));
      const { distant } = this.volume;
      const bright = clamp((1 + this.params.brightness) / 2, 0, 1);
      this.tapInto("distant");
      if (distant > AUDIBLE) {
        // steadier than any wind, and made of drops even far away
        const low = Math.log(420), top = Math.log(2600 * (0.7 + 0.6 * i)), power = 0.0035 * distant ** 2 * i ** 1.5;
        for (const [pan, shimmer] of kind.sides) this.paint((x) => between(x, low, top, 0.9), power * Math.exp(0.12 * shimmer.next()), pan);
        this.scatter(kind.bright, 60 + 260 * i, 0.2 * distant * i ** 0.75, 0, 0.95, 0.75);
      }
      // more rain means more and louder drops; `size` is the loudness of a single drop
      const fall = (layer, bank, rate, size, variety) => {
        this.tapInto(layer);
        if (this.volume[layer] > AUDIBLE) this.scatter(bank, rate, this.volume[layer] * size * (0.4 + 0.6 * i) * Math.sqrt(rate), 0, 0.95, variety);
      };
      const rate = 12 + 140 * i;
      this.tapInto("drops");
      if (this.volume.drops > AUDIBLE) for (const [pan, shimmer] of kind.sides) this.paint((x) => between(x, Math.log(350), Math.log(2000), 0.9), 0.0006 * this.volume.drops ** 2 * i * Math.exp(0.12 * shimmer.next()), pan);
      fall("drops", kind.dark, rate * (1 - bright), 0.036, 0.6);
      fall("drops", kind.bright, rate * bright, 0.036, 0.6);
      fall("plinks", kind.plinks, 2 + 6 * i, 0.11, 0.4);
      fall("heavy", kind.heavy, 3 + 9 * i, 0.11, 0.4);
      for (const [layer, { low, high, share, each, variety, dark, bright: light }] of Object.entries(kind.surfaces)) {
        const level = this.volume[layer];
        if (level <= AUDIBLE) continue;
        this.tapInto(layer);
        const drum = each[0] + (each[1] - each[0]) * i, loudness = level * 0.23 * (0.4 + 0.6 * i);
        for (const [pan, shimmer] of kind.sides) this.paint((x) => between(x, low, high, 0.9), share * loudness ** 2 * Math.sqrt(i) * Math.exp(0.25 * shimmer.next()), pan);
        this.scatter(dark, drum * (1 - bright), loudness * Math.sqrt(1 - bright), 0, 0.95, variety);
        this.scatter(light, drum * bright, loudness * Math.sqrt(bright), 0, 0.95, variety);
      }
    }

    /** How the energy of the grains in `bank` is spread over the pitches of a profile, on average. */
    shape(bank, rate = this.rate, step = 2) {
      const shape = new Float32Array(POINTS);
      for (const grain of bank.slice(0, 12)) {
        this.points.forEach(({ pitch }, p) => {
          if (pitch > rate / 2) return;
          let x = 0, y = 0;
          for (let i = 0; i < grain.length; i += step) { // the drops hold nothing above a quarter of the sample rate
            const turns = (i * pitch) / rate;
            x += grain[i] * sine(turns + 0.25);
            y += grain[i] * sine(turns);
          }
          shape[p] += (x * x + y * y) * pitch;
        });
      }
      const sum = shape.reduce((a, b) => a + b, 0);
      return shape.map((v) => v / sum);
    }

    /** Scatter `rate` random grains per second around `pan`; `loudness` is their combined RMS level. */
    scatter(bank, rate, loudness, pan, spread, variety = 0.4) {
      if (rate < 0.5) return;
      const each = loudness * Math.sqrt(this.rate / rate) * 0.85, [left, right] = this.tail, { tap } = this;
      if (tap) bank.shape ??= this.shape(bank);
      for (let n = Math.floor(rate * this.dt + rng()); n > 0; n--) {
        const grain = bank[Math.floor(rng() * bank.length)];
        const amp = each * Math.exp(variety * clamp(gauss(), -2, 2));
        const angle = ((clamp((pan + uniform(-spread, spread)) * this.params.width, -1, 1) + 1) * Math.PI) / 4;
        const l = Math.SQRT2 * amp * Math.cos(angle), r = Math.SQRT2 * amp * Math.sin(angle);
        const start = Math.floor(rng() * HOP);
        if (tap) for (let p = 0; p < POINTS; p++) tap[p] += ((amp * amp) / HOP) * bank.shape[p];
        for (let i = 0; i < grain.length; i++) {
          left[start + i] += grain[i] * l;
          right[start + i] += grain[i] * r;
        }
      }
    }

    /** Compute the next 512 stereo samples into `this.out`. */
    next() {
      const { ll, rr, lr, re, im, tail, out } = this;
      ll.fill(0); rr.fill(0); lr.fill(0);
      for (const track of Object.values(this.tracks)) { track.copyWithin(0, HOP); track.fill(0, N - HOP); }
      const dt = this.dt * this.params.pace;
      for (const [name, layers] of Object.entries(LAYERS)) {
        const kind = this.kinds[name];
        for (const layer of layers) this.volume[layer] += (this.params[layer] * 10 ** ((BALANCE[layer] ?? 0) / 20) - this.volume[layer]) * Math.min(1, this.dt / 0.4);
        kind.tone.fill(0);
        kind.tint.forEach((drift, c) => {
          const amount = clamp(drift.next(), -2, 2) * kind.spread[c];
          for (let b = 0; b < BANDS; b++) kind.tone[b] += amount * this.basis[b][c];
        });
        if (name === "storm" && this.volume.thunder <= AUDIBLE) kind.heard = false;
        if (layers.some((layer) => this.volume[layer] > AUDIBLE) || (name === "storm" && (this.params.lightning > 0 || kind.strikes.length))) this[name](kind, name === "waves" ? this.dt : dt);
      }
      re.fill(0); im.fill(0);
      for (let k = 1; k < HALF; k++) {
        if (ll[k] <= 0) continue;
        const a = Math.sqrt(ll[k] / 2), b = lr[k] / ll[k] * a, c = Math.sqrt(Math.max(0, rr[k] - (lr[k] * lr[k]) / ll[k]) / 2);
        const x = gauss(), y = gauss();
        const lx = a * x, ly = a * y, rx = b * x + c * gauss(), ry = b * y + c * gauss();
        re[k] = lx - ry; im[k] = ly + rx;
        re[N - k] = lx + ry; im[N - k] = rx - ly;
      }
      this.transform();
      for (let i = 0; i < N; i++) {
        tail[0][i] += 0.5 * re[i] * this.window[i];
        tail[1][i] += 0.5 * im[i] * this.window[i];
      }
      // Limiter: one block of look-ahead, so the gain is already down when a loud drop arrives.
      let peak = 0;
      for (const channel of tail) for (let i = 0; i < HOP; i++) peak = Math.max(peak, Math.abs(MASTER * channel[i]));
      const from = this.limit;
      this.limit = Math.min(0.9 / Math.max(0.9, peak, this.heldPeak), from + (1 - from) * this.dt * 2);
      this.heldPeak = peak;
      for (let ch = 0; ch < 2; ch++) {
        for (let i = 0; i < HOP; i++) {
          out[ch][i] = this.held[ch][i] * (from + ((this.limit - from) * i) / HOP);
          this.held[ch][i] = MASTER * tail[ch][i];
        }
        tail[ch].copyWithin(0, HOP);
        tail[ch].fill(0, tail[ch].length - HOP);
      }
      return out;
    }

    /** In-place inverse FFT (unscaled): left ends up in `re`, right in `im`. */
    transform() {
      const { re, im, cos, sin } = this;
      for (let i = 1, j = 0; i < N; i++) {
        let bit = N >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
      }
      for (let size = 2; size <= N; size <<= 1) {
        const half = size >> 1, step = N / size;
        for (let start = 0; start < N; start += size) {
          for (let j = 0; j < half; j++) {
            const a = start + j, b = a + half, wr = cos[j * step], wi = sin[j * step];
            const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
            re[b] = re[a] - xr; im[b] = im[a] - xi;
            re[a] += xr; im[a] += xi;
          }
        }
      }
    }
  }

  const engine = new Engine()
  engine.volume[layer] = (engine.params[layer] = 0.25) * 10 ** ((BALANCE[layer] ?? 0) / 20)
  return engine
}
