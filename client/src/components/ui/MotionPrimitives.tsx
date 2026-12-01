import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

export const SCAPE_EASE = [0.22, 1, 0.36, 1] as const;

const hasIntersectionObserver = typeof IntersectionObserver !== 'undefined';

/**
 * Masked text line-up reveal for primary page headings.
 */
export const RevealHeading: React.FC<{
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  delay?: number;
}> = ({ children, className = '', as = 'h1', delay = 0 }) => {
  const shouldReduce = useReducedMotion();
  const Tag = as;

  if (shouldReduce) {
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <span className="block overflow-hidden">
      <motion.span
        className="block"
        initial={{ y: '100%', opacity: 0 }}
        animate={{ y: '0%', opacity: 1 }}
        transition={{ duration: 0.55, delay, ease: SCAPE_EASE }}
      >
        <Tag className={className}>{children}</Tag>
      </motion.span>
    </span>
  );
};

/**
 * Tactile card surface with zero-re-render CSS variable specular border glow via rAF.
 */
interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  onPointerMove,
  onPointerLeave,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const coordsRef = useRef({ x: -999, y: -999 });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (rect) {
      coordsRef.current.x = e.clientX - rect.left;
      coordsRef.current.y = e.clientY - rect.top;
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (cardRef.current) {
            cardRef.current.style.setProperty('--mx', `${coordsRef.current.x}px`);
            cardRef.current.style.setProperty('--my', `${coordsRef.current.y}px`);
          }
        });
      }
    }
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cardRef.current) {
      cardRef.current.style.setProperty('--mx', '-999px');
      cardRef.current.style.setProperty('--my', '-999px');
    }
    onPointerLeave?.(e);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`specular-card rounded-2xl border border-border transition-colors duration-200 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

/**
 * Staggered viewport-triggered motion container & item.
 */
export const StaggerGrid: React.FC<HTMLMotionProps<'div'>> = ({
  children,
  className = '',
  ...rest
}) => {
  const shouldReduce = useReducedMotion();
  const disableViewport = shouldReduce || !hasIntersectionObserver;

  return (
    <motion.div
      initial={disableViewport ? false : 'hidden'}
      animate={disableViewport ? 'visible' : undefined}
      whileInView={disableViewport ? undefined : 'visible'}
      viewport={disableViewport ? undefined : { once: true, amount: 0.1 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: disableViewport ? 0 : 0.055,
          },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<HTMLMotionProps<'div'>> = ({
  children,
  className = '',
  ...rest
}) => {
  const shouldReduce = useReducedMotion();
  const disableMotion = shouldReduce || !hasIntersectionObserver;

  return (
    <motion.div
      variants={
        disableMotion
          ? undefined
          : {
              hidden: { opacity: 0, y: 16 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.5, ease: SCAPE_EASE },
              },
            }
      }
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

/**
 * Smooth 60fps tabular-nums count-up for numeric KPI values.
 */
export const AnimatedNumber: React.FC<{
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
}> = ({ value, decimals = 0, prefix = '', suffix = '', durationMs = 650 }) => {
  const shouldReduce = useReducedMotion();
  const disableAnimation = Boolean(shouldReduce) || !hasIntersectionObserver;
  const [display, setDisplay] = useState<number>(() => (disableAnimation ? value : 0));
  const prevValueRef = useRef<number>(disableAnimation ? value : 0);

  useEffect(() => {
    if (disableAnimation || !Number.isFinite(value)) {
      setDisplay(value);
      prevValueRef.current = value;
      return;
    }

    const startValue = prevValueRef.current;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(step);
        return;
      }
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3.2);
      setDisplay(startValue + (value - startValue) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(value);
        prevValueRef.current = value;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, disableAnimation]);

  const formatted = Number.isFinite(display)
    ? display.toFixed(decimals)
    : String(value);

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
