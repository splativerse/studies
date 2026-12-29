// Adapted from Matthias Humt, Nature sounds (MIT), 44205bc. See ../NATURE-SOUNDS-LICENSE.txt.
import { calls } from './calls.js'
const LAYERS = {"animals":["blackbirds","cuckoo","pigeon","woodpecker","loon","owl","raven","gulls","crickets","frogs","toads","wolves","cowbells","bees","whales"]}
const BALANCE = {"blackbirds":5,"cuckoo":6,"pigeon":2,"woodpecker":10,"loon":3,"owl":5,"crickets":-3,"frogs":2,"wolves":7,"raven":4,"gulls":8,"toads":4,"cowbells":1,"bees":-2,"whales":2}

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
  const AUDIBLE = 0.003, MASTER = 0.17;
  /** Air, friction or a rough throat: random loudness changes, too fast to follow, up to `width` Hz. */
  class Breath {
    constructor(rate, width) {
      this.follow = 1 - Math.exp((-2 * Math.PI * width) / rate);
      this.scale = Math.sqrt((4 - 2 * this.follow) / this.follow);
      this.first = this.low = 0;
    }
    next() {
      this.first += this.follow * (gauss() - this.first);
      return (this.low += this.follow * (this.first - this.low)) * this.scale;
    }
  }

  /**
   * One gliding whistle. Times in seconds, `glide` and `arch` in semitones, `trill` as [depth in semitones, per second],
   * `throb` as [depth, per second] of uneven dips in loudness and pitch, `rough` as [amount, Hz] of breath,
   * `alive` how much pitch (semitones), loudness and overtones waver on their own.
   */
  class Note {
    constructor(options) {
      Object.assign(this, { wait: 0, glide: 0, arch: 0, trill: [0, 1], throb: [0, 1], attack: 0.02, release: 0.04, overtone: 0.04, rough: [0.08, 120], alive: 0 }, options);
      this.phase = 0;
      this.beat = 0;
      this.low = 0;
      this.age = 0;
    }
    /** Add one block to `block`; returns false once the note is over. */
    play(block, rate) {
      let step = 0, first = 0;
      if (this.wait > 0) {
        first = Math.min(block.length, Math.ceil(this.wait * rate));
        this.wait -= first / rate;
      }
      this.breath ??= new Breath(rate, this.rough[1]);
      if (this.alive) this.waver ??= [0.07, 0.05, 0.09].map((seconds) => new Smooth(seconds, 16 / rate));
      let color = this.overtone;
      for (let i = first; i < block.length; i++) {
        const t = this.age / rate, u = t / this.length;
        if (u >= 1) return false;
        if (step === 0 || (i & 15) === 0) {
          this.beat += (2 * Math.PI * this.throb[1] * uniform(0.3, 1.7) * 16) / rate;
          const dip = this.throb[0] * (0.5 + 0.5 * Math.cos(this.beat)) * (1 - 0.7 * u);
          const bend = this.glide * u + this.arch * 4 * u * (1 - u) + this.trill[0] * Math.sin(2 * Math.PI * this.trill[1] * t) - 1.3 * dip;
          const [pitch, loud, tone] = this.waver?.map((w) => clamp(w.next(), -2, 2)) ?? [0, 0, 0];
          step = (this.pitch * 2 ** ((bend + this.alive * pitch) / 12)) / rate;
          this.level = this.loud * (1 - dip) * (1 + 1.2 * this.alive * loud);
          color = this.overtone * (1 + 3 * this.alive * tone);
        }
        const edge = smoothstep(Math.min(1, t / this.attack)) * smoothstep(Math.min(1, (this.length - t) / this.release));
        this.phase += step;
        if (this.scrape && t < 0.01) { // friction as the wings catch
          this.low += 0.45 * (gauss() - this.low);
          block[i] += this.loud * this.scrape * this.low * Math.min(1, t / 0.0006) * Math.exp(-t / 0.0018);
        }
        // more air than voice at both ends
        const air = 1 + this.rough[0] * (2 - edge) * this.breath.next();
        block[i] += this.level * edge * air * (sine(this.phase) + color * (sine(2 * this.phase) + 0.35 * sine(3 * this.phase)));
        this.age++;
      }
      return true;
    }
  }

  /**
   * A call that follows measured curves: `call` holds its length, pitch (Hz) and loudness (dB) at evenly spaced moments and
   * the loudness of its overtones. Every time it is stretched, shifted and bent a little differently.
   * `shift` as factor, `bright` in dB per overtone, `growl` as [depth, per second] of uneven dips, `rough` as in Note, `path` as pan from and to,
   * `air` as [loudness, width in Hz, pitch in Hz] of the breath one hears besides the voice.
   */
  class Call {
    constructor({ call, wait = 0, loud, shift = 1, stretch = uniform(0.88, 1.15), bright = 0, growl = [0, 1], rough = [0.1, 120], air = [0.1, 900, 0], path }) {
      const last = call.pitch.length - 1, bend = uniform(-0.03, 0.03), arch = uniform(-0.02, 0.02);
      this.pitch = call.pitch.map((f, n) => Math.log2(f * shift) + bend * (n / last - 0.5) + arch * Math.sin((Math.PI * n) / last));
      this.level = call.level.map((db) => db + uniform(-1.5, 1.5));
      this.partials = call.overtones.map((db, n) => 10 ** ((db + bright * n) / 20));
      Object.assign(this, { wait, loud: loud * 10 ** ((call.loud ?? 0) / 20), length: call.seconds * stretch, growl, rough, air, path, last, age: 0, phase: 0, turn: 0.25, beat: rng(), u: 0, now: 0 });
    }
    play(block, rate) {
      this.breath ??= new Breath(rate, this.rough[1]);
      this.wind ??= new Breath(rate, this.air[1]);
      this.waver ??= this.partials.map(() => new Smooth(0.09, block.length / rate));
      let first = 0;
      if (this.wait > 0) {
        first = Math.min(block.length, Math.ceil(this.wait * rate));
        this.wait -= first / rate;
      }
      const { pitch, level, last, partials, growl } = this, whirl = this.air[2] / rate, waves = this.waver.map((w, n) => partials[n] * 10 ** ((n ? 3 : 1) * clamp(w.next(), -2, 1.5) / 20));
      for (let i = first; i < block.length;) {
        const t = this.age / rate, u = (this.u = t / this.length);
        if (u >= 1) return false;
        const at = u * last, k = Math.min(last - 1, Math.floor(at)), x = at - k, a = pitch[Math.max(0, k - 1)], b = pitch[k], c = pitch[k + 1], d = pitch[Math.min(last, k + 2)];
        const step = 2 ** (b + 0.5 * x * (c - a + x * (2 * a - 5 * b + 4 * c - d + x * (3 * (b - c) + d - a)))) / rate;
        this.beat += (growl[1] * uniform(0.4, 1.6) * 16) / rate;
        const goal = this.loud * 10 ** ((level[k] + (level[k + 1] - level[k]) * x) / 20) * (1 - growl[0] * (0.5 + 0.5 * sine(this.beat))) * smoothstep(Math.min(1, 20 * u, 14 * (1 - u)));
        const until = Math.min(block.length, i + 16), slope = (goal - this.now) / 16;
        for (; i < until; i++, this.age++) {
          const p = (this.phase += step);
          this.now += slope;
          let v = 0;
          for (let n = 0; n < waves.length; n++) v += waves[n] * sine((n + 1) * p);
          block[i] += this.now * (v * (1 + this.rough[0] * this.breath.next()) + this.air[0] * this.wind.next() * sine((this.turn += whirl)));
        }
      }
      return true;
    }
  }

  /**
   * Knocks that ring at the pitches `modes` ([Hz, loudness, seconds]); `strikes` holds the time and loudness of each.
   * `click` is the noise of the contact itself, `rough` as in Note, `loose` how much pitch and balance differ between strikes.
   */
  class Knocks {
    constructor(options) {
      Object.assign(this, { attack: 0.001, loose: 0, click: 0, rough: [0, 500] }, options, { next: 0, since: Infinity, hit: 0, low: 0 });
      this.modes = this.modes.map(([pitch, loud, fade]) => ({ pitch, loud, fade, x: 0, y: 0, cos: 0, sin: 0 }));
    }
    play(block, rate) {
      const { modes, strikes } = this;
      this.breath ??= new Breath(rate, this.rough[1]);
      this.age ??= -Math.round(this.wait * rate); // in samples, like `since` and `longest`
      this.longest ??= 7 * rate * Math.max(...modes.map((m) => m.fade));
      const rise = Math.exp(-1 / rate / this.attack), snap = Math.exp(-1 / rate / 0.0012);
      for (let i = 0; i < block.length; i++, this.age++, this.since++) {
        if (this.next < strikes.length && this.age >= strikes[this.next].at * rate) {
          this.hit = this.loud * strikes[this.next++].loud;
          this.since = 0;
          this.late = this.contact = 1;
          for (const m of modes) { // each mode is a pointer that turns and shrinks
            const turn = (2 * Math.PI * m.pitch * (1 + uniform(-this.loose, this.loose))) / rate, fall = Math.exp(-1 / rate / m.fade);
            m.cos = fall * Math.cos(turn);
            m.sin = fall * Math.sin(turn);
            m.x = 0;
            m.y = m.loud * uniform(1 - 5 * this.loose, 1 + 5 * this.loose);
          }
        }
        if (this.since > this.longest) {
          if (this.next >= strikes.length) return false;
          const skip = Math.min(block.length - i, Math.ceil(strikes[this.next].at * rate - this.age)) - 1;
          i += skip;
          this.age += skip;
          continue;
        }
        let v = 0;
        for (let n = 0; n < modes.length; n++) {
          const m = modes[n], x = m.x;
          v += x;
          m.x = x * m.cos + m.y * m.sin;
          m.y = m.y * m.cos - x * m.sin;
        }
        v *= (1 - this.late) * (1 + (this.rough[0] && this.rough[0] * this.breath.next()));
        this.late *= rise;
        if (this.click && this.contact > 0.001) {
          this.low += 0.35 * (gauss() - this.low); // bright, but not hissing
          v += this.click * this.low * this.contact;
          this.contact *= snap;
        }
        block[i] += this.hit * v;
      }
      return this.next < strikes.length || this.since < this.longest;
    }
  }

  /**
   * A howl: jumps up by `rise` semitones, or breaks into the high note after `crack` seconds, then sinks by `sag`, faster at the end.
   */
  class Howl {
    constructor(options) {
      Object.assign(this, options, { age: 0, phase: 0 });
    }
    play(block, rate) {
      if (!this.waver) { // voice, pitch and overtones never hold still
        const dt = block.length / rate;
        this.waver = [new Smooth(1.8, dt), new Smooth(0.12, dt), ...this.partials.map(() => new Smooth(uniform(0.25, 0.6), dt))];
        this.now = this.partials.map(() => 0);
        this.breath = new Breath(rate, 70);
      }
      if (this.wait > block.length / rate) { this.wait -= block.length / rate; return true; }
      const [slow, fast, ...levels] = this.waver.map((w) => w.next()), from = this.now;
      this.now = levels.map((x, n) => this.partials[n] * 10 ** (((n ? 5 : 2.5) * clamp(x, -2, 1.5)) / 20));
      const now = from.map(() => 0), sway = 0.25 * slow + 0.08 * fast, before = this.sway ?? sway;
      this.sway = sway;
      let step = 0, unsteady = 0;
      for (let i = 0; i < block.length; i++) {
        if (this.wait > 0) { this.wait -= 1 / rate; continue; }
        const t = this.age++ / rate, u = t / this.length;
        if (u >= 1) return false;
        if (step === 0 || (i & 15) === 0) {
          const share = i / block.length;
          const bend = before + (sway - before) * share - this.rise * Math.exp(-t / this.climb) - this.sag * u - this.drop * smoothstep(clamp((u - 0.8) / 0.2, 0, 1))
            - (this.crack ? this.jump / (1 + Math.exp((t - this.crack) / 0.015)) : 0);
          step = (this.pitch * 2 ** (bend / 12)) / rate;
          // the voice only settles after a moment and falls apart at the end
          unsteady = 0.02 + 0.2 * Math.exp(-t / 0.12) + 0.2 * smoothstep(clamp((u - 0.8) / 0.2, 0, 1)) + (this.crack ? 0.25 * Math.exp(-(((t - this.crack) / 0.05) ** 2)) : 0);
          const voice = this.loud * smoothstep(Math.min(1, t / this.attack)) * smoothstep(Math.min(1, (1 - u) / 0.3));
          for (let n = 0; n < now.length; n++) now[n] = voice * (from[n] + (this.now[n] - from[n]) * share);
        }
        const p = (this.phase += step);
        let v = 0;
        for (let n = 0; n < now.length; n++) v += now[n] * sine((n + 1) * p);
        block[i] += v * (1 + unsteady * this.breath.next());
      }
      return true;
    }
  }

  /**
   * Echo of a forest: over a hundred faint reflections at random times, dense at first; unlike delay loops it can't ring.
   * It's dull anyway, so half the sample rate is enough.
   */
  class Woods {
    constructor(rate, seconds = 0.6, count = 120) {
      const size = 2 ** Math.ceil(Math.log2((seconds * rate) / 2 + HOP));
      Object.assign(this, { data: new Float32Array(size), mask: size - 1, at: 0, low: 0, damp: 1 - Math.exp((-2 * Math.PI * 2800) / rate), quiet: 0, tail: Math.ceil((seconds * rate) / HOP) + 1 });
      this.wet = new Float32Array(HOP / 2);
      this.last = [0, 0];
      this.ears = [0, 1].map(() => {
        const echoes = Array.from({ length: count }, () => {
          const t = 0.012 + (seconds - 0.02) * rng() ** 1.6;
          return { delay: Math.round((t * rate) / 2), loud: 10 ** ((-2.2 * t) / seconds) * (rng() < 0.5 ? -1 : 1) };
        });
        const energy = Math.sqrt(echoes.reduce((sum, e) => sum + e.loud ** 2, 0));
        return echoes.map((e) => ({ ...e, loud: e.loud / energy }));
      });
    }
    /** Echo `input` into both channels, as loud as the input itself. */
    play(input, left, right) {
      const { data, mask, at, wet, damp } = this, size = wet.length;
      let loudest = 0;
      for (let i = 0; i < size; i++) {
        const before = (this.low += damp * (input[2 * i] - this.low));
        this.low += damp * (input[2 * i + 1] - this.low);
        data[(at + i) & mask] = 0.5 * (before + this.low);
        loudest = Math.max(loudest, Math.abs(this.low));
      }
      this.at = (at + size) & mask;
      this.quiet = loudest > 1e-6 ? 0 : this.quiet + 1;
      if (this.quiet > this.tail) return; // the last echo is over
      for (let ear = 0; ear < 2; ear++) {
        const out = ear ? right : left;
        wet.fill(0);
        for (const { delay, loud } of this.ears[ear]) {
          const from = (at - delay + data.length) & mask;
          if (from + size <= data.length) for (let i = 0; i < size; i++) wet[i] += loud * data[from + i];
          else for (let i = 0; i < size; i++) wet[i] += loud * data[(from + i) & mask];
        }
        let last = this.last[ear];
        for (let i = 0; i < size; i++) {
          out[2 * i] += 0.5 * (last + wet[i]);
          out[2 * i + 1] += last = wet[i];
        }
        this.last[ear] = last;
      }
    }
  }
  class Engine {
    constructor() {
      this.calls = calls; // measured animal calls
      this.rate = sampleRate;
      this.dt = HOP / sampleRate;
      const silent = () => Object.fromEntries(Object.values(LAYERS).flat().map((layer) => [layer, 0]));
      this.params = {
        ...silent(),
        width: 1, brightness: -0.25, hoot: -6, pace: 1,
        lively: Object.fromEntries(LAYERS.animals.map((animal) => [animal, 1])), // calls per time, compared to normal
      };
      this.volume = silent(); // follows the levels in `params` smoothly
      this.tail = [new Float32Array(2 * N), new Float32Array(2 * N)];
      this.out = [new Float32Array(HOP), new Float32Array(HOP)];
      this.kinds = {};
      this.kinds.animals = { tint: [], tone: new Float64Array(BANDS), voices: [], block: new Float32Array(HOP), woods: new Woods(sampleRate), send: new Float32Array(HOP), lake: new Woods(sampleRate, 2.2, 260), over: new Float32Array(HOP) };
      this.setupAnimals();
    }
    /** Pitches and rhythms follow the measured recordings; which animal sings what is drawn at random. */
    setupAnimals() {
      const animals = this.kinds.animals;
      // `far` from 0 (close) to 1 (distant) makes an animal quieter, duller and more echoing
      // one species, so all crickets sing at nearly the same pitch; different ones would form chords
      const chirp = logUniform([3700, 4200]);
      animals.crickets = [[0.3, 0.35], [-0.6, 0.8], [0.85, 1.2], [-0.95, 1.4], [-0.2, 1.6], [0.6, 1.8]].map(([pan, far]) => ({
        pan, far, pitch: chirp * uniform(0.975, 1.025), pulses: 3 + Math.floor(2 * rng()),
        beat: uniform(0.04, 0.05), every: uniform(0.45, 0.8), wait: uniform(0, 3), singing: uniform(10, 40),
      }));
      animals.blackbirds = [[-0.45, 0.4], [0.75, 0.9]].map(([pan, far], i) => ({
        pan, far, songs: Array.from({ length: 12 }, () => this.motif()), last: -1, wait: 1 + 4 * i, singing: uniform(60, 180),
      }));
      animals.woodpeckers = [{ pan: -0.5, far: 0.5, pitch: logUniform([820, 1000]), wait: 1.5 }, { pan: 0.7, far: 0.95, pitch: logUniform([780, 1050]), wait: uniform(8, 25) }];
      animals.frogs = [[-0.85, 0.8], [-0.45, 0.35], [-0.1, 0.9], [0.25, 0.55], [0.55, 1], [0.9, 0.7]].map(([pan, far]) => ({
        pan, far, pitch: logUniform([680, 880]), mouth: [uniform(1.7, 2.4), uniform(0.3, 0.7), uniform(2.9, 3.7), uniform(0.05, 0.15)], beat: uniform(70, 105), every: uniform(0.17, 0.23), wait: uniform(0, 5), singing: uniform(15, 60),
      }));
      animals.pack = { wait: 2 };
      animals.wolves = [-0.6, 0.1, 0.5, -0.2].map((pan, i) => ({ pan, far: [0.75, 1, 0.9, 1][i], pitch: [390, 460, 330, 540][i] * uniform(0.94, 1.06),
        voice: [1, uniform(0.22, 0.34), uniform(0.16, 0.28), uniform(0.03, 0.06)] }));
      animals.cuckoos = [{ pan: 0.5, far: 0.65, wait: 2 }, { pan: -0.8, far: 1, wait: uniform(20, 60) }].map((bird) => ({ ...bird, pitch: uniform(0.97, 1.04), step: uniform(3.7, 4.9), every: uniform(1.25, 1.6), singing: uniform(15, 40) }));
      animals.pigeons = [{ pan: -0.35, far: 0.4, wait: 1 }, { pan: 0.75, far: 0.85, wait: uniform(10, 30) }].map((bird) => ({ ...bird, pitch: uniform(0.95, 1.12) }));
      animals.ravens = [{ pan: 0.3, far: 0.7, wait: 1.5 }, { pan: -0.7, far: 1, wait: uniform(10, 30) }].map((bird) => ({ ...bird, pitch: uniform(0.85, 1) }));
      animals.gulls = [{ pan: -0.4, far: 0.95, wait: 2 }, { pan: 0.6, far: 1.15, wait: uniform(8, 30) }, { pan: 0.1, far: 1.3, wait: uniform(15, 60) }].map((bird) => ({ ...bird, pitch: uniform(0.86, 1) }));
      animals.toads = [[-0.7, 0.5], [0.15, 0.3], [0.6, 0.8], [-0.25, 1], [0.95, 0.7]].map(([pan, far], n) => ({ pan, far, pitch: [0.92, 1.03, 1.16, 0.97, 1.09][n] * uniform(0.98, 1.02), every: uniform(1.9, 3.6), wait: uniform(0, 3), singing: uniform(20, 70) }));
      animals.cows = [[-0.6, 0.6], [0.2, 0.35], [0.7, 0.8], [-0.2, 1]].map(([pan, far], n) => ({ pan, far, pitch: [410, 345, 520, 465][n] * uniform(0.95, 1.05), ring: [1.018, 1.52, 2.55, 3.41, 4.75, 7.28].map((ratio) => ratio * uniform(0.94, 1.06)), wait: uniform(0, 3), singing: uniform(20, 60) }));
      animals.bee = { far: 0.5, wait: 0.5 };
      animals.whales = [{ pan: -0.3, far: 0.5, wait: 1 }, { pan: 0.6, far: 1, wait: uniform(10, 25) }];
      animals.loons = [{ pan: -0.25, far: 0.65, wait: 2 }, { pan: 0.7, far: 1, wait: uniform(20, 50) }].map((bird) => ({ ...bird, pitch: uniform(0.93, 1.04) }));
      animals.owls = [{ pan: 0.4, far: 0.75, pitch: uniform(0.96, 1.04), wait: 2 }, { pan: -0.8, far: 1, pitch: uniform(0.96, 1.04), wait: uniform(15, 40) }];
    }

    /** A blackbird phrase: a few fluted, sliding notes, sometimes with a faint squeaky end. */
    motif() {
      const notes = [];
      let at = 0, pitch = logUniform([1700, 2700]);
      for (let n = 3 + Math.floor(5 * rng()); n > 0; n--) {
        const length = logUniform([0.09, 0.32]);
        notes.push({
          at, length, pitch, glide: uniform(-4, 1.5), arch: uniform(-1.5, 2), loud: uniform(0.5, 1),
          trill: rng() < 0.2 ? [uniform(0.4, 1.2), uniform(18, 30)] : [0, 1],
        });
        at += length + uniform(0.015, 0.13);
        const step = uniform(2, 7) * (rng() < 0.5 ? -1 : 1);
        pitch *= 2 ** (step / 12);
        if (pitch < 1500 || pitch > 3000) pitch *= 2 ** ((-2 * step) / 12);
      }
      if (rng() < 0.4) {
        for (let n = 3 + Math.floor(4 * rng()); n > 0; n--) {
          const length = uniform(0.03, 0.09);
          notes.push({ at, length, pitch: logUniform([2900, 4300]), glide: uniform(-4, 3), arch: uniform(-1.5, 1.5), loud: uniform(0.08, 0.16), trill: [0, 1], rough: [0.25, 250] });
          at += length + uniform(0.01, 0.06);
        }
      }
      return { notes, length: at };
    }

    /** Every animal rests, sings for a while and moves on; `pace` stretches the pauses, never the calls. */
    animals(kind, dt) {
      const { crickets, blackbirds, cuckoo, pigeon, loon, woodpecker, frogs, owl, wolves, raven, gulls, toads, cowbells, bees, whales } = this.volume, { brightness, lively } = this.params;
      const call = (layer, animal, note, Voice = Note) => {
        const { far } = animal;
        const loud = 10 ** ((-14 * far) / 20) * (note.pitch / 1500) ** (brightness / 2) * note.loud;
        kind.voices.push({ layer, pan: animal.pan, wet: note.wet ?? 0.12 + 0.45 * far, send: note.water ? kind.over : kind.send, note: new Voice({ overtone: 0.05 * (1 - far), ...note, loud }) });
        const voice = kind.voices.at(-1).note
        this.onCall?.(voice.wait || 0, voice.length ?? (voice.strikes.at(-1).at + 7 * Math.max(...voice.modes.map(m => m.fade))), note.pitch * (note.shift || 1))
      };
      const any = (list) => list[Math.floor(list.length * rng())];
      /** A measured call, or one of a list, with everything Call understands. */
      const voice = (layer, animal, calls, more) => {
        const measured = Array.isArray(calls) ? any(calls) : calls;
        call(layer, animal, { call: measured, shift: animal.pitch * uniform(0.985, 1.015), bright: -2.5 * animal.far, pitch: measured.pitch[measured.pitch.length >> 1], ...more }, Call);
      };
      /** Count down to the next call; between bouts the animal stays silent for `rest` seconds. */
      const due = (layer, animal, song, rest) => {
        animal.wait -= dt * lively[layer];
        if (animal.singing !== undefined && (animal.singing -= dt) <= 0) {
          animal.singing = logUniform(song);
          animal.wait = logUniform(rest);
          animal.moved = true;
        }
        return animal.wait <= 0;
      };
      if (crickets > AUDIBLE) {
        for (const c of kind.crickets) {
          if (!due("crickets", c, [15, 90], [4, 45])) continue;
          const pitch = c.pitch * 2 ** (uniform(-0.1, 0.1) / 12), effort = uniform(0.8, 1), pulses = c.pulses - (rng() < 0.15 ? 1 : 0);
          for (let p = 0; p < pulses; p++) {
            const length = c.beat * uniform(0.42, 0.55) * (p ? 1 : 0.8);
            call("crickets", c, {
              wait: 0.002 + p * c.beat * uniform(0.97, 1.03), length, pitch: pitch * uniform(0.997, 1.003), glide: uniform(-1.6, -1),
              loud: 1.8 * effort * (p ? uniform(0.85, 1) : uniform(0.45, 0.65)), attack: 0.2 * length, release: 0.7 * length, overtone: 0.05, rough: [0.1, 120], scrape: 0.35 * Math.max(0, 1 - c.far), wet: 0.1,
            });
          }
          c.wait = c.pulses * c.beat + c.every * uniform(0.88, 1.16) * (rng() < 0.06 ? uniform(2, 5) : 1);
        }
      }
      if (blackbirds > AUDIBLE) {
        for (const bird of kind.blackbirds) {
          if (!due("blackbirds", bird, [60, 240], [15, 90])) continue;
          if (bird.moved) { bird.moved = false; bird.pan = uniform(-0.9, 0.9); bird.far = uniform(0.3, 1); }
          let pick = Math.floor(rng() * (bird.songs.length - 1));
          if (pick >= bird.last) pick++; // never the same phrase twice in a row
          if (rng() < 0.08) bird.songs[pick] = this.motif();
          bird.last = pick;
          const { notes, length } = bird.songs[pick], shift = 2 ** (uniform(-0.3, 0.3) / 12);
          const until = notes.length - (rng() < 0.3 ? 1 : 0);
          let late = 0; // the phrase stays recognisable, but is never sung the same way twice
          for (const n of notes.slice(0, until)) {
            const own = n.length * uniform(0.9, 1.1);
            call("blackbirds", bird, {
              rough: [uniform(0.02, 0.06), 90], ...n, wait: 0.002 + n.at + late, length: own, pitch: n.pitch * shift * uniform(0.985, 1.015), loud: 0.9 * n.loud * uniform(0.75, 1),
              attack: Math.min(uniform(0.015, 0.035), 0.35 * own), release: Math.min(0.08, 0.55 * own),
            });
            late += own - n.length + uniform(-0.008, 0.015);
          }
          bird.wait = length + logUniform([3, 8]);
        }
      }
      if (cuckoo > AUDIBLE) {
        for (const bird of kind.cuckoos) {
          if (!due("cuckoo", bird, [12, 50], [15, 70])) continue;
          if (bird.moved) { bird.moved = false; bird.pan = uniform(-0.9, 0.9); bird.far = uniform(0.5, 1); }
          const high = 705 * bird.pitch * uniform(0.995, 1.005), note = { overtone: 0.03, rough: [0.1, 110], alive: 0.12, wet: 0.35 + 0.4 * bird.far }, effort = uniform(0.75, 1);
          call("cuckoo", bird, { ...note, wait: 0.002, length: uniform(0.13, 0.16), pitch: high, glide: uniform(-1.4, -0.6), arch: uniform(1.2, 2.2), loud: 1.3 * effort, attack: 0.05, release: 0.06 });
          call("cuckoo", bird, { ...note, wait: uniform(0.26, 0.3), length: uniform(0.18, 0.24), pitch: 1.035 * high * 2 ** (-(bird.step + uniform(-0.15, 0.15)) / 12), glide: uniform(0, 0.4), loud: 1.15 * effort * uniform(0.85, 1.1), attack: 0.045, release: 0.1 });
          bird.wait = bird.every * uniform(0.88, 1.2) * (rng() < 0.08 ? 2 : 1);
        }
      }
      if (pigeon > AUDIBLE) {
        for (const bird of kind.pigeons) {
          if (!due("pigeon", bird)) continue;
          if (rng() < 0.2) { bird.pan = uniform(-0.9, 0.9); bird.far = uniform(0.35, 1); }
          // the same phrase again and again, cut short at the end; three of them were measured
          const coos = this.calls.pigeon, times = 2 + Math.floor(4 * rng());
          const coo = (n, at) => voice("pigeon", bird, coos[n], { wait: 0.002 + at + uniform(0, 0.08), shift: bird.pitch * uniform(0.96, 1.04), stretch: uniform(0.88, 1.1), loud: 1.7 * uniform(0.75, 1), rough: [0.14, 45], air: [0.12, 90, 430], wet: 0.2 + 0.3 * bird.far });
          for (let n = 0; n < times; n++) {
            const phrase = any([[0, 1, 2, 3], [0, 1, 2, 3], [5, 6, 7], [8, 9, 10]]);
            for (const k of phrase) coo(k, 2.9 * n + coos[k].at - coos[phrase[0]].at);
          }
          coo(6, 2.9 * times);
          bird.wait = 2.9 * times + logUniform([8, 40]);
        }
      }
      if (loon > AUDIBLE) {
        kind.loons.forEach((bird, i) => {
          if (!due("loon", bird)) return;
          // a wail: slides up, leaps to a long high note and often falls back
          const first = uniform(0.4, 0.7), long = uniform(1.1, 1.8), wail = (wait, length, pitch, more) => call("loon", bird, { wait, length, pitch: pitch * bird.pitch * uniform(0.99, 1.01), overtone: 0.05, rough: [0.1, 80], alive: 0.14, wet: 1.1, water: true, ...more });
          wail(0.002, first + 0.05, 690, { glide: 1.2, loud: 0.8, attack: 0.18, release: 0.06 });
          wail(0.002 + first, long, 925, { glide: -0.8, arch: 0.2, loud: 1.4, attack: 0.06, release: 0.3 });
          if (rng() < 0.6) wail(first + long - 0.12, uniform(0.35, 0.55), 700, { glide: -0.5, loud: 0.7, attack: 0.06, release: 0.28 });
          bird.wait = first + long + logUniform([12, 50]);
          if (rng() < 0.4) kind.loons[1 - i].wait = first + long + uniform(0.8, 3); // the other one answers
        });
      }
      if (frogs > AUDIBLE) {
        for (const f of kind.frogs) {
          if (!due("frogs", f, [20, 90], [6, 40])) continue;
          // mostly a quick "rak-rak-rak", sometimes a few longer croaks that rise a little
          const long = rng() < 0.25, strikes = [], beat = f.beat * uniform(0.95, 1.05);
          let at = 0;
          for (let n = long ? 1 + Math.floor(2.5 * rng()) : 3 + Math.floor(8 * rng()); n > 0; n--) {
            const length = long ? uniform(0.2, 0.32) : uniform(0.09, 0.13);
            for (let t = 0; t < length; t += uniform(0.88, 1.12) / (beat * (long ? 1 + 0.3 * (t / length) : 1))) {
              const u = t / length;
              strikes.push({ at: at + t, loud: uniform(0.55, 1) * Math.min(1, 0.25 + 2 * u) * Math.min(1, 4 * (1 - u) + 0.2) });
            }
            at += long ? length + uniform(0.2, 0.45) : f.every * uniform(0.93, 1.08);
          }
          const pitch = f.pitch * uniform(0.96, 1.04);
          call("frogs", f, { wait: 0.002, strikes, pitch,
            modes: [[pitch, 1, 0.003], [f.mouth[0] * pitch, f.mouth[1] * (1.2 - 0.6 * f.far), 0.0025], [f.mouth[2] * pitch, f.mouth[3] * (1 - 0.8 * f.far), 0.002], [0.55 * pitch, 0.35, 0.004]],
            loose: 0.09, attack: 0.0008, rough: [0.4, 350], loud: 1.9 }, Knocks);
          f.wait = at + logUniform([0.8, 5]);
        }
      }
      if (woodpecker > AUDIBLE) {
        for (const w of kind.woodpeckers) {
          if (!due("woodpecker", w)) continue;
          if (rng() < 0.15) { w.pitch = logUniform([780, 1050]); w.pan = uniform(-0.9, 0.9); } // on to another tree
          // the strikes come faster and faster, swell quickly and fade away
          const count = 10 + Math.floor(5 * rng()), speed = uniform(0.92, 1.08), strikes = [];
          for (let n = 0, at = 0; n < count; n++) {
            const u = n / (count - 1);
            strikes.push({ at, loud: 10 ** ((-8 * (1 - Math.min(1, n / 1.5)) - 12 * Math.max(0, u - 0.3) ** 1.3 * 1.6 + uniform(-0.7, 0.7)) / 20) });
            at += speed * (0.038 + 0.022 * (1 - u) ** 1.4) * uniform(0.97, 1.03);
          }
          const { pitch } = w;
          call("woodpecker", w, { wait: 0.002, strikes, pitch,
            modes: [[pitch, 1, 0.007], [1.07 * pitch, 0.5, 0.009], [1.38 * pitch, 0.5, 0.005], [1.9 * pitch, 0.25, 0.003], [0.55 * pitch, 0.15, 0.008]],
            loose: 0.03, attack: 0.0007, click: 0.7 * (1.2 - w.far), wet: 0.6, loud: 1.6 }, Knocks);
          w.wait = 1 + logUniform([5, 30]);
        }
      }
      if (wolves > AUDIBLE && due("wolves", kind.pack)) {
        // often a single wolf; otherwise a few join in one after the other, never in step
        const count = rng() < 0.5 ? 1 : 2 + Math.floor(1.5 * rng()), first = Math.floor(4 * rng());
        let at = 0.002, last = 0;
        for (let n = 0; n < count + (rng() < 0.5 ? 1 : 0); n++) {
          const w = kind.wolves[(first + (n % count)) % 4], length = logUniform(rng() < 0.12 ? [5.5, 7] : [2, 5.5]), crack = rng() < 0.45 ? uniform(0.35, 1) : 0;
          call("wolves", w, {
            wait: at, length, pitch: w.pitch * uniform(0.93, 1.07), rise: uniform(3, 7), climb: uniform(0.07, 0.22), sag: uniform(1.5, 4.5), drop: uniform(1, 5),
            crack, jump: uniform(3, 6), attack: uniform(0.12, 0.35), partials: w.voice.map((v, n) => (n ? v * (1.1 - 0.5 * w.far) : v)), loud: 1.7 * uniform(0.7, 1),
          }, Howl);
          last = at + length;
          at += count === 1 ? length + uniform(2, 5) : uniform(2.5, 7);
        }
        kind.pack.wait = last + logUniform([25, 120]);
      }
      if (owl > AUDIBLE) {
        for (const o of kind.owls) {
          if (!due("owl", o)) continue;
          const height = o.pitch * 2 ** (this.params.hoot / 12), pause = uniform(3.2, 4.6), hoot = (wait, length, pitch, more) => call("owl", o, { wait, length, pitch: pitch * height, attack: 0.06, release: 0.18, loud: 1.4, overtone: 0.16, rough: [0.09, 80], ...more });
          hoot(0.002, uniform(0.8, 0.95), 915, { glide: -3.4, arch: 1.1 });
          hoot(0.9 + pause, 0.13, 750, { glide: -1.5, arch: 0.8, loud: 0.8, attack: 0.03, release: 0.06 });
          hoot(1.65 + pause, uniform(1.15, 1.4), 850, { glide: -2.2, arch: 1, throb: [0.7, uniform(4.5, 7)] });
          o.wait = 3 + pause + logUniform([7, 30]);
        }
      }
      if (raven > AUDIBLE) {
        for (const bird of kind.ravens) {
          if (!due("raven", bird)) continue;
          if (rng() < 0.4) { bird.pan = uniform(-0.9, 0.9); bird.far = uniform(0.6, 1.1); }
          const every = uniform(0.6, 1);
          let at = 0.002;
          for (let n = 1 + Math.floor(3.4 * rng()); n > 0; n--) {
            voice("raven", bird, this.calls.raven, { wait: at, loud: 1.3 * uniform(0.7, 1), shift: bird.pitch * uniform(0.94, 1.06), bright: -1 - bird.far, growl: [0.4, 55], rough: [0.5, 140], air: [1.3, 260, 930], wet: 0.8 });
            at += every * uniform(0.8, 1.25);
          }
          bird.wait = at + logUniform([7, 35]);
        }
      }
      if (gulls > AUDIBLE) {
        for (const bird of kind.gulls) {
          if (!due("gulls", bird)) continue;
          bird.pan = clamp(bird.pan + uniform(-0.4, 0.4), -0.9, 0.9);
          bird.far = uniform(0.85, 1.4); // always some way off
          let at = 0.002; // long, drawn-out calls only: the short laughing ones sounded like a small dog
          for (let n = 1 + Math.floor(2.5 * rng()); n > 0; n--) {
            voice("gulls", bird, this.calls.gull, { wait: at, loud: 1.7, stretch: uniform(0.95, 1.3), bright: -4, growl: [0.5, 55], rough: [0.45, 260], air: [0.2, 1500, 0], wet: 0.8 });
            at += uniform(1, 2);
          }
          bird.wait = at + logUniform([14, 70]);
        }
      }
      if (toads > AUDIBLE) {
        for (const toad of kind.toads) {
          if (!due("toads", toad, [30, 120], [8, 50])) continue;
          voice("toads", toad, this.calls.toad, { wait: 0.002, loud: uniform(0.7, 1.1), air: [0.05, 900, 0], stretch: uniform(1.15, 1.45), rough: [0.04, 90], water: true, wet: 0.3 });
          toad.wait = toad.every * uniform(0.85, 1.2);
        }
      }
      if (cowbells > AUDIBLE) {
        for (const cow of kind.cows) {
          if (!due("cowbells", cow, [30, 120], [5, 40])) continue;
          // the clapper swings when the cow pulls at the grass or takes a step
          let at = 0.002;
          for (let n = 1 + Math.floor(6 * rng() ** 1.5); n > 0; n--) {
            const { pitch, far, ring } = cow, loud = 0.95 * Math.exp(0.5 * clamp(gauss(), -2, 1));
            call("cowbells", cow, { wait: at, pitch, strikes: [{ at: 0, loud }], modes: [[pitch, 0.75, 0.24], ...[[0.4, 0.2], [0.25, 0.1], [0.4, 0.13], [0.3 * (1.2 - far), 0.09], [0.4 * (1.2 - far), 0.12], [0.25 * (1.2 - far), 0.1]].map(([loud, fade], n) => [ring[n] * pitch, loud, fade])], loose: 0.006, attack: 0.0008, click: 0.4 * (1.1 - far), loud: 1.1, wet: 0.6 }, Knocks);
            at += rng() < 0.5 ? uniform(0.13, 0.3) : uniform(0.35, 0.7);
          }
          cow.wait = at + logUniform([0.8, 7]);
        }
      }
      if (bees > AUDIBLE && due("bees", kind.bee)) {
        // one bumblebee flies by, sometimes with a stop at a flower
        const long = uniform(6, 13), side = rng() < 0.5 ? -1 : 1, stop = rng() < 0.6 ? 6 + Math.floor(12 * rng()) : -9, points = Array.from({ length: 24 }, (_, n) => n / 23);
        let hum = uniform(165, 200);
        const flight = {
          seconds: long, overtones: [-12, -4, 0, -12, -13, -14, -20, -20, -25, -26],
          pitch: points.map((_, n) => (hum += uniform(-11, 11) + 0.25 * (182 - hum)) * (Math.abs(n - stop) < 2 ? 1.12 : 1)),
          level: points.map((u, n) => -26 * (1 - Math.sin(Math.PI * u)) ** 1.5 - (Math.abs(n - stop) < 2 ? 16 : 0) + uniform(-1.5, 1.5)),
        };
        voice("bees", { pan: 0, far: kind.bee.far, pitch: 1 }, flight, { stretch: 1, loud: 1.5, rough: [0.35, 35], air: [0.3, 250, 550], path: [-side * uniform(0.5, 0.95), side * uniform(0.3, 0.95)], wet: 0.03 });
        kind.bee.wait = long + logUniform([5, 40]);
      }
      if (whales > AUDIBLE) {
        for (const whale of kind.whales) {
          if (!due("whales", whale)) continue;
          // a theme of two or three calls, sung again and again
          const theme = Array.from({ length: 2 + Math.floor(2 * rng()) }, () => [any(this.calls.whale), uniform(1, 3.2)]);
          let at = 0.002;
          for (let n = 2 + Math.floor(2 * rng()); n > 0; n--) {
            for (const [measured, pause] of theme) {
              const stretch = uniform(1.1, 1.6);
              voice("whales", { ...whale, pitch: 0.92 }, measured, { wait: at, loud: 1.4, stretch, bright: -0.5, growl: [0.3, 33], rough: [0.3, 60], air: [0.06, 900, 0], water: true, wet: 0.8 });
              at += measured.seconds * stretch + pause * uniform(0.8, 1.2);
            }
          }
          whale.wait = at + logUniform([5, 25]);
        }
      }
      const [left, right] = this.tail;
      kind.send.fill(0);
      kind.over.fill(0);
      kind.voices = kind.voices.filter((v) => {
        kind.block.fill(0);
        const alive = v.note.play(kind.block, this.rate);
        const { path, u } = v.note, pan = path ? path[0] + (path[1] - path[0]) * u : v.pan;
        const angle = ((clamp(pan * this.params.width, -1, 1) + 1) * Math.PI) / 4, gain = Math.SQRT2 * this.volume[v.layer];
        const l = gain * Math.cos(angle), r = gain * Math.sin(angle), wet = this.volume[v.layer] * v.wet;
        for (let i = 0; i < HOP; i++) {
          left[i] += kind.block[i] * l;
          right[i] += kind.block[i] * r;
          v.send[i] += kind.block[i] * wet;
        }

        return alive;
      });
      kind.woods.play(kind.send, left, right);
      kind.lake.play(kind.over, left, right);
    }

    next() {
      const { tail, out } = this
      this.animals(this.kinds.animals, this.dt * this.params.pace)
      for (let ch=0; ch<2; ch++) {
        for (let i=0; i<HOP; i++) out[ch][i] = MASTER * tail[ch][i]
        tail[ch].fill(0)
      }
      return out
    }
  }
  const engine = new Engine()
  engine.volume[layer] = (engine.params[layer] = 0.25) * 10 ** ((BALANCE[layer] ?? 0) / 20)
  return engine
}
