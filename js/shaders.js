/**
 * [INPUT]: 无依赖 — 纯 GLSL 字符串，从 liquid-g-slider.netlify.app source map 1:1 还原
 * [OUTPUT]: 对外提供 vert / frag（液态透镜后处理）、vertex / fragment（卡片胶囊遮罩）、textFrag（文字模糊）
 * [POS]: port 的 shader 仓库，被 App.js / Media.js / TextRender.js 消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */

// ── frame pass: fullscreen liquid-lens refraction ──────────────────────────
export const vert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( pos, 1.0 );
}`;

export const frag = /* glsl */ `
uniform vec2 resolution;
uniform float rf, dp, colSt, zm;
uniform vec3 col;
uniform sampler2D tex;
varying vec2 vUv;
vec4 a(float x, vec2 y, vec2 z, vec2 w) {
    vec2 q = mix(vec2(0.), normalize(y)/x, length(y));
    vec2 r = q*(rf-.5);
    vec2 s = (z-w)/mix(1., zm, .5)+w;
    vec4 t = vec4(0., 0., 0., 1.);
    t.r = texture2D(tex, clamp(s+r*mix(.01, .008, dp), 0., 1.)).r;
    t.g = texture2D(tex, clamp(s+r*mix(.01, .01, dp), 0., 1.)).g;
    t.b = texture2D(tex, clamp(s+r*mix(.01, .02, dp), 0., 1.)).b;
    return vec4(t.rgb+(col/(-x*35.))*colSt, smoothstep(0., .003, -x));
}

void main() {
    vec2 x = vUv;
    vec4 y = texture2D(tex, x);
    vec2 p = x*resolution;
    vec2 q = vec2(.5)*resolution;
    vec2 r = p-q;
    vec2 s = vec2(resolution.x * 0.525, resolution.y);
    float t = 60.;
    vec2 u = abs(r)-s+t;
    float v = length(max(u, 0.))+min(max(u.x, u.y), 0.)-t;
    float w = fwidth(v);
    float A = smoothstep(w, -w, v);
    vec2 B = r/s;
    float C = v/min(s.x, s.y);
    float D = .0245;

    vec4 E = vec4(0.0);

    E += a(C, B, x, vec2(.5)) * .20;

    E += a(C, B + vec2( D,  0.0), x, vec2(.5)) * .10;
    E += a(C, B + vec2(-D,  0.0), x, vec2(.5)) * .10;
    E += a(C, B + vec2(0.0,  D), x, vec2(.5)) * .10;
    E += a(C, B + vec2(0.0, -D), x, vec2(.5)) * .10;

    E += a(C, B + vec2( D,  D) * .707, x, vec2(.5)) * .08;
    E += a(C, B + vec2(-D,  D) * .707, x, vec2(.5)) * .08;
    E += a(C, B + vec2( D, -D) * .707, x, vec2(.5)) * .08;
    E += a(C, B + vec2(-D, -D) * .707, x, vec2(.5)) * .08;

    E += a(C, B + vec2( D * 1.55,  D * .35), x, vec2(.5)) * .04;
    E += a(C, B + vec2(-D * 1.55, -D * .35), x, vec2(.5)) * .04;

    y = vec4(mix(y.rgb, E.rgb, E.a*A), 1.);
    y.a = clamp(y.a, 0., 1.);
    gl_FragColor = linearToOutputTexel(y);
}`;

// ── media pass: capsule-masked card, cover-fit ─────────────────────────────
export const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

export const fragment = /* glsl */ `
uniform sampler2D tex;
uniform vec2 ns;
uniform vec2 ps;

vec2 gu(vec2 uv, vec2 ns, vec2 ps){
    vec2 tu = uv - vec2(0.5);
    float pa = ps.x/ps.y;
    float ta = ns.x/ns.y;
    if(pa<ta){
        tu = tu*vec2(pa/ta,1.);
    } else{
        tu = tu*vec2(1.,ta/pa);
    }
    tu += vec2(0.5);
    return tu;
}

float SdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

varying vec2 vUv;
void main()	{
	vec2 uv = (vUv-0.5)*ps;
	float d = SdRoundedBox(uv, ps*0.5, ps.y*0.5);
	vec2 c = gu(vUv, ns, ps);

	vec4 t = texture2D(tex, c);
	gl_FragColor = t;
	gl_FragColor.a = smoothstep(0.,1.,1.-d);
}`;

// ── text pass: gaussian-blurred canvas text (kept invisible upstream) ──────
export const textFrag = /* glsl */ `
uniform sampler2D tex;
varying vec2 vUv;

const int samples = 80,
          LOD = 2,
          sLOD = 1 << LOD;
const float sigma = float(samples) * .25;

float gaussian(vec2 i) {
    i /= sigma;
    return exp(-0.5 * dot(i, i)) / (6.2831853 * sigma * sigma);
}

vec4 blur(sampler2D tex, vec2 uv, vec2 scale) {
    vec4 color = vec4(0.0);
    int s = samples / sLOD;
    for (int i = 0; i < s * s; i++) {
        vec2 d = vec2(i % s, i / s) * float(sLOD) - float(samples) * 0.5;
        color += gaussian(d) * textureLod(tex, uv + scale * d, float(LOD));
    }
    return color / color.a;
}

void main() {
    vec2 texelSize = 1.0 / vec2(1440., 800.);
    gl_FragColor = blur(tex, vUv, texelSize);
}`;
