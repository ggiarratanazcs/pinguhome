"use client";

import { useEffect, useRef, type RefObject } from "react";
import { CAMINO, STANZA } from "@/lib/libri";

const VERTICI = `attribute vec2 a; varying vec2 p; void main(){ p = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;

/**
 * Le fiamme sono quelle della foto: si allungano, si piegano e salgono con un rumore che scorre.
 * I ceppi restano fermi, le braci pulsano. "forza" va da 0 (spento) a 1 (acceso).
 */
const FRAMMENTO = `
precision highp float;
varying vec2 p;
uniform sampler2D accesa, spenta;
uniform vec4 zona;
uniform float t, forza;
float caso(vec2 v){ return fract(sin(dot(v, vec2(127.1,311.7)))*43758.5453); }
float rumore(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
  return mix(mix(caso(i),caso(i+vec2(1,0)),f.x), mix(caso(i+vec2(0,1)),caso(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 v){ return rumore(v)*.55 + rumore(v*2.1+7.)*.3 + rumore(v*4.3+13.)*.15; }
vec3 foto(vec2 q){ return texture2D(accesa, zona.xy + clamp(q,0.,1.)*zona.zw).rgb; }
void main(){
  vec3 off = texture2D(spenta, zona.xy + p*zona.zw).rgb;
  vec3 fermo = foto(p);
  float base = .80;
  float su = clamp((base - p.y)/.62, 0., 1.);
  // Ogni lingua di fuoco si allunga e si accorcia per conto suo
  float lunga = (.72 + .62*rumore(vec2(p.x*6.5, t*1.7)) + .16*sin(t*2.3 + p.x*9.)) * (.25 + .75*forza);
  float onda = (fbm(vec2(p.x*5., p.y*5. + t*2.2)) - .5) * .17 * su
             + (fbm(vec2(p.x*13., p.y*9. + t*3.6)) - .5) * .07 * su;
  vec2 q = vec2(p.x + onda, base - (base - p.y)/max(lunga, .05));
  vec3 mossa = foto(q);
  // Lo sfondo dietro le fiamme: la foto senza le parti più luminose
  vec3 sfondo = min(fermo, vec3(.58,.27,.055));
  float fiamma = smoothstep(.34, .72, mossa.r*.55 + mossa.g*.6);
  float orlo = .8 + .4*fbm(vec2(p.x*16., p.y*7. + t*4.));
  vec3 sopra = mix(sfondo, max(sfondo, mossa*orlo), fiamma);
  float alto = smoothstep(.70, .56, p.y);
  float calore = smoothstep(.25, .8, fermo.r);
  vec3 sotto = fermo * mix(1., .80 + .42*fbm(vec2(p.x*9., p.y*6. + t*1.5)), calore);
  vec3 c = mix(sotto, sopra, alto);
  // Tutto il vano respira con il fuoco
  c *= .93 + .12*rumore(vec2(t*3.1, 4.));
  // Qualche scintilla
  for (int i=0;i<5;i++){
    float k = float(i);
    float vita = fract(t*(.22+.05*k) + k*.37);
    float giro = floor(t*(.22+.05*k) + k*.37);
    vec2 s = vec2(.47 + (caso(vec2(k,giro))-.5)*.34 + sin(vita*9.+k)*.02, .62 - vita*.55);
    float d = length((p-s)*vec2(1.57,1.));
    c += vec3(1.,.55,.15) * smoothstep(.008,.0,d) * (1.-vita) * step(.45, caso(vec2(giro,k+3.)));
  }
  gl_FragColor = vec4(mix(off, c, smoothstep(0.,.55,forza)), 1.);
}`;

function carica(src: string) {
  return new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });
}

/** Il fuoco: anima le fiamme nel camino e fa tremolare la luce sulla stanza (l'immagine "accesa" sopra quella spenta). */
export function Camino({ acceso, luce }: { acceso: boolean; luce: RefObject<HTMLImageElement | null> }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const stato = useRef({ acceso, forza: acceso ? 1 : 0, sveglia: () => {} });

  useEffect(() => {
    stato.current.acceso = acceso;
    stato.current.sveglia();
  }, [acceso]);

  useEffect(() => {
    const c = tela.current;
    if (!c) return;
    const s = stato.current;
    const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let giro = 0;
    let finito = false;
    let disegna: ((t: number) => void) | null = null;
    let prima = 0;

    const passo = (ora: number) => {
      giro = 0;
      const dt = Math.min(0.05, prima ? (ora - prima) / 1000 : 0.016);
      prima = ora;
      const meta = s.acceso ? 1 : 0;
      // Si accende in circa due secondi, si spegne un po' più in fretta
      const passetto = fermo ? 1 : dt / (s.acceso ? 2 : 1.4);
      s.forza = meta > s.forza ? Math.min(1, s.forza + passetto) : Math.max(0, s.forza - passetto);
      const t = fermo ? 3 : ora / 1000;
      const tremolio = fermo ? 1 : 0.9 + 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 12.1 + 1) + 0.02 * Math.sin(t * 3.7);
      if (luce.current) luce.current.style.opacity = String(s.forza * s.forza * (3 - 2 * s.forza) * tremolio);
      disegna?.(t);
      if (s.forza !== meta || (s.acceso && !fermo)) giro = requestAnimationFrame(passo);
      else prima = 0;
    };
    s.sveglia = () => {
      if (!giro && !finito) giro = requestAnimationFrame(passo);
    };

    const gl = c.getContext("webgl", { alpha: false, antialias: false });
    s.sveglia();
    if (gl) {
      Promise.all([carica("/libreria/accesa-hd.webp"), carica("/libreria/spenta-hd.webp")])
        .then((immagini) => {
          if (finito) return;
          const prog = gl.createProgram()!;
          for (const [tipo, testo] of [
            [gl.VERTEX_SHADER, VERTICI],
            [gl.FRAGMENT_SHADER, FRAMMENTO],
          ] as const) {
            const sh = gl.createShader(tipo)!;
            gl.shaderSource(sh, testo);
            gl.compileShader(sh);
            gl.attachShader(prog, sh);
          }
          gl.linkProgram(prog);
          if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
          gl.useProgram(prog);
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const a = gl.getAttribLocation(prog, "a");
          gl.enableVertexAttribArray(a);
          gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
          immagini.forEach((img, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
          });
          const u = (n: string) => gl.getUniformLocation(prog, n);
          gl.uniform1i(u("accesa"), 0);
          gl.uniform1i(u("spenta"), 1);
          gl.uniform4f(u("zona"), CAMINO.x / STANZA.w, CAMINO.y / STANZA.h, CAMINO.w / STANZA.w, CAMINO.h / STANZA.h);
          const ut = u("t");
          const uf = u("forza");
          disegna = (t) => {
            gl.uniform1f(ut, t % 1000);
            gl.uniform1f(uf, s.forza);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          };
          c.style.visibility = "visible";
          s.sveglia();
        })
        .catch(() => {});
    }
    return () => {
      finito = true;
      cancelAnimationFrame(giro);
      s.sveglia = () => {};
    };
  }, [luce]);

  return (
    <canvas
      ref={tela}
      width={CAMINO.w * 2}
      height={CAMINO.h * 2}
      aria-hidden
      className="pointer-events-none absolute"
      style={{ left: CAMINO.x, top: CAMINO.y, width: CAMINO.w, height: CAMINO.h, visibility: "hidden" }}
    />
  );
}
