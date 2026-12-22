import * as THREE from 'three';

export interface SkyDomeBundle {
  mesh: THREE.Mesh;
  dispose: () => void;
}

/**
 * Custom ShaderMaterial overcast atmospheric sky dome matching our misty
 * cool slate-blue proving ground aesthetic and horizon fog color.
 */
export function createSkyDome(radius = 360): SkyDomeBundle {
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#425363') },
      uMidColor: { value: new THREE.Color('#6f8291') },
      uHorizonColor: { value: new THREE.Color('#9eacb7') },
      uSunGlowColor: { value: new THREE.Color('#dce6ef') },
      uSunDirection: { value: new THREE.Vector3(-0.35, 0.52, -0.78).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDirection;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth overcast sky gradient from misty horizon to cool steel zenith
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenithColor, smoothstep(0.24, 0.92, h));

        // Subtle diffused cloud bands via soft trig layering
        float bandA = sin(dir.x * 5.0 + dir.z * 3.0) * 0.5 + 0.5;
        float bandB = cos(dir.x * 9.0 - dir.z * 7.0) * 0.5 + 0.5;
        float cloud = smoothstep(0.3, 0.85, (bandA * 0.6 + bandB * 0.4)) * smoothstep(0.02, 0.35, h) * (1.0 - smoothstep(0.65, 1.0, h));
        sky = mix(sky, uSunGlowColor, cloud * 0.14);

        // Soft diffused sun break behind upper mist
        float sunDot = max(dot(dir, uSunDirection), 0.0);
        float halo = pow(sunDot, 10.0) * 0.36;
        float core = pow(sunDot, 120.0) * 0.45;
        sky += uSunGlowColor * (halo + core);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
