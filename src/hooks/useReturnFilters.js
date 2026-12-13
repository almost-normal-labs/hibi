import { useLayoutEffect, useState } from "react";
import { readAppHistoryState } from "../navigation/appHistory";

// Keep searches out of URLs and persisted browser history. The manager owns this
// cache so changing workspace or signing out also drops the remembered filters.
function pageKey() {
  const meta = readAppHistoryState(window.history.state);
  return meta && meta.page + ":" + (meta.entry - meta.overlays.length);
}

export function useReturnFilters(cache, reason) {
  const [initial] = useState(() => (reason === "popstate" ? cache?.get(pageKey()) : undefined));
  useLayoutEffect(() => {
    if (!initial?.top) return;
    const frame = requestAnimationFrame(() => window.scrollTo({ top: initial.top, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [initial]);
  return initial?.filters || {};
}

export function useRememberFilters(cache, filters) {
  useLayoutEffect(() => {
    if (!cache) return;
    const key = pageKey();
    if (!key) return;
    const entry = { filters, top: window.scrollY };
    cache.set(key, entry);
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    const remember = () => {
      entry.top = window.scrollY;
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [cache, filters]);
}
