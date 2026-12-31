// rustc --edition=2021 probe.rs -o probe && ./probe FIELD.f32 X Y Z
mod flow;
fn main() {
    let mut args = std::env::args().skip(1);
    let data = std::fs::read(args.next().expect("field path")).expect("read field");
    let xyz = std::array::from_fn(|_| args.next().expect("direction").parse().expect("number"));
    let w = flow::sample(&data, xyz).expect("invalid field or direction");
    let [x, y, z] = w.wind_m_s;
    println!(
        "{:?}",
        [
            x,
            y,
            z,
            w.temperature_c,
            w.humidity_pct,
            w.convergence_s_inv,
            w.lift_km,
            w.shear_m_s_km,
            w.front
        ]
    );
}
