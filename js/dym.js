/* Płynący bursztynowy dym (WebGL, jeden prostokąt + szum fbm) – tło sekcji „do 7 lat gwarancji”.
   Rysuje w zmniejszonej rozdzielczości i tylko wtedy, gdy sekcja jest na ekranie.
   Użycie: TechnoidDym.start(canvas) / TechnoidDym.stop(); TechnoidDym.mysz(x, y) – 0..1. */
(function () {
  'use strict';
  var FS = [
    'precision mediump float;',
    'uniform vec2 r; uniform float t; uniform vec2 m; uniform float s;',
    'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);',
    '  return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }',
    'float fbm(vec2 p){ float v = 0., a = .5; mat2 R = mat2(.8, .6, -.6, .8);',
    '  for (int i = 0; i < 5; i++) { v += a * n(p); p = R * p * 2.02 + .17; a *= .5; } return v; }',
    'void main(){',
    '  vec2 p = (gl_FragCoord.xy - .5 * r) / r.y;',
    '  float tt = t * .055;',
    '  p += (m - .5) * .18;',
    '  vec2 q = vec2(fbm(p * 1.5 + vec2(0., tt)), fbm(p * 1.5 + vec2(5.2, 1.3) - tt * .8));',
    '  vec2 w = vec2(fbm(p * 1.2 + 2.6 * q + vec2(1.7, 9.2) + tt * .6), fbm(p * 1.2 + 2.6 * q + vec2(8.3, 2.8) - tt * .5));',
    '  float f = fbm(p * 1.3 + 2.2 * w);',
    '  float g = smoothstep(.32, 1.0, f) * (.55 + .45 * s);',
    '  vec3 col = mix(vec3(.035, .033, .03), vec3(.42, .26, .02), g);',
    '  col += vec3(1., .80, .05) * pow(g, 3.2) * .9;',
    '  col += vec3(1., .9, .4) * pow(max(0., f - .62), 2.) * 1.4;',
    '  float vig = smoothstep(1.35, .15, length(p * vec2(.8, 1.)));',
    '  gl_FragColor = vec4(col * vig, 1.);',
    '}'
  ].join('\n');
  var VS = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';

  var gl, prog, cv, raf = 0, t0 = 0, u = {}, mx = .5, my = .5, sila = 1, skala = .5;

  function shader(typ, src) {
    var s = gl.createShader(typ);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { throw new Error(gl.getShaderInfoLog(s)); }
    return s;
  }
  function przygotuj(c) {
    cv = c;
    gl = c.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['r', 't', 'm', 's'].forEach(function (k) { u[k] = gl.getUniformLocation(prog, k); });
    return true;
  }
  function rozmiar() {
    var w = Math.max(2, Math.round(cv.clientWidth * skala)), h = Math.max(2, Math.round(cv.clientHeight * skala));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  function klatka(ts) {
    raf = requestAnimationFrame(klatka);
    if (!t0) t0 = ts;
    rozmiar();
    gl.uniform2f(u.r, cv.width, cv.height);
    gl.uniform1f(u.t, (ts - t0) / 1000 + 20);
    gl.uniform2f(u.m, mx, my);
    gl.uniform1f(u.s, sila);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  window.TechnoidDym = {
    start: function (c) {
      try {
        if (!gl && !przygotuj(c)) return false;
      } catch (e) { console.warn('Dym WebGL niedostępny:', e); gl = null; return false; }
      if (!raf) raf = requestAnimationFrame(klatka);
      return true;
    },
    stop: function () { if (raf) cancelAnimationFrame(raf); raf = 0; },
    mysz: function (x, y) { mx = x; my = y; },
    sila: function (v) { sila = v; },
    skala: function (v) { skala = v; }
  };
})();
