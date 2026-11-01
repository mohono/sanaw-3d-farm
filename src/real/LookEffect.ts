import { BlendFunction, Effect } from "postprocessing";

// What a small drone's camera does to colour: greens pulled toward olive (real leaves are far less
// saturated than they feel), warm highlights over slightly cool shadows, and a soft shoulder that
// keeps bright roofs from clipping. Runs after tone mapping.

const fragment = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 x = max(inputColor.rgb, vec3(0.0));
  float l = dot(x, vec3(0.2126, 0.7152, 0.0722));

  // the more a colour leans truly green (not yellow), the more it loses that saturation and warms
  float g = smoothstep(0.03, 0.22, (x.g - max(x.r, x.b)) / max(x.g, 1e-3));
  vec3 olive = mix(vec3(l), x, 0.68) * vec3(1.08, 0.99, 0.86);
  x = mix(x, olive, g);
  // low sun on pale paint runs to lemon on a small sensor's curve: pull yellows back toward cream
  float y = smoothstep(0.1, 0.45, (min(x.r, x.g) - x.b) / max(max(x.r, x.g), 1e-3)) * smoothstep(0.25, 0.7, l);
  x = mix(x, mix(vec3(l), x, 0.62), y);

  // split toning
  vec3 lows = x * vec3(1.0, 1.0, 1.0);
  vec3 highs = x * vec3(1.025, 1.0, 0.965);
  x = mix(lows, highs, smoothstep(0.08, 0.7, l));

  // a gentle S in display space: lifted blacks and a rolled-off top, as out of a camera, not a game
  vec3 d = pow(max(x, vec3(0.0)), vec3(1.0 / 2.2));
  d = mix(d, d * d * (3.0 - 2.0 * d), 0.28);
  d = d * 0.965 + 0.022;
  x = pow(d, vec3(2.2));

  outputColor = vec4(x, inputColor.a);
}`;

export class LookEffect extends Effect {
  constructor() {
    super("LookEffect", fragment, { blendFunction: BlendFunction.NORMAL });
  }
}
