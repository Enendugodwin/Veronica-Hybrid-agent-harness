import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { IconCheck, IconClose } from "./icons";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

type BtnVariant = "primary" | "ghost" | "quiet" | "danger";

export function Button({
  variant = "ghost",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  const map: Record<BtnVariant, string> = {
    primary: "btn-primary",
    ghost: "btn-ghost",
    quiet: "btn-quiet",
    danger: "btn-danger",
  };
  return <button className={cx(map[variant], className)} {...rest} />;
}

export function Panel({
  children,
  className,
  quiet,
}: {
  children: ReactNode;
  className?: string;
  quiet?: boolean;
}) {
  return <div className={cx(quiet ? "panel-quiet" : "panel", className)}>{children}</div>;
}

export function SectionTitle({
  children,
  hint,
  action,
}: {
  children: ReactNode;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-[15px] font-semibold tracking-tight text-mist-100">{children}</h2>
        {hint ? <p className="mt-0.5 text-xs text-mist-400">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "violet" | "cyan";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "border-white/10 bg-white/[0.04] text-mist-300",
    ok: "border-lime-signal/25 bg-lime-signal/10 text-lime-signal",
    warn: "border-amber-warn/25 bg-amber-warn/10 text-amber-warn",
    danger: "border-rose-danger/25 bg-rose-danger/10 text-rose-danger",
    violet: "border-violet-glow/30 bg-violet-glow/10 text-violet-glow",
    cyan: "border-cyan-signal/30 bg-cyan-signal/10 text-cyan-signal",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx("field", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx("field min-h-[90px] resize-y", className)} {...rest} />;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white",
        className,
      )}
      role="status"
      aria-label="Loading"
    />
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon ? <div className="text-mist-500">{icon}</div> : null}
      <h3 className="text-sm font-semibold text-mist-200">{title}</h3>
      <p className="max-w-sm text-sm text-mist-400">{body}</p>
      {action}
    </div>
  );
}

export function Progress({ value, tone = "violet" }: { value: number; tone?: "violet" | "cyan" }) {
  const bar = tone === "violet" ? "bg-violet-glow" : "bg-cyan-signal";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={cx("h-full rounded-full transition-[width] duration-300", bar)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel animate-rise w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button className="btn-quiet px-2 py-1" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex justify-end gap-2 border-t border-white/8 px-5 py-3">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cx("flex cursor-pointer items-start gap-3", disabled && "opacity-60")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors",
          checked
            ? "border-violet-glow/50 bg-violet-glow/70"
            : "border-white/15 bg-white/10",
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all",
            checked ? "left-[18px]" : "left-0.5",
          )}
        />
      </button>
      <span>
        <span className="block text-sm text-mist-100">{label}</span>
        {description ? (
          <span className="block text-xs leading-relaxed text-mist-400">{description}</span>
        ) : null}
      </span>
    </label>
  );
}

export function StatusDot({ live }: { live: boolean }) {
  return (
    <span
      className={cx(
        "inline-block h-1.5 w-1.5 rounded-full",
        live ? "bg-lime-signal animate-pulse-dot" : "bg-mist-500",
      )}
    />
  );
}

export function CheckLine({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-mist-300">
      <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-lime-signal" />
      <span>{children}</span>
    </li>
  );
}
