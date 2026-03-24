"use client";

import { useMemo } from "react";
import * as THREE from "three";

// Full-screen quad rendered behind everything in the 3D scene
// Radial gradient: #FAF8F5 at center → #EDEBE6 at edges
export default function BackgroundVignette() {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uColorCenter: { value: new THREE.Color("#FAF8F5") },
        uColorEdge: { value: new THREE.Color("#EDEBE6") },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColorCenter;
        uniform vec3 uColorEdge;
        varying vec2 vUv;
        void main() {
          vec2 center = vec2(0.5, 0.5);
          float dist = distance(vUv, center) * 1.6;
          float t = smoothstep(0.0, 1.0, dist);
          vec3 color = mix(uColorCenter, uColorEdge, t);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
  }, []);

  return (
    <mesh renderOrder={-1000} frustumCulled={false} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}
