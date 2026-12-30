import { useState, type ReactNode } from "react";

export function SectionCard({ title, desc, right, children }: { title: string; desc?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-sm space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text">{title}</h3>
          {desc ? <p className="text-xs text-muted mt-1 leading-relaxed">{desc}</p> : null}
        </div>
        {right}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <div className="min-w-0">
        <div className="text-xs font-medium text-text">{label}</div>
        {hint ? <div className="text-[11px] text-muted mt-0.5 leading-snug">{hint}</div> : null}
      </div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </div>
  );
}

export function NumField({ label, value, min, max, step = 1, suffix, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value);
  const commit = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || raw.trim() === "") { setDraft(null); return; }
    let v = n;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    onChange(Math.round(v * 1000) / 1000);
    setDraft(null);
  };
  return (
    <label className="flex items-center gap-1.5 text-xs">
      {label ? <span className="text-muted">{label}</span> : null}
      <input
        type="number"
        value={shown}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(n) && (min === undefined || n >= min) && (max === undefined || n <= max)) {
            onChange(n);
          }
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") commit((e.target as HTMLInputElement).value); }}
        className="w-24 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs text-text font-mono focus:border-accent focus:outline-none"
      />
      {suffix ? <span className="text-muted">{suffix}</span> : null}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder, className }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={`flex items-center gap-2 text-xs ${className ?? ""}`}>
      {label ? <span className="text-muted shrink-0">{label}</span> : null}
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text focus:border-accent focus:outline-none"
      />
    </label>
  );
}

export function SelectField({ label, value, options, onChange, className }: { label?: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`flex items-center gap-2 text-xs ${className ?? ""}`}>
      {label ? <span className="text-muted shrink-0">{label}</span> : null}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text focus:border-accent focus:outline-none"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row label={label} hint={hint}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition-colors ${checked ? "bg-accent" : "bg-surface-2 border border-border"}`}
      >
        <span className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </Row>
  );
}

export function ActionBtn({ children, onClick, variant = "secondary", disabled, title }: { children: ReactNode; onClick: () => void; variant?: "primary" | "secondary" | "ghost"; disabled?: boolean; title?: string }) {
  const cls = variant === "primary"
    ? "bg-accent text-white hover:opacity-90 border border-accent"
    : variant === "ghost"
      ? "bg-transparent text-muted hover:text-text border border-transparent"
      : "bg-surface-2 text-text hover:border-accent border border-border";
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${cls}`}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "off"; children: ReactNode }) {
  const cls = tone === "ok" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
    : tone === "warn" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
      : tone === "off" ? "bg-surface-2 text-muted border-border line-through"
        : "bg-surface-2 text-text border-border";
  return <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

export function SubTabBar({ tabs, active, onChange }: { tabs: readonly { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${active === t.id ? "bg-accent text-white shadow-sm" : "bg-surface text-muted hover:text-text border border-border"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function CodePreview({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-border bg-surface-2 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border text-[11px] text-muted">
        <span>实时指令预览</span>
        <button
          type="button"
          className="text-accent hover:underline"
          onClick={() => {
            if (navigator.clipboard) {
              void navigator.clipboard.writeText(value).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }).catch(() => undefined);
            }
          }}
        >
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre className="p-3 text-[11px] leading-relaxed font-mono text-text whitespace-pre-wrap break-all max-h-44 overflow-auto">{value || "（暂无指令）"}</pre>
    </div>
  );
}
