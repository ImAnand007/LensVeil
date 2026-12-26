export const biometricFrostVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const biometricFrostFragment = /* glsl */ `
  uniform sampler2D uTexture;
  uniform vec2 uCrop;
  uniform float uTime;
  uniform float uThemeMix;
  uniform float uUnlockProgress;
  uniform float uIsMatched;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float reveal = uIsMatched * uUnlockProgress;
    vec2 p = vUv - 0.5;
    if (length(max(abs(p) - 0.43, 0.0)) > 0.07) discard;
    float dist = length(p);
    float n = noise(vUv * 10.0 + uTime * 0.15);
    float frostAmt = 1.0 - smoothstep(reveal * 1.15 - 0.25, reveal * 1.15, dist);
    float lockMask = 1.0 - frostAmt;

    // Sample a coarse mip level for a consistent blur across source resolutions.
    ivec2 size = textureSize(uTexture, 0);
    float level = max(0.0, log2(float(max(size.x, size.y))) - 2.0);
    vec3 sharp = texture2D(uTexture, 0.5 + p * uCrop).rgb;
    vec3 blur = textureLod(uTexture, 0.5 + (p * 0.8 + (n - 0.5) * 0.025) * uCrop, level).rgb;
    vec3 tint = mix(vec3(0.08, 0.09, 0.16), vec3(0.82, 0.81, 0.93), uThemeMix);
    vec3 finalColor = mix(sharp, mix(blur, tint, 0.4), lockMask);

    float badge = 1.0 - smoothstep(0.14, 0.15, dist);
    finalColor = mix(finalColor, vec3(0.06, 0.06, 0.1), badge * 0.5 * lockMask);
    vec2 d = abs(p + vec2(0.0, 0.024)) - vec2(0.053, 0.039);
    float box = max(d.x, d.y);
    float shackle = length(vec2(p.x, max(p.y - 0.022, 0.0))) - 0.033;
    float stroke = min(abs(box), max(abs(shackle), 0.015 - p.y));
    finalColor = mix(finalColor, vec3(1.0), (1.0 - smoothstep(0.004, 0.011, stroke)) * lockMask);

    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), viewDir), 0.0), 3.0);
    vec3 rimColor = mix(vec3(0.22, 0.74, 0.97), vec3(0.01, 0.52, 0.78), uThemeMix);
    finalColor += rimColor * fresnel * (0.35 + 0.45 * reveal);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;
