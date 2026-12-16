/* ============================================================
   AgentSmith — WebGL stage
   A single-pass SDF raymarcher: Agent Smith pointing at the
   terminal, EVE floating above it. Transparent background so
   the warm paper shows through.
   ============================================================ */

const FOV = (34 * Math.PI) / 180;
const TAN_HALF = Math.tan(FOV / 2);

const VERT = `#version 300 es
precision highp float;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2  uRes;
uniform float uTime;
uniform vec2  uPointer;
uniform float uDist;
uniform float uLookY;
uniform float uTanHalf;
uniform vec2  uSmithPos;
uniform float uSmithScale;
uniform vec2  uEvePos;
uniform float uEveScale;
uniform float uEveYaw;
uniform float uEveTilt;
uniform float uEyePulse;
uniform float uSteps;

#define TMAX 16.0

mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float sdSphere(vec3 p, float r) { return length(p) - r; }

float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / k1;
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a;
  float l2 = dot(ba, ba);
  float rr = r1 - r2;
  float a2 = l2 - rr * rr;
  float il2 = 1.0 / l2;
  vec3 pa = p - a;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 x = pa * l2 - ba * y;
  float x2 = dot(x, x);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

float sdBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

/* ── scene ─────────────────────────────────────────────── */

vec2 mapSmith(vec3 p) {
  vec3 c = vec3(uSmithPos + vec2(0.14, 0.44) * uSmithScale, 0.0);
  float bd = length(p - c) - 1.06 * uSmithScale;
  if (bd > 0.16) return vec2(bd, 0.0);

  vec3 q = (p - vec3(uSmithPos, 0.0)) / uSmithScale;
  q.xz = rot2(0.22) * q.xz;

  /* jacket */
  float suit = sdRoundCone(q, vec3(0.0, 0.20, 0.0), vec3(0.0, 0.80, 0.0), 0.140, 0.198);
  suit = smin(suit, sdEllipsoid(q - vec3(0.0, 0.745, 0.0), vec3(0.219, 0.18, 0.142)), 0.10);
  suit = smin(suit, sdEllipsoid(q - vec3(0.0, 0.215, 0.0), vec3(0.158, 0.122, 0.13)), 0.08);

  /* squared shoulders */
  float shL = sdBox(q - vec3(-0.222, 0.782, 0.0), vec3(0.072, 0.05, 0.078), 0.045);
  float shR = sdBox(q - vec3( 0.222, 0.782, 0.0), vec3(0.072, 0.05, 0.078), 0.045);
  suit = smin(suit, smin(shL, shR, 0.08), 0.06);

  float legs = sdCapsule(q, vec3(-0.098, 0.21, 0.0), vec3(-0.128, -0.95, 0.0), 0.072);
  legs = smin(legs, sdCapsule(q, vec3(0.098, 0.21, 0.0), vec3(0.132, -0.95, 0.0), 0.072), 0.05);
  suit = smin(suit, legs, 0.07);

  float armL = sdRoundCone(q, vec3(-0.222, 0.79, 0.0), vec3(-0.318, 0.575, 0.015), 0.058, 0.045);
  armL = smin(armL, sdRoundCone(q, vec3(-0.318, 0.575, 0.015), vec3(-0.298, 0.385, 0.07), 0.045, 0.037), 0.02);
  float armR = sdRoundCone(q, vec3(0.222, 0.79, 0.0), vec3(0.44, 0.705, 0.05), 0.058, 0.046);
  armR = smin(armR, sdRoundCone(q, vec3(0.44, 0.705, 0.05), vec3(0.628, 0.648, 0.135), 0.046, 0.038), 0.02);
  suit = smin(suit, min(armL, armR), 0.045);

  /* skin: head, nose, neck, ears, hands */
  float skin = sdEllipsoid(q - vec3(0.0, 1.055, 0.008), vec3(0.114, 0.144, 0.118));
  skin = smin(skin, sdEllipsoid(q - vec3(0.0, 1.034, 0.108), vec3(0.024, 0.034, 0.036)), 0.02);
  skin = smin(skin, sdCapsule(q, vec3(0.0, 0.85, 0.0), vec3(0.0, 0.985, 0.0), 0.054), 0.03);
  skin = smin(skin, sdEllipsoid(q - vec3(-0.112, 1.043, 0.0), vec3(0.026, 0.044, 0.03)), 0.02);
  skin = smin(skin, sdEllipsoid(q - vec3( 0.112, 1.043, 0.0), vec3(0.026, 0.044, 0.03)), 0.02);

  float hand = sdEllipsoid(q - vec3(0.676, 0.622, 0.155), vec3(0.056, 0.042, 0.048));
  hand = smin(hand, sdCapsule(q, vec3(0.692, 0.612, 0.166), vec3(0.85, 0.588, 0.206), 0.016), 0.012);
  hand = smin(hand, sdCapsule(q, vec3(0.658, 0.652, 0.166), vec3(0.706, 0.676, 0.196), 0.018), 0.012);
  hand = smin(hand, sdEllipsoid(q - vec3(-0.298, 0.35, 0.082), vec3(0.05, 0.06, 0.045)), 0.02);
  skin = smin(skin, hand, 0.02);

  /* hair */
  float hair = sdEllipsoid(q - vec3(0.0, 1.098, -0.028), vec3(0.121, 0.133, 0.124));
  hair = max(hair, 1.117 - q.y);
  hair = smin(hair, sdEllipsoid(q - vec3(0.0, 1.045, -0.078), vec3(0.10, 0.112, 0.082)), 0.04);

  /* sunglasses */
  float glass = sdBox(q - vec3(0.0, 1.076, 0.088), vec3(0.106, 0.032, 0.042), 0.014);
  glass = smin(glass, sdBox(q - vec3(0.0, 1.085, 0.128), vec3(0.020, 0.006, 0.012), 0.005), 0.01);
  glass = smin(glass, sdCapsule(q, vec3(-0.107, 1.076, 0.070), vec3(-0.119, 1.066, -0.02), 0.008), 0.01);
  glass = smin(glass, sdCapsule(q, vec3( 0.107, 1.076, 0.070), vec3( 0.119, 1.066, -0.02), 0.008), 0.01);

  /* cuffs */
  float cuffs = sdSphere(q - vec3(0.628, 0.648, 0.135), 0.044);
  cuffs = smin(cuffs, sdSphere(q - vec3(-0.298, 0.385, 0.07), 0.042), 0.01);

  vec2 res = vec2(suit, 1.0);
  if (skin < res.x)  res = vec2(skin, 2.0);
  if (hair < res.x)  res = vec2(hair, 4.0);
  if (glass < res.x) res = vec2(glass, 3.0);
  if (cuffs < res.x) res = vec2(cuffs, 5.0);
  return vec2(res.x * uSmithScale, res.y);
}

vec3 eveWorld(vec3 q) {
  q.xz = rot2(-uEveYaw) * q.xz;
  q.yz = rot2(-uEveTilt) * q.yz;
  return q * uEveScale + vec3(uEvePos, 0.0);
}

vec2 mapEve(vec3 p) {
  vec3 c = vec3(uEvePos + vec2(0.0, 0.16) * uEveScale, 0.0);
  float bd = length(p - c) - 0.66 * uEveScale;
  if (bd > 0.12) return vec2(bd, 0.0);

  vec3 q = (p - vec3(uEvePos, 0.0)) / uEveScale;
  q.yz = rot2(uEveTilt) * q.yz;
  q.xz = rot2(uEveYaw) * q.xz;

  float shell = sdEllipsoid(q - vec3(0.0, 0.04, 0.0), vec3(0.152, 0.242, 0.142));
  shell = smin(shell, sdEllipsoid(q - vec3(0.0, -0.09, 0.0), vec3(0.166, 0.125, 0.150)), 0.09);
  shell = smin(shell, sdCapsule(q, vec3(0.0, 0.19, 0.0), vec3(0.0, 0.315, 0.0), 0.036), 0.04);
  float head = sdEllipsoid(q - vec3(0.0, 0.442, 0.0), vec3(0.175, 0.122, 0.152));

  float armA = sdCapsule(q, vec3(-0.148, 0.10, 0.02), vec3(-0.255, -0.09, 0.07), 0.026);
  armA = smin(armA, sdSphere(q - vec3(-0.263, -0.10, 0.075), 0.036), 0.02);
  float armB = sdCapsule(q, vec3(0.148, 0.10, 0.02), vec3(0.255, 0.0, 0.09), 0.026);
  armB = smin(armB, sdSphere(q - vec3(0.263, -0.018, 0.096), 0.036), 0.02);
  shell = min(shell, min(head, min(armA, armB)));

  float visor = sdEllipsoid(q - vec3(0.0, 0.442, 0.066), vec3(0.144, 0.099, 0.100));

  vec3 e1 = q - vec3(-0.056, 0.460, 0.160);
  e1.xy = rot2(-0.26) * e1.xy;
  vec3 e2 = q - vec3(0.056, 0.460, 0.160);
  e2.xy = rot2(0.26) * e2.xy;
  float eyes = min(sdEllipsoid(e1, vec3(0.048, 0.013, 0.021)),
                   sdEllipsoid(e2, vec3(0.048, 0.013, 0.021)));

  vec2 res = vec2(shell, 7.0);
  if (visor < res.x) res = vec2(visor, 8.0);
  if (eyes < res.x)  res = vec2(eyes, 9.0);
  return vec2(res.x * uEveScale, res.y);
}

vec2 map(vec3 p) {
  vec2 a = mapSmith(p);
  vec2 b = mapEve(p);
  return a.x < b.x ? a : b;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(1.0, -1.0) * 0.0014;
  return normalize(
    e.xyy * map(p + e.xyy).x +
    e.yyx * map(p + e.yyx).x +
    e.yxy * map(p + e.yxy).x +
    e.xxx * map(p + e.xxx).x
  );
}

float softShadow(vec3 ro, vec3 rd, float k) {
  float res = 1.0;
  float t = 0.03;
  for (int i = 0; i < 30; i++) {
    vec3 p = ro + rd * t;
    float h = map(p).x;
    res = min(res, k * h / t);
    t += clamp(h, 0.02, 0.32);
    if (res < 0.004 || t > 5.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.018 + 0.105 * float(i);
    float d = map(p + n * h).x;
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - 2.6 * occ, 0.0, 1.0);
}

/* material palette, authored for a warm studio light */
void material(float id, out vec3 albedo, out float rough, out float spec, out float emis) {
  albedo = vec3(0.5);
  rough = 0.5;
  spec = 0.3;
  emis = 0.0;
  if (id < 0.5) {            /* empty */
    albedo = vec3(0.0);
  } else if (id < 1.5) {     /* suit */
    albedo = vec3(0.030, 0.033, 0.043);
    rough = 0.62; spec = 0.22;
  } else if (id < 2.5) {     /* skin */
    albedo = vec3(0.68, 0.52, 0.44);
    rough = 0.62; spec = 0.20;
  } else if (id < 3.5) {     /* sunglasses */
    albedo = vec3(0.010, 0.011, 0.017);
    rough = 0.10; spec = 1.5;
  } else if (id < 4.5) {     /* hair */
    albedo = vec3(0.035, 0.030, 0.032);
    rough = 0.46; spec = 0.45;
  } else if (id < 5.5) {     /* shirt */
    albedo = vec3(0.90, 0.88, 0.84);
    rough = 0.78; spec = 0.15;
  } else if (id < 6.5) {     /* tie */
    albedo = vec3(0.105, 0.020, 0.030);
    rough = 0.60; spec = 0.22;
  } else if (id < 7.5) {     /* EVE shell */
    albedo = vec3(0.94, 0.95, 0.935);
    rough = 0.22; spec = 1.0;
  } else if (id < 8.5) {     /* EVE visor */
    albedo = vec3(0.014, 0.016, 0.024);
    rough = 0.10; spec = 1.5;
  } else {                   /* EVE eyes */
    albedo = vec3(0.42, 0.90, 1.0);
    rough = 0.3; spec = 0.4;
    emis = 1.0;
  }
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float id, float occ, float sha) {
  /* paint the shirt V and tie directly on the jacket surface */
  float mid = id;
  if (id < 1.5) {
    vec3 q = (p - vec3(uSmithPos, 0.0)) / uSmithScale;
    q.xz = rot2(0.22) * q.xz;
    if (q.z > 0.075 && q.y > 0.715 && q.y < 0.945) {
      float vw = 0.118 * pow(clamp((q.y - 0.715) / 0.225, 0.0, 1.0), 0.65);
      if (abs(q.x) < vw) {
        mid = 5.0;
        float tw = mix(0.030, 0.016, smoothstep(0.745, 0.905, q.y));
        if (abs(q.x) < tw) mid = 6.0;
      }
    }
  }

  vec3 albedo;
  float rough, spec, emis;
  material(mid, albedo, rough, spec, emis);

  vec3 keyDir  = normalize(vec3(-0.48, 0.86, 0.70));
  vec3 fillDir = normalize(vec3(0.86, 0.10, 0.46));
  vec3 rimDir  = normalize(vec3(0.15, 0.42, -1.0));

  vec3 keyCol  = vec3(1.00, 0.965, 0.905) * 1.55;
  vec3 fillCol = vec3(0.52, 0.66, 0.98) * 0.50;
  vec3 rimCol  = vec3(0.56, 0.88, 1.00) * 1.35;
  vec3 bounce  = vec3(0.98, 0.90, 0.76) * 0.34;

  float ndl = max(dot(n, keyDir), 0.0);
  vec3 col = albedo * keyCol * ndl * sha;
  col += albedo * fillCol * max(dot(n, fillDir), 0.0) * 0.9;
  col += albedo * bounce * (0.5 - 0.5 * n.y) * occ;
  col += albedo * vec3(0.62, 0.66, 0.72) * 0.22 * occ;

  /* rim */
  float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
  col += rimCol * albedo * fres * smoothstep(-0.25, 0.75, dot(n, rimDir)) * 2.2;
  col += rimCol * 0.06 * fres * occ;

  /* specular */
  vec3 hv = normalize(keyDir - rd);
  float shin = mix(6.0, 260.0, 1.0 - rough);
  float sp = pow(max(dot(n, hv), 0.0), shin) * spec * sha;
  col += keyCol * sp * (0.32 + 0.68 * fres);
  vec3 hv2 = normalize(fillDir - rd);
  col += fillCol * pow(max(dot(n, hv2), 0.0), shin * 0.6) * spec * 0.5;

  /* emissive */
  if (emis > 0.0) {
    col = albedo * (2.6 + uEyePulse) + vec3(0.12, 0.28, 0.34);
  }

  return col;
}

float eyeHalo(vec3 ro, vec3 rd, vec3 ep, float tHit) {
  vec3 oc = ep - ro;
  float tt = max(dot(oc, rd), 0.0);
  if (tHit < tt - 0.10) return 0.0;
  float d = length(oc - rd * tt);
  float g = exp(-d * 34.0);
  return g / (1.0 + tt * 0.10);
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;

  vec3 ta = vec3(0.0, uLookY, 0.0);
  vec3 ro = vec3(uPointer.x * 0.26, uLookY + 0.03 + uPointer.y * 0.13, uDist);
  vec3 fw = normalize(ta - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(fw + rt * uv.x * uTanHalf + up * uv.y * uTanHalf);

  float t = 0.0;
  float d = 0.0;
  vec2 hit = vec2(0.0, 0.0);
  bool found = false;

  for (int i = 0; i < 128; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = ro + rd * t;
    vec2 h = map(p);
    d = h.x;
    float eps = 0.00055 + 0.00070 * t;
    if (d < eps) { found = true; hit = h; break; }
    t += d * 0.90;
    if (t > TMAX) break;
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float tHit = TMAX;

  if (found) {
    tHit = t;
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    float occ = calcAO(p, n);
    float sha = hit.y > 8.5 ? 1.0 : softShadow(p + n * 0.012, normalize(vec3(-0.48, 0.86, 0.70)), 9.0);
    col = shade(p, n, rd, hit.y, occ, sha);
    alpha = 1.0;
  }

  /* eye bloom (works over the transparent page too) */
  vec3 eyeL = eveWorld(vec3(-0.056, 0.460, 0.168));
  vec3 eyeR = eveWorld(vec3( 0.056, 0.460, 0.168));
  float g = eyeHalo(ro, rd, eyeL, tHit) + eyeHalo(ro, rd, eyeR, tHit);
  col += vec3(0.42, 0.90, 1.0) * g * 0.75;
  alpha = max(alpha, clamp(g * 0.55, 0.0, 1.0));

  /* tonemap + gamma */
  col = col / (1.0 + col);
  col = pow(max(col, 0.0), vec3(0.4545));

  /* dither */
  float n1 = fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n1 - 0.5) / 255.0;

  fragColor = vec4(col, alpha);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createScene(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("shader compile failed: " + log);
    }
    return sh;
  };

  let program;
  try {
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error("program link failed: " + gl.getProgramInfoLog(program));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch (err) {
    console.error("[agentsmith] " + err.message);
    return null;
  }

  gl.useProgram(program);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const U = {};
  const names = [
    "uRes",
    "uTime",
    "uPointer",
    "uDist",
    "uLookY",
    "uTanHalf",
    "uSmithPos",
    "uSmithScale",
    "uEvePos",
    "uEveScale",
    "uEveYaw",
    "uEveTilt",
    "uEyePulse",
    "uSteps",
  ];
  for (const n of names) U[n] = gl.getUniformLocation(program, n);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    aspect: 1,
    mobile: false,
    pointer: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    smith: { x: -1.3, y: -0.24, s: 1 },
    eve: { x: 1.55, y: 0.52, s: 0.78 },
    lookY: 0.14,
    steps: 96,
    dprScale: 1,
  };

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    state.w = w;
    state.h = h;
    state.aspect = w / h;
    state.mobile = w < 760;

    if (state.mobile) {
      state.smith = { x: -0.88, y: -0.52, s: 0.9 };
      state.eve = { x: 0.92, y: 0.3, s: 0.72 };
      state.lookY = -0.22;
      state.steps = 84;
    } else {
      state.smith = { x: -1.34, y: -0.26, s: 0.97 };
      state.eve = { x: 1.55, y: 0.5, s: 0.82 };
      state.lookY = 0.14;
      state.steps = w < 1000 ? 88 : 104;
    }

    const fitW = state.mobile ? 3.15 : 4.35;
    const fitH = state.mobile ? 2.5 : 2.05;
    state.dist = Math.max(fitH / 2, fitW / 2 / state.aspect) / TAN_HALF;

    const maxDpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const scale =
      state.dprScale * (state.mobile ? Math.min(maxDpr, 1.35) : maxDpr);
    const pxW = Math.round(w * scale);
    const pxH = Math.round(h * scale);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    state.rw = pxW;
    state.rh = pxH;
  }

  function setPointer(nx, ny) {
    state.target.x = clamp(nx, -1, 1);
    state.target.y = clamp(ny, -1, 1);
  }

  /* adaptive resolution: drop quality if the GPU is struggling */
  let frames = 0;
  let acc = 0;
  function tune(dt) {
    frames++;
    acc += dt;
    if (frames < 45) return;
    const avg = acc / frames;
    frames = 0;
    acc = 0;
    if (avg > 0.026 && state.dprScale > 0.62) {
      state.dprScale *= 0.85;
      layout();
    } else if (avg < 0.0135 && state.dprScale < 1.0) {
      state.dprScale = Math.min(1, state.dprScale * 1.08);
      layout();
    }
  }

  let raf = 0;
  let running = false;
  let visible = true;
  let last = 0;
  const start = performance.now();

  function draw(now) {
    if (!running) return;
    raf = requestAnimationFrame(draw);
    if (!visible) return;

    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!reduced) tune(dt);

    const t = (now - start) / 1000;
    const k = reduced ? 1 : 1 - Math.pow(0.001, dt);
    state.pointer.x += (state.target.x - state.pointer.x) * k;
    state.pointer.y += (state.target.y - state.pointer.y) * k;

    const bobS = reduced ? 0 : Math.sin(t * 0.72) * 0.006;
    const bobE = reduced ? 0 : Math.sin(t * 1.05) * 0.022;
    const swayE = reduced ? 0 : Math.sin(t * 0.55 + 0.8) * 0.055;
    const pulse = reduced ? 0.1 : 0.35 + Math.sin(t * 2.1) * 0.25;

    gl.viewport(0, 0, state.rw, state.rh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.uniform2f(U.uRes, state.rw, state.rh);
    gl.uniform1f(U.uTime, t);
    gl.uniform2f(U.uPointer, state.pointer.x, state.pointer.y);
    gl.uniform1f(U.uDist, state.dist);
    gl.uniform1f(U.uLookY, state.lookY);
    gl.uniform1f(U.uTanHalf, TAN_HALF);
    gl.uniform2f(U.uSmithPos, state.smith.x, state.smith.y + bobS);
    gl.uniform1f(U.uSmithScale, state.smith.s);
    gl.uniform2f(U.uEvePos, state.eve.x, state.eve.y + bobE);
    gl.uniform1f(U.uEveScale, state.eve.s);
    gl.uniform1f(U.uEveYaw, 0.58 + swayE * 0.35);
    gl.uniform1f(U.uEveTilt, 0.16 + (reduced ? 0 : Math.sin(t * 0.7) * 0.02));
    gl.uniform1f(U.uEyePulse, pulse);
    gl.uniform1f(U.uSteps, reduced ? Math.min(70, state.steps) : state.steps);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function play() {
    if (running || reduced) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(draw);
  }
  function pause() {
    running = false;
    cancelAnimationFrame(raf);
  }

  layout();
  gl.useProgram(program);

  if (reduced) {
    // one static frame
    running = true;
    visible = true;
    draw(performance.now());
    running = false;
    cancelAnimationFrame(raf);
  } else {
    play();
  }

  const ro = new ResizeObserver(() => {
    layout();
    if (reduced) {
      running = true;
      draw(performance.now());
      running = false;
      cancelAnimationFrame(raf);
    }
  });
  ro.observe(canvas);

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !reduced) play();
    },
    { rootMargin: "120px" },
  );
  io.observe(canvas);

  const onVis = () => {
    if (document.hidden) pause();
    else if (visible) play();
  };
  document.addEventListener("visibilitychange", onVis);

  const onLost = (e) => {
    e.preventDefault();
    pause();
  };
  const onRestored = () => {
    if (visible) play();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    setPointer,
    destroy() {
      pause();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    },
  };
}
