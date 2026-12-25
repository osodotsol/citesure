"use client";

import { useEffect, useRef } from "react";
import styles from "./hero-backdrop.module.css";

const STILL = "(prefers-reduced-motion: reduce), (hover: none)";

/** Decoration for the landing hero. Its parent must be positioned and isolated; the text in front has a solid background. */
export function HeroBackdrop() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spotlight = ref.current;
    const area = spotlight?.parentElement;
    if (!spotlight || !area) return;
    const still = window.matchMedia(STILL);
    let frame = 0;
    let x = 0;
    let y = 0;
    const draw = () => {
      frame = 0;
      const box = area.getBoundingClientRect();
      spotlight.style.setProperty("--spot-x", `${x - box.left}px`);
      spotlight.style.setProperty("--spot-y", `${y - box.top}px`);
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
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", hide);
    still.addEventListener("change", hide);
    return () => {
      hide();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", hide);
      still.removeEventListener("change", hide);
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" data-testid="hero-grid" className={styles.grid} />
      <div ref={ref} aria-hidden="true" data-testid="hero-spotlight" className={styles.spotlight} />
    </>
  );
}
