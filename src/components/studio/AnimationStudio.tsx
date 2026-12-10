import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play } from 'lucide-react';
import type {
  AnimationConfig,
  AnimationPreset,
  CooperativeArtifact,
} from '../../types/agent';

interface AnimationStudioProps {
  artifact: CooperativeArtifact;
  onChange: (updated: CooperativeArtifact) => void;
}

const PALETTES: Record<
  AnimationConfig['palette'],
  { bg: string; primary: string; secondary: string; accent: string }
> = {
  sage: {
    bg: '#F4F6F1',
    primary: '#1B5E43',
    secondary: '#527966',
    accent: '#A16207',
  },
  mineral: {
    bg: '#F3F5F7',
    primary: '#234E52',
    secondary: '#4A7C7E',
    accent: '#9C6B30',
  },
  amber: {
    bg: '#FBF8F1',
    primary: '#7C4A15',
    secondary: '#B4691E',
    accent: '#1B5E43',
  },
  slate: {
    bg: '#101815',
    primary: '#7FD4AD',
    secondary: '#4B8E70',
    accent: '#E2B459',
  },
};

export const AnimationStudio: React.FC<AnimationStudioProps> = ({
  artifact,
  onChange,
}) => {
  const config: AnimationConfig = artifact.animationConfig ?? {
    preset: 'phyllotaxis',
    speed: 1.0,
    density: 120,
    amplitude: 0.75,
    palette: 'sage',
    caption: 'Fibonacci spiral seeds modulated by harmonic oscillation.',
  };

  const [playing, setPlaying] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const cfg = configRef.current;
      if (playing) {
        time += dt * cfg.speed;
      }

      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;
      const pal = PALETTES[cfg.palette] ?? PALETTES.sage;

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, width, height);

      if (cfg.preset === 'phyllotaxis') {
        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        const count = Math.max(24, Math.min(300, Math.round(cfg.density)));
        const maxR = Math.min(width, height) * 0.42;

        for (let i = 0; i < count; i++) {
          const frac = i / count;
          const angle = i * goldenAngle + time * 0.35;
          const breathe = 1 + Math.sin(time * 2 - frac * 6) * 0.12 * cfg.amplitude;
          const r = Math.sqrt(frac) * maxR * breathe;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          const size = 2.2 + (1 - frac) * 4.2;

          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fillStyle = i % 7 === 0 ? pal.accent : i % 2 === 0 ? pal.primary : pal.secondary;
          ctx.globalAlpha = 0.88;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (cfg.preset === 'waves') {
        const layers = Math.max(4, Math.min(18, Math.round(cfg.density / 15)));
        for (let l = 0; l < layers; l++) {
          ctx.beginPath();
          const baseY = (height / (layers + 1)) * (l + 1);
          for (let x = 0; x <= width; x += 6) {
            const norm = x / width;
            const y =
              baseY +
              Math.sin(norm * Math.PI * 4 + time * 2 + l * 0.6) * 26 * cfg.amplitude +
              Math.cos(norm * Math.PI * 2 - time * 1.3) * 12 * cfg.amplitude;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = l % 3 === 0 ? pal.accent : pal.primary;
          ctx.lineWidth = l % 2 === 0 ? 2 : 1.2;
          ctx.globalAlpha = 0.72;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (cfg.preset === 'orbitals') {
        const rings = Math.max(3, Math.min(10, Math.round(cfg.density / 25)));
        const maxR = Math.min(width, height) * 0.4;
        for (let rIdx = 1; rIdx <= rings; rIdx++) {
          const radius = (maxR / rings) * rIdx;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.strokeStyle = pal.secondary;
          ctx.globalAlpha = 0.25;
          ctx.lineWidth = 1;
          ctx.stroke();

          const nodes = rIdx + 2;
          for (let n = 0; n < nodes; n++) {
            const theta = (n / nodes) * Math.PI * 2 + time * (0.4 + 0.15 * (rings - rIdx));
            const wobble = Math.sin(time * 2 + rIdx) * 8 * cfg.amplitude;
            const nx = cx + Math.cos(theta) * (radius + wobble);
            const ny = cy + Math.sin(theta) * (radius + wobble);
            ctx.beginPath();
            ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = n === 0 ? pal.accent : pal.primary;
            ctx.globalAlpha = 0.9;
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else {
        const cols = Math.max(4, Math.min(14, Math.round(cfg.density / 18)));
        const spacingX = width / (cols + 1);
        const spacingY = height / (cols + 1);
        for (let gx = 1; gx <= cols; gx++) {
          for (let gy = 1; gy <= cols; gy++) {
            const px = gx * spacingX;
            const py = gy * spacingY;
            const dist = Math.hypot(px - cx, py - cy);
            const phase = Math.sin(time * 2.2 - dist * 0.025) * cfg.amplitude;
            const rad = Math.max(2, 5 + phase * 6);
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.strokeStyle = (gx + gy) % 4 === 0 ? pal.accent : pal.primary;
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = 0.85;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (playing) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [playing, config]);

  const updateConfig = (patch: Partial<AnimationConfig>) => {
    onChange({
      ...artifact,
      animationConfig: { ...config, ...patch },
    });
  };

  const handleExportHtml = () => {
    const html = `<!doctype html><html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:${PALETTES[config.palette].bg};font-family:system-ui;"><canvas id="c" width="640" height="420" style="max-width:100%;border-radius:16px;"></canvas><script>const cfg=${JSON.stringify(config)};const pal=${JSON.stringify(PALETTES[config.palette])};const c=document.getElementById('c'),ctx=c.getContext('2d');let t=0,last=performance.now();function loop(n){const dt=Math.min(0.05,(n-last)/1000);last=n;t+=dt*cfg.speed;ctx.fillStyle=pal.bg;ctx.fillRect(0,0,c.width,c.height);const ga=Math.PI*(3-Math.sqrt(5)),cx=c.width/2,cy=c.height/2;for(let i=0;i<cfg.density;i++){const f=i/cfg.density,a=i*ga+t*0.35,r=Math.sqrt(f)*170*(1+Math.sin(t*2-f*6)*0.12*cfg.amplitude);ctx.beginPath();ctx.arc(cx+Math.cos(a)*r,cy+Math.sin(a)*r,2.2+(1-f)*4,0,Math.PI*2);ctx.fillStyle=i%7===0?pal.accent:pal.primary;ctx.fill();}requestAnimationFrame(loop);}requestAnimationFrame(loop);</script></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#4A5A50] dark:text-[#A9B9AE]">
          {config.caption}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#1B5E43] hover:bg-[#154A35] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export HTML</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] overflow-hidden bg-[#F4F6F1]">
          <canvas
            ref={canvasRef}
            width={680}
            height={380}
            data-testid="animation-canvas"
            className="w-full h-full max-h-[380px] object-contain block"
          />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-[#FAFBF9] dark:bg-[#0D1310] p-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="anim-preset" className="block text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
              Motion Pattern
            </label>
            <select
              id="anim-preset"
              value={config.preset}
              onChange={(e) => updateConfig({ preset: e.target.value as AnimationPreset })}
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] text-xs text-[#17201B] dark:text-[#EDF2EE]"
            >
              <option value="phyllotaxis">Phyllotaxis Spiral</option>
              <option value="waves">Harmonic Waves</option>
              <option value="orbitals">Resonance Orbitals</option>
              <option value="lattice">Sacred Lattice</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label htmlFor="anim-speed" className="font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
                Speed
              </label>
              <span className="font-mono tabular-nums text-[#17201B] dark:text-[#EDF2EE]">
                {config.speed.toFixed(1)}x
              </span>
            </div>
            <input
              id="anim-speed"
              type="range"
              min="0.2"
              max="3"
              step="0.1"
              value={config.speed}
              onChange={(e) => updateConfig({ speed: Number(e.target.value) })}
              className="w-full accent-[#1B5E43]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label htmlFor="anim-density" className="font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
                Element Density
              </label>
              <span className="font-mono tabular-nums text-[#17201B] dark:text-[#EDF2EE]">
                {config.density}
              </span>
            </div>
            <input
              id="anim-density"
              type="range"
              min="30"
              max="260"
              step="10"
              value={config.density}
              onChange={(e) => updateConfig({ density: Number(e.target.value) })}
              className="w-full accent-[#1B5E43]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label htmlFor="anim-amp" className="font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
                Harmonic Amplitude
              </label>
              <span className="font-mono tabular-nums text-[#17201B] dark:text-[#EDF2EE]">
                {Math.round(config.amplitude * 100)}%
              </span>
            </div>
            <input
              id="anim-amp"
              type="range"
              min="0.1"
              max="1.6"
              step="0.05"
              value={config.amplitude}
              onChange={(e) => updateConfig({ amplitude: Number(e.target.value) })}
              className="w-full accent-[#1B5E43]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#4A5A50] dark:text-[#A9B9AE]">
              Palette
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['sage', 'mineral', 'amber', 'slate'] as const).map((pal) => (
                <button
                  key={pal}
                  type="button"
                  onClick={() => updateConfig({ palette: pal })}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium capitalize border transition-colors ${
                    config.palette === pal
                      ? 'border-[#1B5E43] bg-[#1B5E43] text-white'
                      : 'border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18] text-[#17201B] dark:text-[#EDF2EE]'
                  }`}
                >
                  {pal}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
