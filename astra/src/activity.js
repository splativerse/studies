// Interior zones are schematic fractions of the radius. The solar profile
// is the reference. Thin burning shells and compact cores are enlarged.
export function zones([id, T, R, M]) {
  const conv = ['Convective envelope', 1, '#ee663a']
  const rad = ['Radiative envelope', 1, '#9eaef8']
  const h = ['H fusion', 0.25, '#fff3ac']
  const he = ['He fusion', 0.13, '#ffec86']
  const shell = ['H-burning shell', 0.19, '#fa962e']
  if (id === 'White dwarf')
    return [
      ['Degenerate C/O', 0.91, '#b3d8ff'],
      ['He / H blanket', 1, '#f7fdff'],
    ]
  if (id === 'Brown dwarf')
    return [
      ['Convective interior', 0.92, '#cb6556'],
      ['Cool atmosphere', 1, '#9b5140'],
    ]
  if (id === 'K giant') return [['Inert He core', 0.13, '#ffd9aa'], shell, conv]
  if (id.includes('supergiant')) return [he, shell, id.startsWith('Red') ? conv : rad]
  if (M < 0.35)
    return [
      ['H fusion · mixed', 0.28, '#ffed9e'],
      ['Convection to center', 1, '#f2824b'],
    ]
  if (M >= 1.3) return [['Convective H core', Math.min(0.51, 0.18 + 0.075 * Math.log2(M)), '#ffe985'], rad]
  return [h, ['Radiative zone', Math.min(0.94, 0.71 + 0.68 * (M - 1)), '#ffab39'], conv]
}
// Log10 mass loss in solar masses/yr, speed km/s, log10 surface
// field in gauss, log10 coronal fraction and an illustrative rotation period.
export function activity(star) {
  const [id, T, R, M] = star
  const [loss, speed, field, xray, rotation] =
    id === 'White dwarf'
      ? [-18, 2000, 5, -10, 1]
      : id === 'Brown dwarf'
        ? [-18, 200, 3, -8, 0.4]
        : id === 'Red supergiant'
          ? [-6, 20, 0, -10, 1500]
          : id === 'Blue supergiant'
            ? [-6.5, 900, 1, -7, 30]
            : id === 'K giant'
              ? [-10, 45, 0.5, -8, 80]
              : T > 15000
                ? [-7, 2000, 2, -7, 4]
                : T > 7200
                  ? [-12, 650, 1, -9, 3]
                  : M < 0.6
                    ? [-14, 430, 3, -3.5, 5]
                    : [-13.7, 420, 0.5, -6.5, 25]
  return {
    loss,
    speed,
    field,
    xray,
    rotation,
    flare: 0,
    tilt: 22,
    opening: 100,
    day: 0,
    dust: 1.8,
    pulse: 6,
    rough: id === 'Red supergiant' ? 80 : id === 'Blue supergiant' ? 18 : id === 'K giant' ? 22 : 0,
  }
}
export function wind(s, q) {
  const mdot = (10 ** q.loss * 1.98847e30) / 31557600
  const v = q.speed * 1000,
    r = 10 * s.R * 695700000
  return {
    dipoleAtTen: 10 ** q.field / 1000,
    density: mdot / (4 * Math.PI * r * r * v),
    windPower: 0.5 * mdot * v * v,
    turn: r / (v * q.rotation * 86400),
  }
}
// Compact proxies, per natural logarithm of photon energy (eV).
export function emission(E, T, q) {
  const x = E / (8.617333262e-5 * T)
  const thermal = x > 700 ? 0 : ((15 / Math.PI ** 4) * x ** 4) / Math.expm1(x)
  const band = (center, width) =>
    Math.exp(-0.5 * (Math.log(E / center) / width) ** 2) / (Math.sqrt(2 * Math.PI) * width)
  const coronal = 10 ** q.xray * band(650, 1.25)
  const radio = 10 ** (q.xray - 6) * band(4e-5, 1.6)
  const burst = (q.flare / 100) * (2e-4 * band(1.2e4, 1.3) + 1e-9 * band(1e6, 0.9) + 1e-8 * band(4e-5, 1.5))
  return { thermal, coronal, radio, burst, total: thermal + coronal + radio + burst }
}
export function variable(q, day = q.day) {
  const theta = (day / 400) * 2 * Math.PI
  const radius = 1 + 0.01 * q.pulse * Math.sin(theta)
  const temp = 1 - 0.007 * q.pulse * Math.sin(theta - 0.75)
  const intrinsic = radius ** 2 * temp ** 4
  const depth = q.dust * Math.exp(-0.5 * ((day - 460) / 68) ** 2)
  const cooling = 1 - 0.25 * Math.exp(-0.5 * ((day - 395) / 46) ** 2)
  const observed = intrinsic * (0.42 + 0.58 * cooling * Math.exp(-depth))
  return { radius, temp, intrinsic, depth, cooling, observed }
}
