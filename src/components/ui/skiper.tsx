import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sparkles, Layers } from 'lucide-react';

/**
 * Skiper UI — Spring-Animated Segmented Tabs (layoutId sliding indicator)
 * Inspired by skiper-ui.com expandable & animated tab bars.
 */
export interface SkiperTabOption<T extends string> {
  id: T;
  label: string;
}

interface SkiperSegmentedTabsProps<T extends string> {
  options: SkiperTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function SkiperSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  size = 'md',
  className = '',
}: SkiperSegmentedTabsProps<T>) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className={`inline-flex items-center bg-black/[0.045] p-1 rounded-xl border border-black/[0.05] gap-0.5 flex-wrap ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const isActive = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.id)}
            className={`relative whitespace-nowrap shrink-0 rounded-lg font-semibold transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/20 ${
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
            } ${isActive ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-900'}`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }
                }
                className="absolute inset-0 rounded-lg bg-white border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Skiper UI — Spotlight Hover Card (inspired by @skiper-ui/skiper90)
 * Single-elevation flat card with subtle pointer-tracking radial sheen and crisp hairline border.
 */
interface SkiperSpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'neutral' | 'amber' | 'rose' | 'emerald';
  interactive?: boolean;
  children: React.ReactNode;
}

export const SkiperSpotlightCard: React.FC<SkiperSpotlightCardProps> = ({
  tone = 'neutral',
  interactive = true,
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [spotlight, setSpotlight] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const toneClasses = {
    neutral: 'bg-white border-black/[0.08] hover:border-black/[0.18]',
    amber: 'bg-amber-50/45 border-amber-200/90 hover:border-amber-300',
    rose: 'bg-rose-50/45 border-rose-200/90 hover:border-rose-300',
    emerald: 'bg-emerald-50/35 border-emerald-200/80 hover:border-emerald-300',
  }[tone];

  const glowColor = {
    neutral: 'rgba(20, 20, 22, 0.045)',
    amber: 'rgba(217, 119, 6, 0.08)',
    rose: 'rgba(225, 29, 72, 0.075)',
    emerald: 'rgba(5, 150, 105, 0.075)',
  }[tone];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setSpotlight({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
  };

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={interactive ? handleMouseMove : undefined}
      onMouseLeave={interactive ? () => setSpotlight((prev) => ({ ...prev, visible: false })) : undefined}
      className={`relative overflow-hidden border rounded-2xl transition-[border-color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        interactive ? 'hover:-translate-y-[1px] active:translate-y-0' : ''
      } ${toneClasses} ${className}`}
      {...rest}
    >
      {interactive && !prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: spotlight.visible ? 1 : 0,
            background: `radial-gradient(240px circle at ${spotlight.x}px ${spotlight.y}px, ${glowColor}, transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full flex flex-col justify-between">{children}</div>
    </div>
  );
};

/**
 * Skiper UI — Spring Animated Popover Container
 * Used for dropdown menus, command panels, and notification sheets.
 */
interface SkiperSpringPopoverProps {
  isOpen: boolean;
  className?: string;
  children: React.ReactNode;
}

export const SkiperSpringPopover: React.FC<SkiperSpringPopoverProps> = ({
  isOpen,
  className = '',
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.08 }
              : { type: 'spring', stiffness: 520, damping: 34, mass: 0.65 }
          }
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Skiper UI — Subtle Rolling Label Micro-Interaction
 * Smoothly rolls button text upward on hover without shifting layout width.
 */
interface SkiperTextRollProps {
  children: string;
  className?: string;
}

export const SkiperTextRoll: React.FC<SkiperTextRollProps> = ({ children, className = '' }) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <span className={className}>{children}</span>;
  }

  return (
    <span className={`relative inline-flex overflow-hidden leading-tight ${className}`}>
      <span className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-0 inline-block translate-y-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0"
      >
        {children}
      </span>
    </span>
  );
};

/**
 * Skiper UI — Animated Tabular Metric Value
 */
interface SkiperMetricValueProps {
  value: React.ReactNode;
  className?: string;
}

export const SkiperMetricValue: React.FC<SkiperMetricValueProps> = ({ value, className = '' }) => {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      key={String(value)}
      initial={prefersReducedMotion ? false : { opacity: 0.65, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`tabular-nums ${className}`}
    >
      {value}
    </motion.div>
  );
};

/**
 * Skiper UI — View Transition Surface Toggle (inspired by @skiper-ui/skiper26)
 * Smooth circular View Transition ripple toggling between Skiper Studio Warm Paper
 * and Skiper Pure Crisp Slate without causing split-brain contrast in child modules.
 */
export type SkiperSurfacePreset = 'studio' | 'crisp';

interface SkiperSurfaceToggleProps {
  labelStudio?: string;
  labelCrisp?: string;
}

export const SkiperSurfaceToggle: React.FC<SkiperSurfaceToggleProps> = ({
  labelStudio = 'Skiper Studio',
  labelCrisp = 'Skiper Crisp',
}) => {
  const [surface, setSurface] = useState<SkiperSurfacePreset>(() => {
    try {
      const saved = localStorage.getItem('sas4erp_skiper_surface');
      const initial: SkiperSurfacePreset = saved === 'crisp' ? 'crisp' : 'studio';
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-skiper-surface', initial);
      }
      return initial;
    } catch {
      return 'studio';
    }
  });

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: SkiperSurfacePreset = surface === 'studio' ? 'crisp' : 'studio';

    const applySurface = () => {
      setSurface(next);
      document.documentElement.setAttribute('data-skiper-surface', next);
      try {
        localStorage.setItem('sas4erp_skiper_surface', next);
      } catch {}
    };

    // Signature Skiper UI circular View Transition reveal
    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (docWithVT.startViewTransition && !prefersReduced) {
      const x = e.clientX;
      const y = e.clientY;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );
      const transition = docWithVT.startViewTransition(() => {
        applySurface();
      });
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {});
    } else {
      applySurface();
    }
  };

  const isStudio = surface === 'studio';

  return (
    <button
      type="button"
      onClick={handleToggle}
      id="skiper-surface-toggle-btn"
      title={isStudio ? labelStudio : labelCrisp}
      aria-label={isStudio ? labelStudio : labelCrisp}
      className="h-9 px-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-neutral-50 text-neutral-700 border border-black/[0.08] transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97]"
    >
      <motion.span
        key={surface}
        initial={{ rotate: -20, opacity: 0 }}
        animate={{ rotate: 0, opacity: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="inline-flex items-center justify-center"
      >
        {isStudio ? (
          <Layers className="w-3.5 h-3.5 text-neutral-800" />
        ) : (
          <Sparkles className="w-3.5 h-3.5 text-neutral-600" />
        )}
      </motion.span>
      <span className="hidden xl:inline text-[11px] font-medium text-neutral-700">
        {isStudio ? labelStudio : labelCrisp}
      </span>
    </button>
  );
};
