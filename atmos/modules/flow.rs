// Atmos flow v1 reference sampler for Modules. Read the JSON metadata first
// and reject unknown versions, dimensions or channels. No renderer state.
pub const WIDTH: usize = 128;
pub const HEIGHT: usize = 65;
pub const STRIDE: usize = 9;
pub const BYTES: usize = WIDTH * HEIGHT * STRIDE * 4;

#[derive(Debug)]
pub struct Weather {
    pub wind_m_s: [f64; 3],
    pub temperature_c: f64,
    pub humidity_pct: f64,
    pub convergence_s_inv: f64,
    pub lift_km: f64,
    pub shear_m_s_km: f64,
    pub front: f64,
}

/// Root-local radial direction. North +Y, longitude 0 at +X and east toward +Z.
/// Use the coarse sample to drive a local generator. The exported site table
/// also includes the JS subgrid correction and full Atmos column decisions.
pub fn sample(data: &[u8], [x, y, z]: [f64; 3]) -> Option<Weather> {
    let norm = x * x + y * y + z * z;
    if data.len() != BYTES || !norm.is_finite() || norm == 0.0 {
        return None;
    }
    let scale = WIDTH as f64 / std::f64::consts::TAU;
    let u = z.atan2(x) * scale + WIDTH as f64;
    let v = y.atan2(x.hypot(z)) * scale + (HEIGHT - 1) as f64 / 2.0;
    let i = u.floor() as usize % WIDTH;
    let j = (v.floor() as usize).min(HEIGHT - 2);
    let du = u - u.floor();
    let dv = v - j as f64;
    let mut row = [0.; STRIDE];
    for (k, channel) in row.iter_mut().enumerate() {
        let read = |x: usize, y: usize| {
            let start = 4 * ((y * WIDTH + x % WIDTH) * STRIDE + k);
            f32::from_le_bytes(data[start..start + 4].try_into().unwrap()) as f64
        };
        let line = |y| read(i, y) * (1. - du) + read(i + 1, y) * du;
        *channel = line(j) * (1. - dv) + line(j + 1) * dv;
        if !channel.is_finite() {
            return None;
        }
    }
    let radial = (row[0] * x + row[1] * y + row[2] * z) / norm;
    Some(Weather {
        wind_m_s: [
            row[0] - radial * x,
            row[1] - radial * y,
            row[2] - radial * z,
        ],
        temperature_c: row[3],
        humidity_pct: row[4],
        convergence_s_inv: row[5],
        lift_km: row[6],
        shear_m_s_km: row[7],
        front: row[8],
    })
}
