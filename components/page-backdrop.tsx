"use client";

import { useEffect, useRef } from "react";
import styles from "./page-backdrop.module.css";

const STILL = "(prefers-reduced-motion: reduce), (hover: none)";

/** Decoration behind the whole landing page. globals.css makes the header and footer see-through while it is there. */
export function PageBackdrop() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spotlight = ref.current;
    if (!spotlight) return;
    const root = document.documentElement;
    const still = window.matchMedia(STILL);
    let frame = 0;
    let x = 0;
    let y = 0;
    const draw = () => {
      frame = 0;
      spotlight.style.setProperty("--spot-x", `${x}px`);
      spotlight.style.setProperty("--spot-y", `${y}px`);
      spotlight.dataset.active = "true";
    };
    const hide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete spotlight.dataset.active;
    };
    const move = (event: PointerEvent) => {
      if (still.matches || event.pointerType === "touch") return;
      x = event.clientX;
      y = event.clientY;
      frame ||= requestAnimationFrame(draw);
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", hide);
    still.addEventListener("change", hide);
    return () => {
      hide();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", hide);
      still.removeEventListener("change", hide);
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" data-page-backdrop data-testid="dot-grid" className={styles.grid} />
      <div ref={ref} aria-hidden="true" data-testid="spotlight" className={styles.spotlight} />
    </>
  );
}
