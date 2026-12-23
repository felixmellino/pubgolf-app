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
import { rosterImage } from "@/lib/roster";
import { teamHex } from "@/lib/teams";
import { CheckIcon, CloseIcon, CopyIcon, MinusIcon, PlusIcon } from "./icons";

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dark";

const buttonStyles: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink font-semibold active:brightness-95 disabled:opacity-40",
  dark: "bg-text text-white font-semibold active:bg-black disabled:opacity-40",
  secondary: "bg-surface text-text border border-line font-medium active:bg-surface-2 disabled:opacity-40",
  ghost: "text-muted font-medium active:text-text active:bg-surface-2 disabled:opacity-40",
  danger: "bg-hot-soft text-danger font-semibold active:brightness-95 disabled:opacity-40",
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
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] transition-[transform,filter,background-color] duration-150 active:scale-[0.98] select-none",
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
        "inline-flex size-12 shrink-0 items-center justify-center rounded-full text-muted transition-colors active:bg-surface-2 active:text-text disabled:opacity-30",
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
  return (
    <div className={cx("rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-card)]", className)}>{children}</div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3 first:mt-0">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function PageTitle({ eyebrow, children }: { eyebrow?: ReactNode; children: ReactNode }) {
  return (
    <header className="mb-6">
      {eyebrow && <p className="mb-1 text-[13px] font-medium text-muted">{eyebrow}</p>}
      <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight">{children}</h1>
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Form fields
// ---------------------------------------------------------------------------

const fieldClass =
  "w-full rounded-2xl border border-line bg-surface px-4 py-3 text-text placeholder:text-faint outline-none transition-colors focus:border-text";

export function Field({
  label,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-muted">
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
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-muted">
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
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-line/60 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative min-h-12 flex-auto rounded-full px-1.5 text-[13px] font-semibold transition-colors",
            value === o.value ? "text-text" : "text-muted",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${label}`}
              className="absolute inset-0 rounded-full bg-surface shadow-[0_1px_3px_rgb(15_19_17/0.12)]"
              transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Identity: avatars (photo if configured, else initials on the team color)
// ---------------------------------------------------------------------------

/** Player name (lowercase) → photo URL. Filled by the event provider from the snapshot. */
export const PhotoContext = createContext<Map<string, string>>(new Map());

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({
  name,
  color,
  size = 40,
  ring,
}: {
  name: string;
  /** Team color key; without a team the avatar is neutral. */
  color?: string | null;
  size?: number;
  /** Highlight ring, e.g. for "me". */
  ring?: boolean;
}) {
  const photos = useContext(PhotoContext);
  const image = photos.get(name.trim().toLowerCase()) ?? rosterImage(name);
  const bg = color ? teamHex(color) : "#d9dcd6";
  return (
    <span
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-bold",
        ring && "ring-[3px] ring-accent ring-offset-2 ring-offset-surface",
      )}
      style={{ width: size, height: size, fontSize: size * 0.38, background: bg, color: color ? "#fff" : "#3b413d" }}
      aria-hidden="true"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static avatars, no optimization needed
        <img src={image} alt="" className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/** Team badge: colored dot + name (color never carries meaning alone). */
export function TeamTag({ name, color, className }: { name: string; color?: string | null; className?: string }) {
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted", className)}>
      <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: teamHex(color) }} />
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
        aria-label={`${label}: less`}
        disabled={value === null}
        onClick={() => onChange(value === null || value <= min ? null : value - 1)}
        className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-text transition-transform active:scale-95 active:bg-line disabled:opacity-30"
      >
        <MinusIcon size={20} />
      </button>
      <span
        className={cx(
          "tabular w-10 text-center font-semibold",
          value === 0 ? "text-sm" : "text-[22px]",
          !value ? "text-faint" : "text-text",
          pending && "opacity-70",
        )}
        aria-live="polite"
      >
        {value === 0 ? "Out" : (value ?? "–")}
      </span>
      <button
        type="button"
        aria-label={`${label}: more`}
        disabled={value !== null && value >= max}
        onClick={() => onChange(value === null ? min : Math.min(max, value + 1))}
        className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-ink transition-transform active:scale-95 active:brightness-95 disabled:opacity-30"
      >
        <PlusIcon size={20} />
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
            className="absolute inset-0 bg-text/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-surface px-5 pt-3 shadow-2xl"
            style={{ paddingBottom: "calc(1.5rem + var(--safe-bottom))" }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", duration: 0.4, bounce: 0.1 }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
              <IconButton label="Close" onClick={onClose} className="-mr-3">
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

export function CopyButton({
  value,
  label = "Copy",
  variant = "secondary",
  block,
}: {
  value: string;
  label?: string;
  variant?: ButtonVariant;
  block?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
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
      {copied ? "Copied" : label}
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
                "max-w-sm rounded-full px-5 py-3 text-sm font-semibold shadow-xl",
                t.tone === "error" ? "bg-danger text-white" : "bg-text text-white",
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
