import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const BADGE_TONES: Record<Tone, string> = {
  neutral: "bg-[var(--upk-muted)] text-[var(--upk-muted-fg)] ring-1 ring-inset ring-[var(--upk-border)]",
  brand: "bg-[var(--upk-primary)]/10 text-[var(--upk-primary-text)] ring-1 ring-inset ring-[var(--upk-primary)]/20",
  success: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
  warning: "bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30",
  danger: "bg-red-50 text-red-800 ring-1 ring-inset ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30",
  info: "bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30",
};

const DOT_TONES: Record<Tone, string> = {
  neutral: "bg-slate-400",
  brand: "bg-[var(--upk-primary)]",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-sky-500",
};

export function Badge({ children, tone = "neutral", dot = false, className }: { children: ReactNode; tone?: Tone; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", BADGE_TONES[tone], className)}>
      {dot && <span className={cx("size-1.5 rounded-full", DOT_TONES[tone])} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Card({ children, className, as: Tag = "div", ...props }: { children: ReactNode; className?: string; as?: "div" | "section" | "article" | "li" } & { id?: string; "aria-labelledby"?: string }) {
  return (
    <Tag className={cx("rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)} {...props}>
      {children}
    </Tag>
  );
}

export function SectionCard({
  id,
  title,
  description,
  actions,
  icon,
  children,
  className,
  bodyClassName,
}: {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: IconName;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const headingId = useId();
  return (
    <Card as="section" id={id} aria-labelledby={headingId} className={className}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--upk-border)] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--upk-muted)] text-[var(--upk-primary-text)]">
              <Icon name={icon} size={18} />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={headingId} className="text-base font-semibold tracking-tight text-[var(--upk-fg)]">{title}</h2>
            {description && <p className="mt-1 text-sm leading-5 text-[var(--upk-muted-fg)]">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className={cx("px-5 py-4", bodyClassName)}>{children}</div>
    </Card>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
  href,
  loading = false,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: IconName;
  tone?: Tone;
  href?: string;
  loading?: boolean;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-[var(--upk-muted-fg)]">{label}</p>
        <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", BADGE_TONES[tone])}>
          <Icon name={icon} size={19} />
        </span>
      </div>
      <p className="mt-4 text-3xl font-bold tracking-tight tabular-nums text-[var(--upk-fg)]">
        {loading ? <span className="inline-block h-8 w-16 animate-pulse rounded-md bg-[var(--upk-muted)]" /> : value}
      </p>
      {hint && <p className="mt-1 text-xs leading-5 text-[var(--upk-muted-fg)]">{hint}</p>}
    </>
  );
  if (href) {
    return (
      <a href={href} className="group rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-[var(--upk-primary)]/40 hover:shadow-[0_8px_24px_rgba(16,24,40,0.06)]">
        {content}
      </a>
    );
  }
  return <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">{content}</div>;
}

const BUTTON_VARIANTS = {
  primary: "bg-[var(--upk-primary)] text-white hover:brightness-95 focus-visible:outline-[var(--upk-primary)]",
  secondary: "border border-[var(--upk-border)] bg-[var(--upk-card)] text-[var(--upk-fg)] hover:bg-[var(--upk-muted)] focus-visible:outline-[var(--upk-primary)]",
  ghost: "text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)] focus-visible:outline-[var(--upk-primary)]",
  danger: "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:outline-red-500",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-emerald-500",
  subtle: "bg-[var(--upk-muted)] text-[var(--upk-fg)] hover:brightness-95 focus-visible:outline-[var(--upk-primary)]",
} as const;

const BUTTON_SIZES = {
  sm: "min-h-9 px-3 text-xs gap-1.5",
  md: "min-h-11 px-4 text-sm gap-2",
  lg: "min-h-12 px-5 text-sm gap-2",
  icon: "size-10 p-0",
} as const;

export function Button({
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  className,
  children,
  disabled,
  ...props
}: {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: keyof typeof BUTTON_SIZES;
  icon?: IconName;
  loading?: boolean;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={props.type ?? "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex items-center justify-center rounded-xl font-semibold transition active:scale-95 motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === "sm" ? 15 : 17} /> : null}
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  variant = "secondary",
  size = "md",
  icon,
  children,
  className,
  ...props
}: {
  href: string;
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: keyof typeof BUTTON_SIZES;
  icon?: IconName;
  children?: ReactNode;
  className?: string;
  target?: string;
  rel?: string;
  "aria-label"?: string;
}) {
  return (
    <a
      href={href}
      className={cx(
        "inline-flex items-center justify-center rounded-xl font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      {children}
    </a>
  );
}

export function Alert({ tone = "info", title, children, className }: { tone?: Tone; title?: string; children: ReactNode; className?: string }) {
  const icon: IconName = tone === "success" ? "check" : tone === "danger" || tone === "warning" ? "alert" : tone === "info" ? "info" : "info";
  const role = tone === "danger" ? "alert" : "status";
  return (
    <div role={role} className={cx("flex items-start gap-3 rounded-xl px-4 py-3 text-sm", BADGE_TONES[tone], className)}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={cx(title && "mt-0.5", "leading-5 break-words")}>{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon = "inbox", title, description, action }: { icon?: IconName; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--upk-border)] bg-[var(--upk-muted)]/40 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-[var(--upk-card)] text-[var(--upk-muted-fg)] shadow-sm">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-3 text-sm font-semibold text-[var(--upk-fg)]">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm leading-6 text-[var(--upk-muted-fg)]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-5 py-10 text-sm text-[var(--upk-muted-fg)]">
      <span className="size-4 animate-spin rounded-full border-2 border-[var(--upk-primary)] border-t-transparent" aria-hidden="true" />
      <span role="status">{label}</span>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--upk-primary-text)]">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--upk-fg)] sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--upk-muted-fg)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Field({ label, hint, required, children, className }: { label: string; hint?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx("grid gap-1.5 text-sm font-medium text-[var(--upk-fg)]", className)}>
      <span>
        {label}
        {required && <span className="text-[var(--upk-primary-text)]" aria-hidden="true"> *</span>}
      </span>
      {children}
      {hint && <span className="text-xs font-normal text-[var(--upk-muted-fg)]">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm text-[var(--upk-fg)] outline-none transition placeholder:text-[var(--upk-muted-fg)] focus:border-[var(--upk-primary)] focus:ring-2 focus:ring-[var(--upk-primary)]/20";

export function ProgressBar({ value, max = 100, tone = "brand", label }: { value: number; max?: number; tone?: Tone; label?: string }) {
  const ratio = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-[var(--upk-muted)]"
    >
      <div className={cx("h-full rounded-full transition-[width] duration-500", DOT_TONES[tone])} style={{ width: `${ratio}%` }} />
    </div>
  );
}

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("-mx-5 overflow-x-auto px-5", className)}>
      <table className="w-full min-w-[36rem] border-collapse text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, align = "start", className }: { children?: ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return (
    <th scope="col" className={cx("border-b border-[var(--upk-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--upk-muted-fg)]", align === "end" ? "text-end" : align === "center" ? "text-center" : "text-start", className)}>
      {children}
    </th>
  );
}

export function Td({ children, align = "start", className }: { children?: ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return <td className={cx("border-b border-[var(--upk-border)] px-3 py-3 align-top text-[var(--upk-fg)]", align === "end" ? "text-end" : align === "center" ? "text-center" : "text-start", className)}>{children}</td>;
}

export function ActivityFeed({ items, empty }: { items: Array<{ id: string; title: ReactNode; meta?: ReactNode; body?: ReactNode }>; empty: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-[var(--upk-muted-fg)]">{empty}</p>;
  return (
    <ol className="divide-y divide-[var(--upk-border)]">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3 py-3">
          <span className="mt-1 size-2 shrink-0 rounded-full bg-[var(--upk-primary)]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--upk-fg)]">{item.title}</p>
            {item.meta && <p className="mt-0.5 text-xs text-[var(--upk-muted-fg)]">{item.meta}</p>}
            {item.body && <p className="mt-1 break-words text-sm text-[var(--upk-muted-fg)]">{item.body}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  tone = "brand",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  tone?: Tone;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-xl outline-none"
      >
        <div className="flex items-start gap-3">
          <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", BADGE_TONES[tone])}>
            <Icon name={tone === "danger" ? "alert" : "info"} size={19} />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-[var(--upk-fg)]">{title}</h2>
            {description && <p className="mt-1 text-sm leading-6 text-[var(--upk-muted-fg)]">{description}</p>}
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>
      </div>
    </div>
  );
}

export function MetricRow({ label, value, icon }: { label: string; value: ReactNode; icon?: IconName }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--upk-border)] py-2.5 text-sm last:border-0">
      <span className="flex items-center gap-2 text-[var(--upk-muted-fg)]">
        {icon && <Icon name={icon} size={16} />}
        {label}
      </span>
      <span className="font-semibold tabular-nums text-[var(--upk-fg)]">{value}</span>
    </div>
  );
}
