import { useEffect, useRef } from 'react';
import { useInstance } from '../instance.jsx';

// แสงน้ำ (caustics) วาดสดด้วย WebGL ใช้สีจากโทเค็น CSS ช้าลงเมื่อมีด่านรันอยู่ หยุดเมื่อพ้นจอ และเป็นภาพนิ่งเมื่อผู้ใช้ลดการเคลื่อนไหว
function rgb(value) {
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = value;
  c.fillRect(0, 0, 1, 1);
  const d = c.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision mediump float;uniform vec2 r;uniform float t;uniform vec3 A,B;
void main(){vec2 uv=gl_FragCoord.xy/r.y;vec2 p=mod(uv*6.2831*1.2,6.2831)-250.;vec2 i=p;float c=1.;float k=.005;
for(int n=0;n<5;n++){float s=t*(1.-3.5/float(n+1));i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));c+=1./length(vec2(p.x/(sin(i.x+s)/k),p.y/(cos(i.y+s)/k)));}
c/=5.;c=1.17-pow(c,1.4);float v=clamp(pow(abs(c),8.),0.,1.);gl_FragColor=vec4(mix(B,A,v),1.);}`;

export default function Light({ className = '' }) {
  const ref = useRef(null);
  const calm = useRef(1);
  const ctx = useInstance();
  calm.current = ctx?.instance ? 0.5 : 1;

  useEffect(() => {
    const cv = ref.current;
    const gl = cv.getContext('webgl', { premultipliedAlpha: false });
    if (!gl) return undefined;
    const cs = getComputedStyle(document.documentElement);
    const A = rgb(cs.getPropertyValue('--bg').trim());
    const B = rgb(cs.getPropertyValue('--shade').trim());
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    gl.uniform3fv(U('A'), A);
    gl.uniform3fv(U('B'), B);
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let visible = true, T = 3, last = 0, raf = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 1.5) * 0.6;
      cv.width = Math.max(2, cv.clientWidth * d);
      cv.height = Math.max(2, cv.clientHeight * d);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U('r'), cv.width, cv.height);
    };
    const draw = (ts) => {
      const dt = last ? (ts - last) / 1000 : 0;
      last = ts;
      T += dt * 0.35 * calm.current;
      gl.uniform1f(U('t'), T);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const loop = (ts) => { if (visible) draw(ts); raf = requestAnimationFrame(loop); };
    size();
    draw(0);
    window.addEventListener('resize', size);
    let io;
    if (!still) {
      io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; last = 0; });
      io.observe(cv);
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      io?.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return <canvas ref={ref} className={`light ${className}`} aria-hidden="true" />;
}
