import {useFrame} from '@react-three/fiber';
import {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D map; ${fragmentShader}`, uniforms: {map: {value: null}, ...uniforms}, depthTest: false, depthWrite: false, ...extra}));

/**
 * Bright parts of the picture spill light over what is next to them.
 * This is the only useFrame in the studio. It takes over drawing the frame and never looks at the clock, so frames can still render in any order.
 */
export const Bloom: React.FC<{power: number}> = ({power}) => {
  const kit = useMemo(() => {
    const target = () => new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false, type: THREE.HalfFloatType});
    return {
      copy: null as THREE.FramebufferTexture | null,
      targets: [target(), target(), target(), target()],
      // Keeps what is bright, or bright for its colour, so lamps and shiny edges glow and plain snow mostly doesn't.
      bright: pass(`void main(){ vec4 s = vec4(0.); vec2 d = fwidth(vUv) * .25;
        s += texture2D(map, vUv + d * vec2(-1.,-1.)); s += texture2D(map, vUv + d * vec2(1.,-1.)); s += texture2D(map, vUv + d * vec2(-1.,1.)); s += texture2D(map, vUv + d * vec2(1.,1.)); s *= .25;
        float top = max(s.r, max(s.g, s.b)); gl_FragColor = vec4(s.rgb * smoothstep(.72, 1.02, top), 1.); }`, {}),
      blur: pass(`uniform vec2 way; void main(){ vec3 c = vec3(0.); float n = 0.;
        for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 26.); c += texture2D(map, vUv + way * float(i)).rgb * w; n += w; } gl_FragColor = vec4(c / n, 1.); }`, {way: {value: new THREE.Vector2()}}),
      // Adds light without hiding the sky, which is drawn behind the canvas.
      add: pass(`uniform sampler2D wide; uniform float power; void main(){ vec3 c = (texture2D(map, vUv).rgb * .5 + texture2D(wide, vUv).rgb * .75) * power; gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * .35); }`, {wide: {value: null}, power: {value: 0}}, {
        transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      }),
    };
  }, []);
  useEffect(() => () => {
    kit.copy?.dispose();
    kit.targets.forEach((t) => t.dispose());
    [kit.bright, kit.blur, kit.add].forEach((q) => {
      q.material.dispose();
      q.dispose();
    });
  }, [kit]);

  useFrame(({gl, scene, camera}) => {
    gl.setRenderTarget(null);
    gl.autoClear = true;
    gl.render(scene, camera);
    if (power <= 0) return;
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    if (kit.copy?.image.width !== size.x || kit.copy.image.height !== size.y) {
      kit.copy?.dispose();
      kit.copy = new THREE.FramebufferTexture(size.x, size.y);
      kit.targets.forEach((t, i) => t.setSize(Math.ceil(size.x / (i < 2 ? 4 : 12)), Math.ceil(size.y / (i < 2 ? 4 : 12))));
    }
    gl.copyFramebufferToTexture(kit.copy);
    const [a, b, c, d] = kit.targets;
    const run = (quad: FullScreenQuad, map: THREE.Texture, to: THREE.WebGLRenderTarget | null, set: Record<string, unknown> = {}) => {
      const {uniforms} = quad.material as THREE.ShaderMaterial;
      uniforms.map.value = map;
      for (const [k, v] of Object.entries(set)) uniforms[k].value = v;
      gl.setRenderTarget(to);
      quad.render(gl);
    };
    gl.autoClear = false;
    run(kit.bright, kit.copy, a);
    run(kit.blur, a.texture, b, {way: new THREE.Vector2(1.2 / a.width, 0)});
    run(kit.blur, b.texture, a, {way: new THREE.Vector2(0, 1.2 / a.height)});
    run(kit.blur, a.texture, c, {way: new THREE.Vector2(1.1 / c.width, 0)});
    run(kit.blur, c.texture, d, {way: new THREE.Vector2(0, 1.1 / c.height)});
    run(kit.add, a.texture, null, {wide: d.texture, power});
    gl.autoClear = true;
  }, 1);
  return null;
};
