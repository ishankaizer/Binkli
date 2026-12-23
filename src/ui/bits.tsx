/** The whole control kit: embossed label-tape buttons, crayon-marked words, crayon sliders, paint chips. */
import { useId, type CSSProperties, type ReactNode } from 'react';
import { lettering, useRender } from './engine';

const LABEL = { red: '#e2391f', blue: '#2f49d1', black: '#201f28', green: '#1f8f5f' } as const;
export function Label({ children, tone = 'black', onClick, disabled, size = 40, title, kbd }: { children: string; tone?: keyof typeof LABEL; onClick?: () => void; disabled?: boolean; size?: number; title?: string; kbd?: string }) {
  const it = lettering(children.toUpperCase(), 'label', 'anton', LABEL[tone], '#fbfaf5');
  if (it.text) it.text.spacing = 7;
  const ref = useRender(`label|${children}|${tone}`, (b) => b.flat({ ...it }, 520));
  return (
    <button type="button" className="label" data-tone={tone} onClick={onClick} disabled={disabled} title={title} aria-keyshortcuts={kbd} style={{ '--s': `${size}px` } as CSSProperties}>
      <canvas ref={ref} aria-hidden /><span>{children}</span>
    </button>
  );
}

export function Word({ children, on, onClick, disabled, title, tone, className = '' }: { children: ReactNode; on?: boolean; onClick?: () => void; disabled?: boolean; title?: string; tone?: string; className?: string }) {
  return <button type="button" className={`word ${className}`} aria-pressed={on} onClick={onClick} disabled={disabled} title={title} style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}><span>{children}</span></button>;
}

export function Slider({ label, value, min, max, step = 1, def, onChange, suffix = '' }: { label: string; value: number; min: number; max: number; step?: number; def?: number; onChange: (v: number) => void; suffix?: string }) {
  const id = useId();
  const pc = ((value - min) / (max - min)) * 100, zero = min < 0 && max > 0 ? ((0 - min) / (max - min)) * 100 : 0;
  return (
    <div className="slider" style={{ '--a': `${Math.min(pc, zero)}%`, '--b': `${Math.max(pc, zero)}%` } as CSSProperties}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{Math.round(value * 10) / 10}{suffix}</output>
      <div className="slider-run">
        <i className="slider-wax" aria-hidden />
        <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => def !== undefined && onChange(def)} title={def !== undefined ? 'double-click to reset' : undefined} />
      </div>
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
