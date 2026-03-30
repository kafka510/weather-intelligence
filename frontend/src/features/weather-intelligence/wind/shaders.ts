/**
 * shaders.ts — GLSL vertex + fragment shaders for the Earth Nullschool
 * GPU wind-particle system.
 *
 * Vertex attributes (per particle, DynamicDrawUsage):
 *   aAge   — normalised lifetime  0 → 1
 *   aSpeed — normalised wind speed 0 → 1
 *
 * Uniforms:
 *   uPointSize  — base point size in pixels
 *   uPixelRatio — window.devicePixelRatio for crisp rendering on HiDPI
 */

// ── Vertex shader ─────────────────────────────────────────────────────────────

export const WIND_VERTEX_SHADER = /* glsl */ `
  attribute float aAge;
  attribute float aSpeed;

  uniform float uPointSize;
  uniform float uPixelRatio;

  varying float vAge;
  varying float vSpeed;

  void main() {
    vAge   = aAge;
    vSpeed = aSpeed;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Scale point with perspective: larger when close, smaller when far.
    // The 300.0 constant keeps sizes visually consistent at globe-viewing distance.
    gl_PointSize = uPointSize * (300.0 / -mvPos.z) * uPixelRatio;
  }
`;

// ── Fragment shader ───────────────────────────────────────────────────────────

export const WIND_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  #define PI 3.14159265358979323846

  varying float vAge;
  varying float vSpeed;

  void main() {
    // ── Circular clip ───────────────────────────────────────────────────────
    // gl_PointCoord is [0,1]×[0,1]; centre the test at 0.5.
    float r = length(gl_PointCoord - 0.5) * 2.0;   // 0 = centre, 1 = edge
    if (r > 1.0) discard;

    // ── Radial glow ─────────────────────────────────────────────────────────
    // Tight bright core with a rapid fall-off — keeps each point small & sharp.
    float glow = pow(1.0 - smoothstep(0.0, 0.8, r), 2.5);

    // ── Trail fade ──────────────────────────────────────────────────────────
    // vAge = 1.0 at the head (brightest), 0.0 at the tail (invisible).
    // Power curve makes the head sharply bright and the tail decay quickly.
    float fade = pow(vAge, 1.8);

    // ── Colour gradient: deep navy → electric blue → aqua → near-white ──────
    // Calm winds feel deep and cool; strong winds burst bright like aurora.
    vec3 c0 = vec3(0.02, 0.06, 0.38);   // deep navy    (calm)
    vec3 c1 = vec3(0.0,  0.38, 0.92);   // electric blue (light breeze)
    vec3 c2 = vec3(0.0,  0.82, 0.92);   // aqua-cyan    (moderate)
    vec3 c3 = vec3(0.82, 0.97, 1.0);    // near-white   (strong)

    vec3 color;
    float s = clamp(vSpeed, 0.0, 1.0);

    if (s < 0.333) {
      color = mix(c0, c1, s / 0.333);
    } else if (s < 0.667) {
      color = mix(c1, c2, (s - 0.333) / 0.334);
    } else {
      color = mix(c2, c3, (s - 0.667) / 0.333);
    }

    // ── Brightness boost by speed ───────────────────────────────────────────
    color *= 0.8 + vSpeed * 0.8;

    // ── Compose and discard near-transparent fragments ──────────────────────
    float alpha = glow * fade;
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;
