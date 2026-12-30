// Preview only. Surface tracers face the viewer on the near hemisphere.
// The sky-plane disk clips distant material by center, before projection.
export const foreground = `
uniform float bodyRadius;
float visibility(vec3 center,float kind){
 if(bodyRadius<=0.)return 1.;
 float z=dot(center,cross(u,v));
 if(kind==1.)return z<=0.?0.:.26+1.35*z/max(length(center),.00001);
 return z<0. && dot(center,center)-z*z<bodyRadius*bodyRadius ? 0.:1.;
}
`
export function visible(x, y, z, depth, kind, radius) {
  if (!radius) return 1
  if (kind === 1) return depth <= 0 ? 0 : 0.26 + (1.35 * depth) / Math.max(Math.hypot(x, y, z), 0.00001)
  return depth < 0 && x * x + y * y + z * z - depth * depth < radius * radius ? 0 : 1
}
