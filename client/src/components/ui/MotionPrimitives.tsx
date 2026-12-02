import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

// A gentler ease keeps the start and finish of UI movement calm without lowering frame rate.
export const SCAPE_EASE = [0.33, 0.08, 0.2, 1] as const;

const hasIntersectionObserver = typeof IntersectionObserver !== 'undefined';

interface MaskedHeadingProps {
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  delay?: number;
}

export const MaskedHeading: React.FC<MaskedHeadingProps> = ({
  children,
  className = '',
  as = 'h1',
  delay = 0,
}) => {
  const shouldReduce = useReducedMotion();
  const Heading = as;

  if (shouldReduce) return <Heading className={className}>{children}</Heading>;

  return (
    <span className="block overflow-hidden pb-[0.08em]">
      <motion.span
        className="block"
        initial={{ y: '105%', opacity: 0 }}
        animate={{ y: '0%', opacity: 1 }}
        transition={{ duration: 0.8, delay, ease: SCAPE_EASE }}
      >
        <Heading className={className}>{children}</Heading>
      </motion.span>
    </span>
  );
};

// Existing pages use this name; keep it as a compatible alias during the shell rebuild.
export const RevealHeading = MaskedHeading;

interface SpecularCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export const SpecularCard: React.FC<SpecularCardProps> = ({
  children,
  className = '',
  onPointerMove,
  onPointerLeave,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const pointerRef = useRef({ x: -999, y: -999 });

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') {
      const bounds = cardRef.current?.getBoundingClientRect();
      if (bounds) {
        pointerRef.current.x = event.clientX - bounds.left;
        pointerRef.current.y = event.clientY - bounds.top;
        if (rafRef.current === null) {
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            const card = cardRef.current;
            if (!card) return;
            card.style.setProperty('--mx', `${pointerRef.current.x}px`);
            card.style.setProperty('--my', `${pointerRef.current.y}px`);
          });
        }
      }
    }
    onPointerMove?.(event);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    cardRef.current?.style.setProperty('--mx', '-999px');
    cardRef.current?.style.setProperty('--my', '-999px');
    onPointerLeave?.(event);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`specular-card rounded-[1.35rem] border border-border ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

// Existing feature pages still import SpotlightCard.
export const SpotlightCard = SpecularCard;

export const StaggerGrid: React.FC<HTMLMotionProps<'div'>> = ({
  children,
  className = '',
  ...rest
}) => {
  const shouldReduce = useReducedMotion();
  const disableMotion = shouldReduce || !hasIntersectionObserver;

  return (
    <motion.div
      initial={disableMotion ? false : 'hidden'}
      animate={disableMotion ? 'visible' : undefined}
      whileInView={disableMotion ? undefined : 'visible'}
      viewport={disableMotion ? undefined : { once: true, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: disableMotion ? 0 : 0.055 } },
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
      variants={disableMotion ? undefined : {
        hidden: { opacity: 0, y: 14 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.62, ease: SCAPE_EASE } },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  durationMs = 650,
}) => {
  const shouldReduce = useReducedMotion();
  const isStatic = Boolean(shouldReduce) || !hasIntersectionObserver;
  const valueRef = useRef<HTMLSpanElement>(null);
  const previousValue = useRef(isStatic ? value : 0);
  const initialDisplay = useRef(isStatic ? value : 0);

  useEffect(() => {
    const format = (current: number) => Number.isFinite(current)
      ? `${prefix}${current.toFixed(decimals)}${suffix}`
      : `${prefix}${String(current)}${suffix}`;
    const writeValue = (current: number) => {
      if (valueRef.current) valueRef.current.textContent = format(current);
    };

    if (isStatic || !Number.isFinite(value)) {
      writeValue(value);
      previousValue.current = value;
      return;
    }

    const startValue = Number.isFinite(previousValue.current) ? previousValue.current : 0;
    const startedAt = performance.now();
    const duration = Math.max(1, durationMs);
    let frame = 0;

    const update = (time: number) => {
      const progress = Math.min(1, (time - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3.2);
      const current = startValue + (value - startValue) * eased;
      writeValue(progress === 1 ? value : current);
      previousValue.current = current;
      if (progress < 1) {
        frame = requestAnimationFrame(update);
      } else {
        previousValue.current = value;
      }
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [decimals, durationMs, isStatic, prefix, suffix, value]);

  const initialText = Number.isFinite(initialDisplay.current)
    ? `${prefix}${initialDisplay.current.toFixed(decimals)}${suffix}`
    : `${prefix}${String(initialDisplay.current)}${suffix}`;
  return <span ref={valueRef} className="tabular-nums">{initialText}</span>;
};
