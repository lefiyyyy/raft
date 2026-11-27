// Uniforms shared by the ocean and by every patched PBR material (so submerged
// geometry is tinted by water depth and receives caustics).
import * as THREE from 'three';

const MAXW = 8;
export const U = {
  uTime: { value: 0 },
  uWaveA: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, // dir.xy, k, amplitude
  uWaveB: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, // steepness, phase, omega, 0
  uWaveCount: { value: 6 },
  uUWColor: { value: new THREE.Color(0x0a3a48) },
  uUWDensity: { value: 0.5 },
  uCamUnder: { value: 0 },
  uSunI: { value: 1 },
  uNoise: { value: null },
  uRaftY: { value: 0 }
};
export const MAX_WAVES = MAXW;

export const WAVE_GLSL = /* glsl */`
uniform vec4 uWaveA[${MAXW}];
uniform vec4 uWaveB[${MAXW}];
uniform int uWaveCount;
float waveHeight(vec2 p){
  float h = 0.0;
  for(int i=0;i<${MAXW};i++){
    if(i>=uWaveCount) break;
    vec4 a = uWaveA[i];
    h += a.w * sin(a.z * dot(a.xy, p) + uWaveB[i].y);
  }
  return h;
}
`;

// Patch a built-in material so it is attenuated below the water line and
// receives animated caustics. Works with instancing.
export function patchUnderwater(mat, opts = {}) {
  const caust = opts.caustics !== false;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: U.uTime, uWaveA: U.uWaveA, uWaveB: U.uWaveB, uWaveCount: U.uWaveCount,
      uUWColor: U.uUWColor, uUWDensity: U.uUWDensity, uCamUnder: U.uCamUnder, uSunI: U.uSunI, uNoise: U.uNoise
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + WAVE_GLSL + '\nvarying vec3 vUWPos;\nvarying float vUWWaterY;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 uwWP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          uwWP = instanceMatrix * uwWP;
        #endif
        uwWP = modelMatrix * uwWP;
        vUWPos = uwWP.xyz;
        vUWWaterY = waveHeight(uwWP.xz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vUWPos; varying float vUWWaterY;
        uniform vec3 uUWColor; uniform float uUWDensity; uniform float uCamUnder; uniform float uSunI; uniform float uTime;
        uniform sampler2D uNoise;
        float uwCaustic(vec2 p){
          float a = texture2D(uNoise, p*0.11 + vec2(uTime*0.021, uTime*0.013)).r;
          float b = texture2D(uNoise, p*0.143 - vec2(uTime*0.017, -uTime*0.024)).g;
          float r = 1.0 - abs(a-b)*3.2;
          return pow(clamp(r,0.0,1.0), 7.0);
        }`)
      .replace('#include <fog_fragment>', `
        {
          float uwD = vUWWaterY - vUWPos.y;
          if (uwD > 0.0) {
            ${caust ? 'gl_FragColor.rgb += gl_FragColor.rgb * uwCaustic(vUWPos.xz) * 2.2 * uSunI * exp(-uwD*0.16) * smoothstep(0.0,0.4,uwD);' : ''}
            if (uCamUnder < 0.5) {
              float att = 1.0 - exp(-uwD * uUWDensity);
              gl_FragColor.rgb = mix(gl_FragColor.rgb, uUWColor * mix(1.0, 0.3, smoothstep(3.0, 28.0, uwD)), att);
            }
          }
        }
        #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => 'uw' + (caust ? 1 : 0) + (opts.key || '');
  return mat;
}
