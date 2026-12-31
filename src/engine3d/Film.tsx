import {useFrame} from '@react-three/fiber';
import {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import type {Shot} from '../core/camera';
import type {Rig} from '../core/lighting';

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, unknown> = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; ${fragmentShader}`,
    uniforms: Object.fromEntries(Object.entries({map: null, ...uniforms}).map(([k, value]) => [k, {value}])),
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  }));

const depthOf = `uniform sampler2D depth; uniform vec2 range;
float metres(vec2 uv){ float z = texture2D(depth, uv).x * 2. - 1.; return 2. * range.x * range.y / (range.y + range.x - z * (range.y - range.x)); }`;
/** How far out of focus something is, 0 to 1. Close-ups have the shallowest focus, as on a real lens. */
const focusOf = `uniform float focus; uniform float deep; uniform float open;
float blurAt(float d){ return clamp((abs(d - focus) - deep) / d * open, 0., 1.); }`;
const noiseOf = 'float speck(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';

/** Puts a camera where a shot says. */
export const aim = (camera: THREE.PerspectiveCamera, shot: Shot) => {
  camera.position.set(...shot.position);
  camera.lookAt(...shot.target);
  camera.rotateZ((shot.roll * Math.PI) / 180);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
};

/**
 * Finishes the picture the way a film camera would: soft shade where things meet, a focused subject in front of a
 * soft background, blur along the camera's movement, glow round bright things, and a film-like colour curve.
 * This is the only useFrame in the studio. It takes over drawing the frame and never looks at the clock, so frames can still render in any order.
 */
export const Film: React.FC<{rig: Rig; shot: Shot; /** Where the camera was one frame ago. */ before: Shot; /** The camera travels with its subject, so the subject stays sharp. */ follows: boolean}> = ({rig, shot, before, follows}) => {
  const kit = useMemo(() => {
    const target = (options: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false, type: THREE.HalfFloatType, ...options});
    const picture = target({depthBuffer: true, samples: 4});
    picture.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const lens = {depth: null, range: new THREE.Vector2(), focus: 1, deep: 0, open: 0};
    return {
      picture,
      small: [target(), target()],
      tiny: [target(), target()],
      half: [target(), target(), target()],
      past: new THREE.PerspectiveCamera(),
      // Two looks at the depth around each point: how much of it is walled in by its neighbours.
      shade: pass(`${depthOf} ${noiseOf} uniform mat4 unproject; uniform vec2 texel; uniform float focal;
        vec3 place(vec2 uv){ float d = metres(uv); vec4 v = unproject * vec4(uv * 2. - 1., 0., 1.); v.xyz /= v.w; return v.xyz * (d / -v.z); }
        void main(){
          vec3 p = place(vUv);
          if (-p.z > 45.) { gl_FragColor = vec4(1.); return; }
          vec3 r = place(vUv + vec2(texel.x, 0.)) - p, l = p - place(vUv - vec2(texel.x, 0.)), u = place(vUv + vec2(0., texel.y)) - p, d = p - place(vUv - vec2(0., texel.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
          float reach = .5; float px = clamp(reach * focal / -p.z, 3., 60.); float turn = speck(gl_FragCoord.xy) * 6.2832; float sum = 0.;
          for (int i = 0; i < 12; i++) {
            float k = (float(i) + .5) / 12.; float a = turn + float(i) * 2.39996;
            vec3 v = place(vUv + vec2(cos(a), sin(a)) * sqrt(k) * px * texel) - p; float far = length(v);
            sum += max(0., dot(n, v) / (far + 1e-4) - .12) * smoothstep(reach * 1.6, reach * .3, far);
          }
          gl_FragColor = vec4(vec3(mix(clamp(1. - sum / 12. * 3.4, 0., 1.), 1., smoothstep(20., 45., -p.z))), 1.);
        }`, {depth: null, range: lens.range, unproject: new THREE.Matrix4(), texel: new THREE.Vector2(), focal: 1}),
      soften: pass(`${depthOf} uniform vec2 texel; void main(){ float here = metres(vUv); float s = 0., n = 0.;
        for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 at = vUv + (vec2(float(x), float(y)) + .5) * texel; float w = step(abs(metres(at) - here), here * .03) + .001; s += texture2D(map, at).r * w; n += w; }
        gl_FragColor = vec4(vec3(s / n), 1.); }`, {depth: null, range: lens.range, texel: new THREE.Vector2()}),
      // Gathers a disc of light for whatever is out of focus. Sharp things don't leak into it.
      defocus: pass(`${depthOf} ${focusOf} ${noiseOf} uniform vec2 texel; uniform float widest;
        void main(){
          float here = metres(vUv); float size = blurAt(here); vec4 c = texture2D(map, vUv); float n = 1.;
          float turn = speck(gl_FragCoord.xy) * 6.2832;
          if (size > .02) for (int i = 0; i < 26; i++) {
            float r = sqrt((float(i) + .6) / 26.) * size * widest; float a = turn + float(i) * 2.39996;
            vec2 at = vUv + vec2(cos(a), sin(a)) * r * texel; float d = metres(at);
            float s = blurAt(d) * widest; if (d > here) s = min(s, size * widest);
            float w = smoothstep(r - 1.5, r + .5, s); vec4 q = texture2D(map, at);
            c += vec4(min(q.rgb, vec3(6.)), min(q.a, 1.)) * w; n += w;
          }
          gl_FragColor = c / n;
        }`, {...lens, texel: new THREE.Vector2(), widest: 1}),
      bright: pass(`uniform vec2 texel; void main(){ vec3 s = vec3(0.);
        for (int i = 0; i < 4; i++) { vec3 q = texture2D(map, vUv + texel * vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.)).rgb; s += min(q, vec3(5.)); } s *= .25;
        float top = max(s.r, max(s.g, s.b)); gl_FragColor = vec4(s * smoothstep(.85, 1.7, top), 1.); }`, {texel: new THREE.Vector2()}),
      blur: pass(`uniform vec2 way; void main(){ vec3 c = vec3(0.); float n = 0.;
        for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 26.); c += texture2D(map, vUv + way * float(i)).rgb * w; n += w; } gl_FragColor = vec4(c / n, 1.); }`, {way: new THREE.Vector2()}),
      finish: pass(`${depthOf} ${focusOf} ${noiseOf} uniform sampler2D soft; uniform sampler2D shade; uniform sampler2D glow; uniform sampler2D wide; uniform float power; uniform float exposure; uniform mat4 travel; uniform vec2 screen; uniform vec3 dark; uniform float follows;
        vec4 look(vec2 at){ vec4 c = texture2D(map, at); c.a = min(c.a, 1.); c.rgb *= mix(vec3(1.), mix(dark, vec3(1.), texture2D(shade, at).r), .85); return mix(c, texture2D(soft, at), smoothstep(.05, .3, blurAt(metres(at)))); }
        // Keeps colours true and rolls off only the brightest light, after the Khronos neutral curve.
        vec3 curve(vec3 c){ c *= exposure; float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25 * x * x : .04; float top = max(c.r, max(c.g, c.b)); if (top < .76) return c; float t = 1. - .0576 / (top + .24 - .76); c *= t / top; return mix(vec3(t), c, 1. / (.15 * (top - t) + 1.)); }
        void main(){
          vec4 was = travel * vec4(vUv * 2. - 1., texture2D(depth, vUv).x * 2. - 1., 1.);
          vec2 move = clamp((vUv - (was.xy / was.w * .5 + .5)) * .6, vec2(-.12), vec2(.12));
          move *= mix(1., smoothstep(.6, 1.6, abs(metres(vUv) - focus)), follows);
          vec4 c;
          if (length(move * screen) > 1.2) { c = vec4(0.); float j = speck(gl_FragCoord.xy); for (int i = 0; i < 7; i++) c += look(vUv + move * ((float(i) + j) / 7. - .5)); c /= 7.; } else c = look(vUv);
          vec3 spill = (texture2D(glow, vUv).rgb * .5 + texture2D(wide, vUv).rgb * .8) * power;
          vec3 base = curve((c.rgb + spill * c.a) / max(c.a, .001));
          base = mix(base * 12.92, 1.055 * pow(max(base, vec3(.0001)), vec3(1. / 2.4)) - .055, step(.0031308, base));
          // A gentle S-curve: deeper shadows, brighter lights, the middle left alone.
          base = clamp(base, 0., 1.); base = mix(base, base * base * (3. - 2. * base), .4);
          base += (speck(gl_FragCoord.xy) - .5) / 255.;
          vec3 over = pow(spill, vec3(.6)) * (1. - c.a);
          gl_FragColor = vec4(base * c.a + over, max(c.a, max(over.r, max(over.g, over.b)) * .4));
        }`, {...lens, soft: null, shade: null, glow: null, wide: null, power: 0, exposure: 1, travel: new THREE.Matrix4(), screen: new THREE.Vector2(), dark: new THREE.Color(), follows: 0}),
    };
  }, []);
  useEffect(() => () => {
    kit.picture.depthTexture?.dispose();
    [kit.picture, ...kit.small, ...kit.tiny, ...kit.half].forEach((t) => t.dispose());
    [kit.shade, kit.soften, kit.defocus, kit.bright, kit.blur, kit.finish].forEach((q) => {
      q.material.dispose();
      q.dispose();
    });
  }, [kit]);

  useFrame(({gl, scene, camera: any}) => {
    const camera = any as THREE.PerspectiveCamera;
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    const {picture, small, tiny, half} = kit;
    if (picture.width !== size.x || picture.height !== size.y) {
      picture.setSize(size.x, size.y);
      const fit = (list: THREE.WebGLRenderTarget[], n: number) => list.forEach((t) => t.setSize(Math.ceil(size.x / n), Math.ceil(size.y / n)));
      fit(half, 2);
      fit(small, 4);
      fit(tiny, 12);
    }
    gl.autoClear = true;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(picture);
    gl.render(scene, camera);

    const [w, h] = [half[0].width, half[0].height];
    const texel = new THREE.Vector2(1 / w, 1 / h);
    const depth = picture.depthTexture;
    const range = new THREE.Vector2(camera.near, camera.far);
    const focus = camera.position.distanceTo(new THREE.Vector3(...shot.target));
    // Everything within an arm's length of the subject stays sharp, and wide shots stay sharp nearly throughout.
    const lens = {depth, range, focus, deep: 0.45 + focus * 0.09, open: THREE.MathUtils.clamp(3.4 / focus, 0.12, 1.15)};
    const run = (quad: FullScreenQuad, map: THREE.Texture | null, to: THREE.WebGLRenderTarget | null, set: Record<string, unknown> = {}) => {
      const {uniforms} = quad.material as THREE.ShaderMaterial;
      uniforms.map.value = map;
      for (const [k, v] of Object.entries(set)) uniforms[k].value = v;
      gl.setRenderTarget(to);
      quad.render(gl);
    };
    run(kit.shade, null, half[0], {depth, range, unproject: camera.projectionMatrixInverse, texel, focal: h / 2 / Math.tan((camera.fov * Math.PI) / 360)});
    run(kit.soften, half[0].texture, half[1], {depth, range, texel});
    run(kit.defocus, picture.texture, half[2], {...lens, texel, widest: h * 0.014});
    run(kit.bright, picture.texture, small[0], {texel});
    run(kit.blur, small[0].texture, small[1], {way: new THREE.Vector2(1.2 / small[0].width, 0)});
    run(kit.blur, small[1].texture, small[0], {way: new THREE.Vector2(0, 1.2 / small[0].height)});
    run(kit.blur, small[0].texture, tiny[0], {way: new THREE.Vector2(1.1 / tiny[0].width, 0)});
    run(kit.blur, tiny[0].texture, tiny[1], {way: new THREE.Vector2(0, 1.1 / tiny[0].height)});
    kit.past.copy(camera);
    aim(kit.past, before);
    const travel = new THREE.Matrix4().multiplyMatrices(kit.past.projectionMatrix, kit.past.matrixWorldInverse).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    run(kit.finish, picture.texture, null, {...lens, soft: half[2].texture, shade: half[1].texture, glow: small[0].texture, wide: tiny[1].texture, power: rig.bloom, exposure: rig.exposure, travel, screen: size, dark: new THREE.Color(rig.fill.color).multiplyScalar(0.22), follows: follows ? 1 : 0});
  }, 1);
  return null;
};
