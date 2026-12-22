import { useEffect } from "react";

const GAP = 16;

/**
 * Keeps the card next to a long list in view while the page scrolls, without a scroll of its own. A card
 * that fits the window stays at its top (the CSS does it). A taller one moves with the page until its end
 * shows, stays there, and moves back when the reader goes up. `key` changes with the card's subject: a new
 * one starts from its top. The CSS says when the two are side by side (`--follows-page`).
 */
export function useFollowingCard(colsRef, key) {
  useEffect(() => {
    let card = null;
    let mode = "top";
    let last = window.scrollY;
    const place = (next, position = "", top = "") => {
      mode = next;
      card.style.position = position;
      card.style.top = top;
    };
    const update = () => {
      // An open dialog holds the page at scroll 0; it puts it back on closing.
      if (document.body.classList.contains("drawer-open")) return;
      const down = window.scrollY > last;
      const moved = window.scrollY !== last;
      last = window.scrollY;
      const cols = colsRef.current;
      const found = cols?.querySelector(":scope > .detail") || null;
      if (found !== card) {
        card = found;
        mode = "top";
      }
      if (!card) return;
      const lowest = window.innerHeight - GAP - card.offsetHeight;
      const follows = getComputedStyle(card).getPropertyValue("--follows-page").trim() === "1";
      if (!follows || lowest >= GAP) {
        if (mode !== "top") place("top");
        return;
      }
      if (mode === "bottom" && !(moved && !down)) {
        place("bottom", "sticky", `${lowest}px`);
        return;
      }
      const { top } = card.getBoundingClientRect();
      const start = cols.getBoundingClientRect().top + (parseFloat(getComputedStyle(cols).paddingTop) || 0);
      if (mode === "free") {
        // Whatever moved it (the page, a dialog closing), it never leaves the window, nor hangs below a list
        // that got shorter.
        const room = Math.max(0, cols.getBoundingClientRect().bottom - start - card.offsetHeight);
        if (top - start > room + 1) place("free", "relative", `${room}px`);
        else if (top >= GAP) place("top");
        else if (top <= lowest) place("bottom", "sticky", `${lowest}px`);
      } else if (moved && down === (mode === "top")) {
        // Leaves the edge it was held by: from where it is now, it moves with the page.
        place("free", "relative", `${Math.max(0, top - start)}px`);
      }
    };
    update();
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    if (card) sizes?.observe(card);
    if (colsRef.current) sizes?.observe(colsRef.current);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      sizes?.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      if (card) place("top");
    };
  }, [colsRef, key]);
}
