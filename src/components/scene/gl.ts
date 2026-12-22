/**
 * The brush behind GradePace's art: small WebGL programs that paint the sky, sun
 * rays, sea, shoreline and flowers into ordinary 2D canvases. One hidden WebGL
 * canvas is shared by every scene, so a screen never holds more than one context.
 * No WebGL: flatArtist() draws the same scenes with plain shapes.
 */
import { flatArtist } from "./flat";

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return (.5*ns(p)+.25*ns(p*2.03+7.)+.125*ns(p*4.1+3.)+.0625*ns(p*8.2))/.9375;}`;

const VERTEX = `attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0,1);}`;

/**
 * uPart 0: sky, sun and rays. 1: sea and shore (clear above the horizon).
 * 2: sky with one countable ray per minute around the sun (Focus).
 * 3: sand with sunbeams falling across it, for behind the rest of a page.
 * The shoreline's height at each x comes from uCoast, so a grade line can be the coast.
 * drop: ripples from taps and fingers (x, y, age in seconds, strength). uSlosh: how far the
 * water has run up the beach (px), and its lean from left to right. uFade: where sand thins to nothing.
 */
const SCENE = `precision highp float;varying vec2 v;
uniform vec2 uSize,uOff,uBox,uSun,uCoastR;
uniform vec2 uSlosh,uFade;uniform vec4 drop[8];
uniform float T,uHz,uSunR,uRayN,uRayA,uRayL,uRot,uLit,uPart,uMoon,uGlow,uRing0,uRing1,uShine,uFaint;
uniform vec3 sk0,sk1,sk2,ray,sn0,sn1,lit0,lit1,se0,se1,se2,sand,foam;
uniform sampler2D uTex,uCoast;uniform vec3 ring[4];${NOISE}
float coast(float x){vec4 t=texture2D(uCoast,vec2(clamp(x/uSize.x,.001,.999),.5));return uCoastR.x+uCoastR.y*(t.r*65280.+t.g*255.)/65535.;}
float rays(vec2 d,float g){float r=length(d),a=atan(d.y,d.x),k=(a/6.2831853+.5)*uRayN+uRot,id=floor(k),fr=abs(fract(k)-.5)*2.,rnd=h21(vec2(mod(id,uRayN)+.5,3.7));
 float soft=mix(.05,.42,smoothstep(40.,620.,r)),w=.50+.24*(rnd-.5),we=smoothstep(w+soft,w-soft,fr+(g-.5)*.17);
 float ln=mix(.55,1.05,rnd)*uRayL,fall=smoothstep(ln,uSunR*.5,r+(g-.5)*120.);
 return we*fall*(.74+.52*ns(vec2(a*46.,1.3)));}
vec3 clock(vec3 c,vec2 d,float g){float r=length(d),t=fract(atan(d.x,-d.y)/6.2831853),k=t*uRayN,id=floor(k),fr=abs(fract(k)-.5);
 float px=uRayN/(6.2831853*max(r,1.)),in_=smoothstep(.31+px,.31-px,fr),far=smoothstep(uRing1,uRing1*.72,r+(g-.5)*46.);
 float base=smoothstep(uRing0-.8,uRing0+.8,r)*in_;c=mix(c,mix(c,ray,.55),base*min(1.,uFaint*mix(.42,.16,smoothstep(uRing0,uRing1,r))));
 float on=clamp(uLit*uRayN-id,0.,1.),tip=mix(uRing0,uRing1*1.1,1.-pow(1.-on,3.)),q=smoothstep(uRing0,uRing1,r+(g-.5)*70.);
 float lit=base*step(.0001,on)*smoothstep(tip+1.,tip-1.,r);
 return mix(c,mix(lit0,mix(lit0,lit1,.72),q),lit*mix(1.,.72,1.-far));}
float star(vec2 p){vec2 sp=p*.045,ci=floor(sp),cf=fract(sp)-.5;float s=h21(ci+3.);vec2 so=vec2(h21(ci+9.),h21(ci+5.))-.5;return step(.86,s)*smoothstep(.055,.02,length(cf-so*.7))*(.7+.3*sin(T*1.4+s*90.));}
vec3 sky(vec2 p,float g){float t=clamp(p.y/uHz+(g-.5)*.2,0.,1.);vec3 c=mix(sk0,sk1,smoothstep(0.,.6,t));c=mix(c,sk2,smoothstep(.5,1.,t));
 vec2 d=p-uSun;float r=length(d);
 if(uPart>1.5)c=clock(c,d,g);else c=mix(c,ray,clamp(rays(d,g)*uRayA,0.,1.));
 c=mix(c,sn1,exp(-max(0.,r-uSunR)/uGlow)*(uPart>1.5?.34:.55)*(.75+.5*g));
 float di=smoothstep(uSunR+.7,uSunR-.7,r);vec3 sc=mix(sn0,sn1,smoothstep(-1.05,1.05,d.y/uSunR+(g-.5)*.75));
 if(uMoon>.5){float m=fb(d*.022+4.);sc=mix(sc,sn1,smoothstep(.45,.62,m+(g-.5)*.12)*.5);
  c+=(1.-di)*star(p)*vec3(.62,.66,.95)*smoothstep(uHz*.8,uHz*.2,p.y);}
 return mix(c,sc,di);}
vec3 beams(vec2 p,float g){vec3 c=mix(sand,ray,clamp(rays((p-uSun)*.42,g)*uRayA,0.,1.));return uMoon>.5?c+star(p+31.)*vec3(.34,.36,.6):c;}
vec4 sea(vec2 p,float g){float ys=coast(p.x),sl=(coast(p.x+5.)-coast(p.x-5.))*.1,cs=1./sqrt(1.+sl*sl);
 ys+=2.6*sin(p.x*.035+1.2+T*.7)+1.6*sin(p.x*.09-T*.95)+3.2*sin(T*.52)+uSlosh.x+uSlosh.y*(p.x/uSize.x-.5);
 float D=max(24.,ys-uHz),d=clamp((p.y-uHz)/D,0.,1.),z=1./(d*1.3+.085);
 vec2 q=vec2((p.x-uSize.x*.5)*z*.014,z*2.6);float n=fb(q*vec2(1.,1.9)+vec2(T*.14+uSlosh.y*.02,T*.36)),n2=fb(q*vec2(2.1,3.4)+vec2(-T*.19,T*.27)+9.);
 float rg=0.,cr=0.;for(int i=0;i<4;i++){if(ring[i].z<=0.)continue;vec2 e=(p-ring[i].xy)*vec2(1.,3.1);float r=length(e),s=sin(r*.34-T*2.2)*exp(-r*.019)*smoothstep(3.,14.,r)*ring[i].z;rg+=s;cr=max(cr,smoothstep(.30,.56,s+(g-.5)*.12));}
 for(int i=0;i<8;i++){if(drop[i].w<=0.)continue;float a=drop[i].z,k=mix(.5,1.15,clamp((drop[i].y-uHz)/D,0.,1.)),r=length((p-drop[i].xy)*vec2(1.,2.7))/k,f=a*104.,b=(r-f*.6)/(10.+f*.42);
  float s=sin(r*.31-a*27.)*exp(-b*b-a*.85)*drop[i].w*smoothstep(0.,.1,a)*1.25;rg+=s*1.7;cr=max(cr,smoothstep(.26,.62,s+(g-.5)*.12));}
 float w=(n-.5)*2.4+rg*.8,gd=(g-.5)*.26;
 vec3 c=mix(se0,se1,smoothstep(.0,.62,d+gd+w*.10));c=mix(c,se2,smoothstep(.5,1.08,d+gd+w*.16));
 c=mix(c,se0*.86,smoothstep(.12,.5,-w+gd*.6)*.5*(1.-d*.75));
 c=mix(c,mix(se1,foam,.45),smoothstep(.34,.52,w*.7+n2*.5-.12+gd*.4)*.5*smoothstep(0.,.14,d));
 vec4 rf=vec4(0);for(int i=0;i<5;i++){float k=float(i)/4.;vec2 o=vec2(p.x+w*mix(2.,20.,d),uHz-(p.y-uHz)*1.25+w*15.*d-(k-.5)*36.*(d+.12));o.y=min(o.y,uHz-1.);rf+=texture2D(uTex,o/uSize);}rf/=5.;
 float ra=rf.a*mix(.80,.10,smoothstep(0.,.95,d+gd*.5));c=mix(c,rf.a>.001?mix(rf.rgb/rf.a,se0*.55,.40):c,ra);
 float sw=uSunR*mix(.72,1.05,d),pa=smoothstep(sw,sw*.15,abs(p.x-uSun.x+w*22.))*smoothstep(-.12,.30,w*.8+n2-.46+gd*.5);
 c=mix(c,mix(sn0,sn1,.35),pa*mix(.95,.40,d)*uShine);
 c=mix(c,foam,cr*.8);
 float e=(p.y-ys)*cs,lace=fb(vec2(p.x*.055,(p.y-ys)*.13+T*.12)),f1=smoothstep(-22.,-2.,e+(lace-.5)*40.)*smoothstep(.42,.56,lace+smoothstep(-13.,0.,e)*.36);
 c=mix(c,foam,f1*.92);
 vec3 sd=mix(sand,sand*vec3(.955,.93,.885),smoothstep(34.,0.,e+(g-.5)*24.));
 float e2=e-13.-4.*sin(p.x*.031+2.);sd=mix(sd,foam,smoothstep(2.,.4,abs(e2+(lace-.5)*6.))*.65);
 c=mix(c,sd,smoothstep(-.8,.8,e));
 c=mix(c,foam,smoothstep(2.6,1.5,abs(e+1.2)));
 float wl=uHz+1.2*sin(p.x*.09+T*1.2)+.9*sin(p.x*.23-T*.7);return vec4(c,smoothstep(wl-.7,wl+.7,p.y)*(1.-smoothstep(uFade.x,uFade.y,p.y)));}
void main(){vec2 p=uOff+v*uBox;float g=h21(floor(gl_FragCoord.xy*.85)+17.);
 if(uPart>.5&&uPart<1.5){vec4 s=sea(p,g);gl_FragColor=vec4(s.rgb*s.a,s.a);return;}
 gl_FragColor=vec4(uPart>2.5?beams(p,g):sky(p,g),1.);}`;

/** One flower (or a leaf): petals fanned around a heart, opening with O from 0 to 1. */
const FLOWER = `precision highp float;varying vec2 v;uniform float N,Ln,Wd,A,B,Ruf,O,Smax,Sd,Vn,Lay,Fore,Notch,Cen,Sep,Rt,Px,Dim;uniform vec3 k0,k1,k2,kc;uniform vec2 Lt;${NOISE}
vec4 acc;float g;
void petal(vec2 p,float an,float L,float W,float sd,float aa,float bb,vec3 a,vec3 b,vec3 c,float vein,float dk){float ca=cos(an),sa=sin(an);vec2 di=vec2(sa,ca),pe=vec2(ca,-sa),q=vec2(dot(p,pe),dot(p,di));
 L*=1.-Fore*.42*max(0.,-ca);q.x+=.10*sin(sd*9.7)*q.y*q.y/L;float rf=ns(vec2(q.x*8.+sd*11.,sd*5.+q.y*2.5))-.5,Lq=L*(1.+Ruf*.5*rf-Notch*exp(-q.x*q.x*120.)),t=q.y/Lq,tt=clamp(t,0.,1.);
 float w=W*L*pow(max(sin(3.14159*pow(tt,aa)),0.),bb)*(1.+Ruf*rf)+.0001,e=w-abs(q.x),ins=smoothstep(-Px,Px,e)*step(0.,t)*step(t,1.);
 float sh=smoothstep(-.20,.02,e)*smoothstep(-.08,.12,t)*smoothstep(1.22,.96,t);acc.rgb*=mix(vec3(1.),vec3(.74,.40,.62),sh*sh*(1.-ins)*.8);
 if(ins<=0.)return;float s=q.x/w,gd=g-.5;vec3 col=mix(a,b,smoothstep(.02,.52,tt+gd*.16));col=mix(col,c,smoothstep(.36,1.02,tt+gd*.20+abs(s)*.12));
 float vl=abs(fract(s*vein+.45*ns(vec2(s*4.,tt*5.+sd)))-.5)*2.;col=mix(col*vec3(.97,.70,.86),col,mix(1.,smoothstep(0.,.30,vl),.6*Vn*(1.-tt*.55)));
 vec2 nn=pe*s*.85+di*(tt-.5)*1.05;float lam=dot(nn,Lt)*.5+.58+gd*.16;col*=mix(mix(vec3(.93,.50,.78),vec3(.55,.72,.80),step(k1.r,k1.g)),vec3(1.12,1.08,1.06),smoothstep(.12,.86,lam));
 col*=1.-.20*exp(-s*s*70.)*(1.-tt*.8);col=mix(col,vec3(1.,.90,.84),smoothstep(.045,.0,e)*smoothstep(.5,.95,lam)*.55);col*=dk;
 acc.rgb=mix(acc.rgb,col,ins);acc.a=mix(acc.a,1.,ins);}
void dotc(vec2 p,vec2 c,float r,vec3 col){float d=length(p-c),m=smoothstep(r+Px,r-Px,d);acc.rgb*=1.-.35*smoothstep(r*2.,r,length(p-c-vec2(.012,-.02)))*(1.-m);vec3 k=col*(1.08-.45*smoothstep(-r,r,dot(p-c,-Lt)));acc.rgb=mix(acc.rgb,k,m);acc.a=mix(acc.a,1.,m);}
void main(){vec2 p=(v*2.-1.)*1.32;p.y=-p.y;float c_=cos(Rt),s_=sin(Rt);p=vec2(c_*p.x-s_*p.y,s_*p.x+c_*p.y);g=h21(floor(gl_FragCoord.xy*.85)+Sd*13.);acc=vec4(0);
 float sp=mix(.075,1.,O)*Smax,cl=1.-smoothstep(.22,.60,O);
 if(Lay>1.5)for(int j=0;j<16;j++){float f=float(j);if(f>=N)break;float ix=(N-1.)*.5-floor(f*.5),si=mod(f,2.)<.5?-1.:1.;petal(p,(si*ix+.5)/N*6.28318*sp,Ln*1.10,Wd,Sd+f*.37+3.,A,B,k0,k1,k2,5.,.82);}
 for(int j=0;j<16;j++){float f=float(j);if(f>=N)break;float ix=(N-1.)*.5-floor(f*.5),si=mod(f,2.)<.5?-1.:1.;petal(p,si*ix/N*6.28318*sp,Ln*(1.-.05*mod(f,3.)*.5),Wd,Sd+f*.37,A,B,k0,k1,k2,6.,1.);}
 if(Sep*cl>.01){vec3 g0=vec3(.05,.30,.22),g1=vec3(.12,.47,.30),g2=vec3(.42,.68,.36);float l=Ln*.52*Sep*smoothstep(0.,.4,cl);petal(p,-.42,l,.24,1.3,.9,.9,g0,g1,g2,2.,1.);petal(p,.42,l,.24,2.1,.9,.9,g0,g1,g2,2.,1.);petal(p,0.,l*.9,.26,2.9,.9,.9,g0,g1,g2,2.,1.);}
 float co=smoothstep(.6,.95,O);if(co>0.){
  if(Cen>.5&&Cen<1.5){for(int i=0;i<21;i++){float f=float(i),r=.23*sqrt((f+.5)/21.)*co*Ln;dotc(p,vec2(cos(f*2.4),sin(f*2.4))*r,.036*Ln,kc);}}
  if(Cen>1.5&&Cen<2.5){for(int i=0;i<18;i++){float f=float(i)/17.;vec2 c=vec2(.10*f+.16*f*f,.62*f)*Ln*co;dotc(p,c+vec2(cos(f*31.),sin(f*31.))*.055*smoothstep(.35,.7,f)*Ln,mix(.024,.036,smoothstep(.3,.6,f))*Ln,mix(k0*1.2,kc,smoothstep(.3,.5,f)));}}
  if(Cen>2.5&&Cen<3.5){for(int i=0;i<26;i++){float f=float(i),r=(.20+.05*mod(f,2.))*Ln*co;dotc(p,vec2(cos(f*.2417),sin(f*.2417))*r,.020*Ln,vec3(.13,.07,.24));}dotc(p,vec2(0),.115*Ln*co,vec3(.17,.10,.30));}
  if(Cen>3.5){for(int i=0;i<5;i++){float f=float(i);dotc(p,vec2(cos(f*1.2566),sin(f*1.2566))*.15*Ln,.10*Ln,vec3(1.,.97,.88));}dotc(p,vec2(0),.085*Ln,kc);}}
 gl_FragColor=acc;if(Dim>0.)gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.07,.09,.32)*acc.a,Dim);}`;

type Value = number | ArrayLike<number>;
export type Uniforms = Record<string, Value>;
interface Program { p: WebGLProgram; u: Record<string, { at: WebGLUniformLocation; type: number }> }

export interface Artist {
  /** Paints one part of a scene into `ctx`, only the rows from y0 to y1 (CSS px). */
  scene(ctx: CanvasRenderingContext2D, size: Size, part: 0 | 1 | 2 | 3, u: Uniforms, tex?: SceneTextures, rows?: [number, number]): void;
  /** Paints a flower whose heart sits at (x, y) with petals r long. */
  flower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, scale: number, u: Uniforms): void;
  textures(): SceneTextures;
}

/** Width and height in CSS px, and how many canvas pixels each gets. */
export interface Size { w: number; h: number; scale: number }

export interface SceneTextures {
  /** What the sea reflects: a canvas the size of the scene. */
  mirror(c: HTMLCanvasElement | null): void;
  /** The shoreline: its y (CSS px) at even steps from the left edge to the right. */
  coast(ys: ArrayLike<number>): void;
  readonly range: [number, number];
  bind(): void;
  free(): void;
}

const STILL = new Float32Array(12);
const STILL_DROPS = new Float32Array(32);

let shared: Artist | undefined;

/** The shared painter, made on first use (browser only). Without WebGL it paints flat shapes instead. */
export function artist(): Artist {
  shared ??= make() ?? flatArtist();
  return shared;
}

function make(): Artist | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const got = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!got) return null;
  const gl = got;
  const highp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!highp || highp.precision < 23) return null;
  canvas.addEventListener("webglcontextlost", () => { shared = undefined; });

  const compile = (source: string): Program | null => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]] as const) {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        if (process.env.NODE_ENV !== "production") console.error("scene shader", gl.getShaderInfoLog(s));
        return null;
      }
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u: Program["u"] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const info = gl.getActiveUniform(p, i)!;
      u[info.name.replace("[0]", "")] = { at: gl.getUniformLocation(p, info.name)!, type: info.type };
    }
    return { p, u };
  };
  const sceneP = compile(SCENE);
  const flowerP = compile(FLOWER);
  if (!sceneP || !flowerP) return null;

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const texture = (filter: number) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  };

  /** Draws a program at w x h pixels into the canvas's top-left corner. */
  const run = ({ p, u: slots }: Program, w: number, h: number, u: Uniforms) => {
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w);
      canvas.height = Math.max(canvas.height, h);
    }
    gl.useProgram(p);
    gl.viewport(0, canvas.height - h, w, h);
    gl.enable(gl.SCISSOR_TEST);
    // A little past the edge, so nothing old bleeds in when the picture is scaled.
    gl.scissor(0, Math.max(0, canvas.height - h - 6), w + 6, h + 6);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const name in u) {
      const slot = slots[name];
      const x = u[name];
      if (!slot) continue;
      if (typeof x === "number") {
        if (slot.type === gl.SAMPLER_2D) gl.uniform1i(slot.at, x);
        else gl.uniform1f(slot.at, x);
      } else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, x as Float32List);
      else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.at, x as Float32List);
      else gl.uniform3fv(slot.at, x as Float32List);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  return {
    scene(ctx, { w, h, scale }, part, u, tex, rows = [0, h]) {
      const y0 = Math.max(0, Math.floor(rows[0] * scale) / scale);
      const y1 = Math.min(h, Math.ceil(rows[1] * scale) / scale);
      if (y1 <= y0) return;
      const pw = Math.round(w * scale);
      const ph = Math.round((y1 - y0) * scale);
      tex?.bind();
      run(sceneP, pw, ph, {
        uSize: [w, h], uOff: [0, y0], uBox: [w, y1 - y0], uPart: part, uTex: 0, uCoast: 1,
        uCoastR: tex?.range ?? [h, 0], T: 0, uRot: 0.2, uRayN: 24, uRayL: 1000, uLit: 1, uShine: 1,
        uRing0: 0, uRing1: 1, uFaint: 1, uSlosh: [0, 0], uFade: [1e5, 1e6], ring: STILL, drop: STILL_DROPS,
        lit0: u.sn0, lit1: u.sn1, ...u,
      });
      ctx.drawImage(canvas, 0, 0, pw, ph, 0, y0, w, y1 - y0);
    },
    flower(ctx, x, y, r, scale, u) {
      const R = r * 1.32;
      const px = Math.min(1400, Math.ceil(R * 2 * scale));
      if (px < 2) return;
      run(flowerP, px, px, {
        Notch: 0, Sep: 1, O: 1, Sd: 1, Rt: 0, Dim: 0, kc: [1, 0.81, 0.18], Lt: [-0.5, 0.8], Px: (1.32 / px) * 2, ...u,
      });
      ctx.drawImage(canvas, 0, 0, px, px, x - R, y - R, R * 2, R * 2);
    },
    textures() {
      const mirror = texture(gl.LINEAR);
      const line = texture(gl.NEAREST);
      const range: [number, number] = [0, 1];
      return {
        range,
        mirror(c) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, mirror);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          if (c) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
          else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        },
        coast(ys) {
          let lo = Infinity;
          let hi = -Infinity;
          for (let i = 0; i < ys.length; i++) {
            lo = Math.min(lo, ys[i]);
            hi = Math.max(hi, ys[i]);
          }
          range[0] = lo;
          range[1] = Math.max(0.001, hi - lo);
          const n = 1024;
          const data = new Uint8Array(n * 4);
          for (let i = 0; i < n; i++) {
            const at = (i / (n - 1)) * (ys.length - 1);
            const j = Math.min(ys.length - 2, Math.floor(at));
            const y = ys.length < 2 ? ys[0] : ys[j] + (ys[j + 1] - ys[j]) * (at - j);
            const q = Math.round(((y - lo) / range[1]) * 65535);
            data[i * 4] = q >> 8;
            data[i * 4 + 1] = q & 255;
            data[i * 4 + 3] = 255;
          }
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, line);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        },
        bind() {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, line);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, mirror);
        },
        free() {
          gl.deleteTexture(mirror);
          gl.deleteTexture(line);
        },
      };
    },
  };
}
