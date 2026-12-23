/** The whole control kit: embossed label-tape buttons, crayon-marked words, crayon sliders, paint chips. */
import { useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { RAMPS, parseRamp, rampCss, sampleRamp, writeRamp, type Stop } from '../fx/ramp';
import { lettering, useRender } from './engine';

const LABEL = { red: '#e2391f', blue: '#2f49d1', black: '#201f28', green: '#1f8f5f' } as const;
export function Label({ children, tone = 'black', onClick, disabled, size = 40, title, kbd, as }: { as?: 'span'; children: string; tone?: keyof typeof LABEL; onClick?: () => void; disabled?: boolean; size?: number; title?: string; kbd?: string }) {
  const it = lettering(children.toUpperCase(), 'label', 'anton', LABEL[tone], '#fbfaf5');
  if (it.text) it.text.spacing = 7;
  const ref = useRender(`label|${children}|${tone}`, (b) => b.flat({ ...it }, 520));
  if (as) return <span className="label" style={{ '--s': `${size}px` } as CSSProperties}><canvas ref={ref} aria-hidden /><span>{children}</span></span>;
  return (
    <button type="button" className="label" data-tone={tone} onClick={onClick} disabled={disabled} title={title} aria-keyshortcuts={kbd} style={{ '--s': `${size}px` } as CSSProperties}>
      <canvas ref={ref} aria-hidden /><span>{children}</span>
    </button>
  );
}

export function Word({ children, on, onClick, disabled, title, tone, className = '' }: { children: ReactNode; on?: boolean; onClick?: () => void; disabled?: boolean; title?: string; tone?: string; className?: string }) {
  return <button type="button" className={`word ${className}`} aria-pressed={on} onClick={onClick} disabled={disabled} title={title} style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}><span>{children}</span></button>;
}

const tidy = (v: number, step: number) => { const k = Math.round(v / step) * step; return Math.round(k * 100) / 100; };
/** `pow` bends the travel so small values get most of the room: a blur of 0 to 20 matters far more than 180 to 200. The number can be typed. */
export function Slider({ label, value, min, max, step = 1, def, pow = 1, onChange, suffix = '' }: { label: string; value: number; min: number; max: number; step?: number; def?: number; pow?: number; onChange: (v: number) => void; suffix?: string }) {
  const id = useId(), [typing, setTyping] = useState<string | null>(null);
  const to = (v: number) => (pow === 1 ? (v - min) / (max - min) : Math.max(0, (v - min) / (max - min)) ** (1 / pow)), from = (t: number) => tidy(min + (max - min) * (pow === 1 ? t : t ** pow), step);
  const pc = to(value) * 100, zero = min < 0 && max > 0 ? to(0) * 100 : 0;
  const commit = () => { if (typing === null) return; const v = parseFloat(typing.replace(',', '.')); setTyping(null); if (Number.isFinite(v)) onChange(tidy(Math.min(max, Math.max(min, v)), Math.min(step, 0.1))); };
  const nudge = (d: number) => onChange(tidy(Math.min(max, Math.max(min, value + d)), Math.min(step, 0.1)));
  return (
    <div className="slider" style={{ '--a': `${Math.min(pc, zero)}%`, '--b': `${Math.max(pc, zero)}%` } as CSSProperties}>
      <label htmlFor={id}>{label}</label>
      <span className="slider-num"><input inputMode="decimal" aria-label={`${label}, number`} value={typing ?? String(Math.round(value * 10) / 10)} style={{ width: `${Math.max(2, (typing ?? String(Math.round(value * 10) / 10)).length + 0.5)}ch` }} onFocus={(e) => { setTyping(String(Math.round(value * 100) / 100)); e.target.select(); }} onChange={(e) => setTyping(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1); setTyping(null); nudge(d); } }} />{suffix}</span>
      <div className="slider-run">
        <i className="slider-wax" aria-hidden />
        <input id={id} type="range" min={0} max={1} step="any" value={to(value)} aria-valuetext={`${value}${suffix}`} onChange={(e) => onChange(from(Number(e.target.value)))} onDoubleClick={() => def !== undefined && onChange(def)} title={def !== undefined ? 'double-click to reset' : undefined}
          onKeyDown={(e) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0; if (d) { e.preventDefault(); nudge(d * step * (e.shiftKey ? 10 : 1)); } }} />
      </div>
    </div>
  );
}

/** A gradient you can take hold of: drag the drips, tap the bar for another, pull one off the bar to lose it. */
export function RampBar({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const stops = useMemo(() => parseRamp(value), [value]), [at, setAt] = useState(0), bar = useRef<HTMLDivElement>(null), cur = stops[Math.min(at, stops.length - 1)];
  const put = (l: Stop[], keep?: Stop) => { const o = [...l].sort((a, b) => a.at - b.at); onChange(writeRamp(o)); if (keep) setAt(Math.max(0, o.indexOf(keep))); };
  const where = (x: number) => { const r = bar.current!.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(0, ((x - r.x) / r.width) * 100))); };
  const hold = (e: ReactPointerEvent, list: Stop[], s: Stop) => {
    e.preventDefault(); e.stopPropagation(); const r = bar.current!.getBoundingClientRect(), rest = list.filter((q) => q !== s); let gone = false;
    const mv = (m: PointerEvent) => { gone = rest.length > 1 && Math.abs(m.clientY - r.y - r.height / 2) > 54; const n = { ...s, at: where(m.clientX) }; if (gone) { onChange(writeRamp(rest)); setAt(0); } else put([...rest, n], n); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  return (
    <div className="ramp" role="group" aria-label={label}>
      <span className="ramp-name">{label}</span>
      <div className="ramp-bar" ref={bar} style={{ background: rampCss(value) }} title="tap to add a colour" onPointerDown={(e) => { if (stops.length > 7) return; const p = where(e.clientX), c = sampleRamp(stops, p), s = { at: p, c: `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}` }, l = [...stops, s]; put(l, s); hold(e, l, s); }}>
        {stops.map((s, i) => <button key={i} type="button" className="stop" aria-label={`colour ${i + 1} at ${Math.round(s.at)}%`} aria-pressed={i === at} style={{ left: `${s.at}%`, '--c': s.c } as CSSProperties} onPointerDown={(e) => { setAt(i); hold(e, stops, s); }}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const n = { ...s, at: Math.min(100, Math.max(0, s.at + (e.key === 'ArrowLeft' ? -2 : 2))) }; put(stops.map((q) => (q === s ? n : q)), n); } else if ((e.key === 'Delete' || e.key === 'Backspace') && stops.length > 2) { e.preventDefault(); e.stopPropagation(); put(stops.filter((q) => q !== s)); setAt(0); } }} />)}
      </div>
      <Paint label={`colour ${Math.min(at, stops.length - 1) + 1} of ${stops.length}`} value={cur.c} onChange={(c) => put(stops.map((q) => (q === cur ? { ...q, c } : q)))} />
      <div className="words"><Word onClick={() => onChange(writeRamp(stops.map((q) => ({ ...q, at: 100 - q.at }))))}>swap ends</Word><Word onClick={() => { const n = stops.length - 1; onChange(writeRamp([...stops].sort((a, b) => a.at - b.at).map((q, i) => ({ ...q, at: (i / n) * 100 })))); }}>even out</Word>{stops.length > 2 && <Word tone="var(--red)" onClick={() => { put(stops.filter((q) => q !== cur)); setAt(0); }}>drop this one</Word>}</div>
      <div className="ramps">{RAMPS.map((r) => <button key={r.name} type="button" title={r.name} aria-label={r.name} aria-pressed={r.v === value} style={{ background: rampCss(r.v) }} onClick={() => { onChange(r.v); setAt(0); }} />)}</div>
    </div>
  );
}

const PAINTS = ['#1b1a22', '#fbfaf5', '#ff4a30', '#ffc21f', '#1f8f5f', '#2f49d1', '#ff7db8', '#8a5f35', '#63d3e6', '#7c5cd6'];
export function Paint({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="paint" role="group" aria-label={label}>
      <label htmlFor={id}>{label}</label>
      <div className="paint-row">
        <span className="paint-own" style={{ '--c': value } as CSSProperties}><input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} title="mix your own" /></span>
        {PAINTS.map((c) => <button key={c} type="button" className="chip" aria-label={c} aria-pressed={c === value.toLowerCase()} style={{ '--c': c } as CSSProperties} onClick={() => onChange(c)} />)}
      </div>
    </div>
  );
}

export function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (v: number) => void }) {
  return <div className="choice" role="group" aria-label={label}><span>{label}</span><div>{options.map((o, i) => <Word key={o} on={i === value} onClick={() => onChange(i)}>{o}</Word>)}</div></div>;
}
export const Head = ({ children }: { children: ReactNode }) => <h2 className="head">{children}</h2>;

/** Shows the first few, and the rest when asked, so a long drawer doesn't bury what's under it. */
export function Few({ n, of, children }: { n: number; of: string; children: ReactNode[] }) {
  const [all, setAll] = useState(false), rest = children.length - n, on = children.findIndex((c) => typeof c === 'object' && c !== null && 'props' in c && !!(c.props as { 'aria-pressed'?: boolean })['aria-pressed']);
  const some = on >= n ? [...children.slice(0, n - 1), children[on]] : children.slice(0, n);
  return <>{all ? children : some}{rest > 0 && <button type="button" className="word more" onClick={() => setAll(!all)}><span>{all ? 'fewer' : `${rest} more ${of}`}</span></button>}</>;
}
