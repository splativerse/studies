import { stream, omega, tau, clamp } from './model.js'
import { Vector4 } from 'three'
// World-space ripple phases stay continuous as the eye moves. The fragment
// footprint splits slope power between resolved normals and the sun lobe.
export function ripples(p, seed, env) {
  const rnd = stream(seed ^ 0x137b85),
    modes = [],
    phase = []
  const air = env?.air ?? p.air
  const drive = clamp((p.wind * Math.sqrt(((air / 1.22) * 1025) / p.rho)) / 14)
  const cap = tau * Math.sqrt((0.001 * p.tension) / (p.rho * p.gravity))
  for (let i = 0; i < 32; i++) {
    const wavelength =
      Math.min(cap * 0.6, 0.003 * p.span) *
      Math.pow(Math.max(2, (0.042 * p.span) / Math.min(cap * 0.6, 0.003 * p.span)), (i + rnd()) / 32)
    const k = tau / wavelength
    const a = ((p.heading + (p.windAngle ?? 0)) * tau) / 360 + (rnd() - 0.5) * 2.4
    const nu = (env?.viscosity ?? p.mu) / p.rho
    const w = omega(p, k)
    const strength = drive * 0.043 * Math.exp((-2 * nu * k * k * tau) / w)
    modes.push(new Vector4(k * Math.cos(a), k * Math.sin(a), strength, rnd() * tau))
    phase.push(w + k * p.current * Math.cos(a - (p.heading * tau) / 360))
  }
  return { modes, phase, offsets: modes.map((m) => m.w) }
}
export const fragment = `
 varying vec3 N,C,P;
 varying vec3 layer;
 uniform float r0,lava,eta,span,detail;
 uniform vec4 waves[32];
 void main(){
  vec3 n=normalize(N),eye=normalize(cameraPosition-P);
  float coverage=clamp(layer.y,0.,1.);
  float foam=clamp(layer.x,0.,1.);
  float closeness=1.-.65*smoothstep(.24,1.6,length(cameraPosition-P)/span);
  vec2 slope=vec2(0.);
  float variance=0.;
  vec2 dx=dFdx(P.xz),dy=dFdy(P.xz);
  if(detail>.0 && lava<.5){
   for(int i=0;i<32;i++){
    vec4 mode=waves[i];
    float pixel=length(vec2(dot(mode.xy,dx),dot(mode.xy,dy)));
    float f=(1.-smoothstep(1.,3.,pixel))*closeness;
    float strength=mode.z*(1.-coverage)*(1.-foam)*detail;
    slope+=normalize(mode.xy)*cos(dot(mode.xy,P.xz)+mode.w)*strength*f;
    variance+=.5*strength*strength*(1.-f*f);
   }
  }
  n=normalize(n-vec3(slope.x,0.,slope.y)*n.y);
  vec3 R=reflect(-eye,n);
  vec3 L=normalize(vec3(-.54,.48,-.7));
  float fresnel=r0+(1.-r0)*pow(1.-clamp(dot(eye,n),0.,1.),5.);
  float gleam=clamp(dot(L,R),0.,1.);
  vec3 sky=mix(vec3(1.8,2.,2.1),vec3(.12,.34,.65),smoothstep(.0,.8,R.y));
  float rough=1.+250.*variance;
  sky+=vec3(1.,.81,.54)*(1.1*pow(gleam,12.)+6.*pow(gleam,95.)+35./rough*pow(gleam,620./rough));
  sky*=.42+.58*smoothstep(-.16,.06,R.y);
  float lambert=max(0.,dot(L,n));
  vec3 c=C*(.42+lambert*.96);
  if(detail>0. && lava<.5){
   vec3 ray=refract(-eye,n,1./eta);
   float path=max(.001,layer.z+P.y)/max(.15,-ray.y);
   vec2 floorP=(P.xz+path*ray.xz)/max(.015,span*.022);
   float glint=pow(max(0.,sin(floorP.x+2.6*sin(floorP.y))*.5+.5),9.);
   vec3 tint=exp(-path*vec3(.65,.22,.28));
   c=mix(c,vec3(.48,.44,.29)*(.86+.38*glint),tint*detail*closeness*(1.-foam));
  }
  c=mix(c,sky,fresnel);
  if(lava>.5)c=C*(.35+lambert+.9*C.r)+sky*.022;
  c=mix(c,C*(.68+.52*lambert),coverage);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`
