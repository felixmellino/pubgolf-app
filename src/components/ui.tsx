"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { CheckIcon, CloseIcon, CopyIcon, MinusIcon, PlusIcon } from "./icons";

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink font-semibold active:brightness-90 disabled:opacity-40",
  secondary: "bg-surface-2 text-text border border-line active:bg-line disabled:opacity-40",
  ghost: "text-muted active:text-text active:bg-surface-2 disabled:opacity-40",
  danger: "bg-surface-2 text-danger border border-line active:bg-line disabled:opacity-40",
};

export function Button({
  variant = "secondary",
  className,
  block,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-[15px] transition-[transform,filter,background-color] duration-150 active:scale-[0.98] select-none",
        buttonStyles[variant],
        block && "w-full",
        className,
      )}
      {...rest}
    />
  );
}

export function IconButton({
  label,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-muted transition-colors active:bg-surface-2 active:text-text disabled:opacity-30",
        className,
      )}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-[var(--radius-card)] border border-line bg-surface", className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3 first:mt-0">
      <h2 className="font-display text-[13px] font-medium uppercase tracking-[0.14em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function PageTitle({ eyebrow, children }: { eyebrow?: ReactNode; children: ReactNode }) {
  return (
    <header className="mb-6">
      {eyebrow && <p className="mb-1 text-[13px] text-muted">{eyebrow}</p>}
      <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight">{children}</h1>
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

// ---------------------------------------------------------------------------
// Form fields
// ---------------------------------------------------------------------------

const fieldClass =
  "w-full rounded-xl border border-line bg-surface-2 px-4 py-3 text-text placeholder:text-faint outline-none transition-colors focus:border-accent/60";

export function Field({
  label,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-muted">
        {label}
      </label>
      <input id={id} className={cx(fieldClass, "min-h-12")} {...rest} />
      {hint && <p className="mt-1.5 text-xs text-faint">{hint}</p>}
    </div>
  );
}

export function TextArea({
  label,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-muted">
        {label}
      </label>
      <textarea id={id} className={cx(fieldClass, "min-h-28 leading-relaxed")} {...rest} />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-line bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative min-h-10 flex-1 rounded-lg px-3 text-sm transition-colors",
            value === o.value ? "text-text" : "text-muted",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${label}`}
              className="absolute inset-0 rounded-lg bg-surface-2 ring-1 ring-line-strong"
              transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-[15px]">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
      <span className={cx("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-line-strong")}>
        <span
          className={cx(
            "absolute top-1 size-5 rounded-full bg-text transition-transform duration-200",
            checked ? "translate-x-6 bg-accent-ink" : "translate-x-1",
          )}
        />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Identity: avatars & team tags (teams differ by initials, never by color)
// ---------------------------------------------------------------------------

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, emoji, size = 40, highlight }: { name: string; emoji?: string; size?: number; highlight?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full border font-display font-medium",
        highlight ? "border-accent/60 bg-accent-soft text-accent" : "border-line bg-surface-2 text-muted",
      )}
      style={{ width: size, height: size, fontSize: emoji ? size * 0.5 : size * 0.36 }}
      aria-hidden="true"
    >
      {emoji || initials(name)}
    </span>
  );
}

export function TeamTag({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs text-muted", className)}>
      <span className="inline-block size-1.5 rounded-full bg-faint" />
      <span className="font-mono tracking-wide">{initials(name)}</span>
      <span className="truncate">{name}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Stepper: big, thumb-friendly +/- control
// ---------------------------------------------------------------------------

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 20,
  label,
  pending,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  label: string;
  pending?: boolean;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`${label}: weniger`}
        disabled={value === null}
        onClick={() => onChange(value === null || value <= min ? null : value - 1)}
        className="flex size-14 items-center justify-center rounded-2xl border border-line bg-surface-2 text-text transition-transform active:scale-95 active:bg-line disabled:opacity-30"
      >
        <MinusIcon size={24} />
      </button>
      <span
        className={cx(
          "tabular w-12 text-center text-[28px] font-semibold",
          value === null ? "text-faint" : "text-text",
          pending && "opacity-70",
        )}
        aria-live="polite"
      >
        {value ?? "–"}
      </span>
      <button
        type="button"
        aria-label={`${label}: mehr`}
        disabled={value !== null && value >= max}
        onClick={() => onChange(value === null ? min : Math.min(max, value + 1))}
        className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-ink transition-transform active:scale-95 active:brightness-90 disabled:opacity-30"
      >
        <PlusIcon size={24} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet
// ---------------------------------------------------------------------------

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-b-0 border-line bg-surface px-5 pt-3"
            style={{ paddingBottom: "calc(1.5rem + var(--safe-bottom))" }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", duration: 0.4, bounce: 0.1 }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{title}</h2>
              <IconButton label="Schließen" onClick={onClose} className="-mr-3">
                <CloseIcon />
              </IconButton>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Copy button & toasts
// ---------------------------------------------------------------------------

export function CopyButton({ value, label = "Kopieren", variant = "secondary", block }: { value: string; label?: string; variant?: ButtonVariant; block?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <Button
      variant={variant}
      block={block}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          // Fallback for browsers without async clipboard permission.
          const ta = document.createElement("textarea");
          ta.value = value;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
      {copied ? "Kopiert" : label}
    </Button>
  );
}

interface Toast {
  id: number;
  message: string;
  tone: "info" | "error";
}

const ToastCtx = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const push = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
        style={{ bottom: "calc(5.5rem + var(--safe-bottom))" }}
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6 }}
              className={cx(
                "max-w-sm rounded-xl border bg-surface-2 px-4 py-3 text-sm shadow-2xl shadow-black/50",
                t.tone === "error" ? "border-danger/40 text-danger" : "border-line text-text",
              )}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
