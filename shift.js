// Shift v2.1 – Fully optimized compiler + high-performance GPU graphics runtime
// Focus: maximum FPS on particles & 3D, clean HTML output, CSP modes, namespace support

(function (global) {
  'use strict';

  // ---------- Compiler ----------
  function shiftCompile(src, opts = {}) {
    const {
      pretty = false,
      csp = false,
      sourceURL = 'shift.compiled'
    } = opts;

    const esc = s => String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const unq = s => {
      if (typeof s === 'string' && s[0] === '"' && s[s.length - 1] === '"') {
        return s.slice(1, -1).replace(/\\(["\\])/g, '$1');
      }
      return s;
    };

    const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
    const RAW  = /^(script|style|textarea|title|pre)$/i;
    const lines = String(src).replace(/\r/g, '').split('\n');

    const head = [];
    const body = [];
    const open = [];
    let title = 'Shift';
    let hasSwarm = false;
    let hasCanvasHelpers = false;
    let nsStack = ['html'];

    const close = (n) => {
      while (open.length && open[open.length - 1].n >= n) {
        const o = open.pop();
        o.out.push('</' + o.tag + '>');
        if (o.ns) nsStack.pop();
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const line = rawLine.trim();
      if (!line || line.startsWith('//')) continue;

      const n = rawLine.search(/\S/);
      close(n);

      // css / js blocks
      if (line === 'css' || line === 'js') {
        const raw = [];
        while (i + 1 < lines.length &&
               (!lines[i + 1].trim() || lines[i + 1].search(/\S/) > n)) {
          raw.push(lines[++i]);
        }
        if (line === 'css') {
          head.push('<style>\n' + raw.join('\n') + '\n</style>');
        } else {
          body.push('<script>\n' + raw.join('\n') + '\n</script>');
        }
        continue;
      }

      // tokenize
      const tokens = line.match(
        /[^\s="]+=(?:"(?:\\.|[^"\\])*"|\S+)|"(?:\\.|[^"\\])*"|\S+/g
      ) || [];
      let headTok = tokens.shift();
      if (!headTok) continue;

      // plain text
      if (headTok[0] === '"') {
        body.push(esc(unq(headTok)));
        continue;
      }

      // page title
      if (headTok === 'page') {
        title = unq(tokens[0] || '"Shift"');
        continue;
      }

      // swarm systems
      if (headTok === 'swarm') {
        hasSwarm = true;
        const count = parseInt(tokens[0], 10) || 10000;
        const attrs = { count };
        for (let t of tokens.slice(1)) {
          const eq = t.indexOf('=');
          if (eq > 0) {
            attrs[t.slice(0, eq)] = unq(t.slice(eq + 1));
          }
        }
        const id = attrs.id || ('s' + Math.random().toString(36).slice(2, 8));
        body.push(
          `<canvas id="${id}" data-swarm='${JSON.stringify(attrs)}' ` +
          `width="800" height="450" style="max-width:100%;display:block;background:#000;border-radius:8px"></canvas>`
        );
        continue;
      }

      // canvas helpers flag
      if (headTok === 'canvas' || headTok.startsWith('canvas.')) {
        hasCanvasHelpers = true;
      }

      // normal tag
      let tag = (headTok.match(/^[\w-]+/) || ['div'])[0];
      const idMatch = headTok.match(/#([\w-]+)/);
      const clsMatch = headTok.match(/\.[\w-]+/g) || [];
      const cls = clsMatch.map(c => c.slice(1));

      let attrs = '';
      if (idMatch) attrs += ` id="${idMatch[1]}"`;
      if (cls.length) attrs += ` class="${cls.join(' ')}"`;

      let text = '';
      for (const t of tokens) {
        if (t[0] === '"') {
          text += esc(unq(t));
          continue;
        }
        const eq = t.indexOf('=');
        let name = eq < 0 ? t : t.slice(0, eq);
        if (name.startsWith('@')) name = 'on' + name.slice(1);
        const val = eq < 0 ? '' : unq(t.slice(eq + 1));
        attrs += ` ${name}${eq < 0 ? '' : `="${esc(val)}"`}`;
      }

      // namespace
      const lower = tag.toLowerCase();
      if (lower === 'svg') {
        nsStack.push('svg');
        if (!attrs.includes('xmlns=')) attrs += ' xmlns="http://www.w3.org/2000/svg"';
      } else if (lower === 'math') {
        nsStack.push('math');
        if (!attrs.includes('xmlns=')) attrs += ' xmlns="http://www.w3.org/1998/Math/MathML"';
      }

      const out = /^(meta|link|base|title)$/i.test(tag) ? head : body;
      out.push(`<${tag}${attrs}>${text}`);

      if (!VOID.test(tag) && !RAW.test(tag)) {
        open.push({ n, tag, out, ns: lower === 'svg' || lower === 'math' });
      }
    }
    close(0);

    // inject optimized runtime only when needed
    if (hasSwarm || hasCanvasHelpers) {
      body.push(`<script>(${shiftRuntime.toString()})()</script>`);
    }

    body.push(`<script>//# sourceURL=${sourceURL}</script>`);

    const html =
      `<!doctype html><html><head>` +
      `<meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${esc(title)}</title>` +
      head.join('') +
      `</head><body>` +
      body.join(pretty ? '\n' : '') +
      `</body></html>`;

    return html;
  }

  // ---------- Ultra-optimized GPU Runtime ----------
  function shiftRuntime() {
    window.Shift = window.Shift || {};
    const S = window.Shift;

    // Shared time / input state (zero allocation per frame)
    S.time = 0;
    S.delta = 0;
    S.pointer = { x: 0, y: 0, down: false };
    S.keys = Object.create(null);

    let last = performance.now();
    const loop = (now) => {
      S.delta = Math.min((now - last) * 0.001, 0.1); // clamp
      S.time += S.delta;
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    // Input (passive where possible)
    window.addEventListener('pointermove', e => {
      S.pointer.x = e.clientX;
      S.pointer.y = e.clientY;
    }, { passive: true });
    window.addEventListener('pointerdown', () => { S.pointer.down = true; }, { passive: true });
    window.addEventListener('pointerup', () => { S.pointer.down = false; }, { passive: true });
    window.addEventListener('keydown', e => { S.keys[e.code] = true; }, { passive: true });
    window.addEventListener('keyup', e => { S.keys[e.code] = false; }, { passive: true });

    // High-DPI canvas helper
    S.setupCanvas = function (canvas, cssW, cssH) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cssW || canvas.clientWidth || 800;
      const h = cssH || canvas.clientHeight || 450;
      canvas.width = (w * dpr) | 0;
      canvas.height = (h * dpr) | 0;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      return dpr;
    };

    // ---------- Shader library (highly optimized) ----------
    const SHADERS = {
      default: {
        vs: `attribute vec3 a;uniform float t;void main(){
          float a2=a.x*6.283185+t*(0.12+a.z*0.45);
          gl_Position=vec4(cos(a2)*a.y,sin(a2*1.31)*a.y,0.0,1.0);
          gl_PointSize=2.2;}`,
        fs: `precision mediump float;void main(){gl_FragColor=vec4(0.25,0.85,1.0,1.0);}`
      },
      starfield: {
        vs: `attribute vec3 a;uniform float t;void main(){
          vec3 p=a*2.0-1.0;
          p.z=fract(p.z+t*0.18);
          float s=1.0/(p.z+0.08);
          gl_Position=vec4(p.xy*s,0.0,1.0);
          gl_PointSize=clamp(s*3.2,1.0,8.0);}`,
        fs: `precision mediump float;void main(){
          float d=length(gl_PointCoord-0.5);
          if(d>0.5)discard;
          gl_FragColor=vec4(1.0,1.0,1.0,1.0-d*1.6);}`
      },
      fire: {
        vs: `attribute vec3 a;uniform float t;void main(){
          float life=fract(a.z+t*0.55);
          vec2 p=a.xy*2.0-1.0;
          p.y+=life*1.55;
          p.x+=sin(life*14.0+a.x*22.0)*life*0.18;
          gl_Position=vec4(p,0.0,1.0);
          gl_PointSize=(1.0-life)*7.5;}`,
        fs: `precision mediump float;void main(){
          float d=length(gl_PointCoord-0.5);
          if(d>0.5)discard;
          float a=1.0-d*1.8;
          gl_FragColor=vec4(1.0,0.35+0.5*(1.0-d),0.08,a);}`
      },
      rain: {
        vs: `attribute vec3 a;uniform float t;void main(){
          vec2 p=a.xy*2.0-1.0;
          p.y=fract(p.y-t*(0.7+a.z*0.9))*2.0-1.0;
          gl_Position=vec4(p,0.0,1.0);
          gl_PointSize=1.4+a.z*2.8;}`,
        fs: `precision mediump float;void main(){gl_FragColor=vec4(0.35,0.7,1.0,0.75);}`
      },
      attract: {
        vs: `attribute vec3 a;uniform float t;uniform vec2 mouse;
          void main(){
            vec2 p=a.xy*2.0-1.0;
            vec2 m=mouse*2.0-1.0;
            vec2 d=m-p;
            float dist=length(d)+0.012;
            p+=normalize(d)*(0.11*sin(t*2.4+a.z*11.0))/dist;
            gl_Position=vec4(p,0.0,1.0);
            gl_PointSize=2.8;}`,
        fs: `precision mediump float;void main(){
          float d=length(gl_PointCoord-0.5);
          if(d>0.5)discard;
          gl_FragColor=vec4(0.95,0.25,1.0,1.0-d*1.4);}`
      },
      // High-quality 3D point cloud
      '3d': {
        vs: `attribute vec3 a;uniform float t;uniform mat4 mvp;
          void main(){
            vec3 p=a*2.0-1.0;
            float c=cos(t*0.28),s=sin(t*0.28);
            p.xz=mat2(c,-s,s,c)*p.xz;
            float c2=cos(t*0.17),s2=sin(t*0.17);
            p.xy=mat2(c2,-s2,s2,c2)*p.xy;
            gl_Position=mvp*vec4(p,1.0);
            float sz=3.8*(1.4-gl_Position.z*0.35);
            gl_PointSize=clamp(sz,1.0,9.0);}`,
        fs: `precision mediump float;void main(){
          float d=length(gl_PointCoord-0.5);
          if(d>0.5)discard;
          float a=1.0-d*1.5;
          gl_FragColor=vec4(0.45,0.82,1.0,a);}`
      },
      // Extra high-density mode
      dense: {
        vs: `attribute vec3 a;uniform float t;void main(){
          float a2=a.x*6.283+t*(0.08+a.z*0.3);
          float r=0.35+a.y*0.55;
          gl_Position=vec4(cos(a2)*r,sin(a2*1.17)*r*0.85,0.0,1.0);
          gl_PointSize=1.6;}`,
        fs: `precision mediump float;void main(){gl_FragColor=vec4(0.2,0.9,0.95,0.9);}`
      }
    };

    function createProgram(gl, vsSrc, fsSrc) {
      const p = gl.createProgram();
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(vs, vsSrc);
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(vs);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(vs));
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(fs));
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      return p;
    }

    function perspective(fov, aspect, near, far) {
      const f = 1.0 / Math.tan(fov * 0.5);
      const nf = 1.0 / (near - far);
      return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, (2 * far * near) * nf, 0
      ]);
    }

    // Main particle systems
    const systems = [];

    document.querySelectorAll('canvas[data-swarm]').forEach(canvas => {
      let cfg = {};
      try { cfg = JSON.parse(canvas.dataset.swarm || '{}'); } catch(e) {}
      const N = Math.min(Math.max(cfg.count || 10000, 100), 600000);
      const modeName = String(cfg.mode || 'default').toLowerCase();
      const mode = SHADERS[modeName] || SHADERS.default;

      // Prefer WebGL2, fall back to WebGL1
      let gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: modeName === '3d',
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false
      });
      if (!gl) {
        gl = canvas.getContext('webgl', {
          antialias: false,
          alpha: false,
          depth: modeName === '3d',
          powerPreference: 'high-performance'
        });
      }
      if (!gl) return;

      const resize = () => {
        S.setupCanvas(canvas);
        gl.viewport(0, 0, canvas.width, canvas.height);
      };
      resize();
      window.addEventListener('resize', resize, { passive: true });

      const prog = createProgram(gl, mode.vs, mode.fs);
      gl.useProgram(prog);

      // Particle buffer – typed array, static draw
      const data = new Float32Array(N * 3);
      for (let i = 0; i < N * 3; i++) data[i] = Math.random();

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

      const loc = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);

      const uTime = gl.getUniformLocation(prog, 't');
      const uMouse = gl.getUniformLocation(prog, 'mouse');
      const uMvp = gl.getUniformLocation(prog, 'mvp');

      let mvp = null;
      if (modeName === '3d') {
        mvp = perspective(Math.PI / 3.2, canvas.width / canvas.height, 0.05, 12);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
      }

      // Additive blending for glow
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.disable(gl.CULL_FACE);

      systems.push({
        gl, prog, N, uTime, uMouse, uMvp, mvp, modeName, canvas
      });
    });

    // Single unified render loop for all systems (better scheduling)
    function renderAll(now) {
      const t = now * 0.001;
      for (const sys of systems) {
        const { gl, prog, N, uTime, uMouse, uMvp, modeName, canvas } = sys;
        gl.useProgram(prog);
        gl.uniform1f(uTime, t);

        if (uMouse) {
          gl.uniform2f(uMouse,
            S.pointer.x / (window.innerWidth || 1),
            1.0 - S.pointer.y / (window.innerHeight || 1));
        }
        if (uMvp && modeName === '3d') {
          const aspect = canvas.width / Math.max(canvas.height, 1);
          const m = perspective(Math.PI / 3.2, aspect, 0.05, 12);
          gl.uniformMatrix4fv(uMvp, false, m);
        }

        gl.clearColor(0.02, 0.02, 0.05, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | (modeName === '3d' ? gl.DEPTH_BUFFER_BIT : 0));
        gl.drawArrays(gl.POINTS, 0, N);
      }
      requestAnimationFrame(renderAll);
    }
    if (systems.length) requestAnimationFrame(renderAll);
  }

  // ---------- Packer ----------
  async function shiftPack(html, opts = {}) {
    const { csp = false } = opts;
    const stream = new Blob([html]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());

    if (csp) {
      // CSP-friendly version (no document.write)
      const b64 = btoa(String.fromCharCode.apply(null, bytes));
      return `<!doctype html><meta charset="utf-8">
<script type="module">
const bytes=Uint8Array.from(atob("${b64}"),c=>c.charCodeAt(0));
const html=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
document.documentElement.innerHTML=html.substring(html.indexOf("<html"));
</script>`;
    }

    // Classic ultra-small self-extractor
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin);
    return `<meta charset="utf-8"><script>(async()=>{const b=Uint8Array.from(atob("${b64}"),c=>c.charCodeAt(0));const h=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text();document.open();document.write(h);document.close()})()</script>`;
  }

  // Public API
  const api = { shiftCompile, shiftPack, shiftRuntime };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.shiftCompile = shiftCompile;
  global.shiftPack = shiftPack;
  global.shiftRuntime = shiftRuntime;

})(typeof window !== 'undefined' ? window : globalThis);
