"use client";

import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect } from "react";

/** Живой фон с параллаксом: пятна света сдвигаются за курсором с разной глубиной. */
export function Aurora() {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 40, damping: 20 });
  const sy = useSpring(my, { stiffness: 40, damping: 20 });

  const x1 = useTransform(sx, (v) => v * 40);
  const y1 = useTransform(sy, (v) => v * 40);
  const x2 = useTransform(sx, (v) => v * -60);
  const y2 = useTransform(sy, (v) => v * -30);
  const x3 = useTransform(sx, (v) => v * 25);
  const y3 = useTransform(sy, (v) => v * -50);

  useEffect(() => {
    if (reduce) return;
    const onMove = (e: PointerEvent) => {
      mx.set(e.clientX / window.innerWidth - 0.5);
      my.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [mx, my, reduce]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <motion.div
        style={{ x: x1, y: y1 }}
        className="absolute -left-[10%] -top-[15%] size-[55vmax]"
      >
        <div className="aurora-blob inset-0 bg-(--blob-1)" />
      </motion.div>
      <motion.div
        style={{ x: x2, y: y2 }}
        className="absolute -right-[15%] top-[10%] size-[45vmax]"
      >
        <div className="aurora-blob inset-0 bg-(--blob-2) [animation-delay:-7s]" />
      </motion.div>
      <motion.div
        style={{ x: x3, y: y3 }}
        className="absolute bottom-[-25%] left-[20%] size-[50vmax]"
      >
        <div className="aurora-blob inset-0 bg-(--blob-3) [animation-delay:-14s]" />
      </motion.div>
      <div className="grid-overlay absolute inset-0" />
    </div>
  );
}
