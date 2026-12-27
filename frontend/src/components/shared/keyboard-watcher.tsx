"use client";

import { useEffect } from "react";

const NO_KEYBOARD = new Set(["checkbox", "radio", "button", "submit", "reset", "file", "range", "color", "date", "time", "datetime-local", "month", "week"]);

function opensKeyboard(el: EventTarget | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) return !el.readOnly && !NO_KEYBOARD.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * Comportamento padrão de app com teclado virtual no celular:
 * - marca <html data-kb> enquanto um campo de texto está em foco (barras fixas se escondem via CSS);
 * - expõe a área visível (--vvh) e a altura do teclado (--kb-inset) para as gavetas subirem junto;
 * - rola o campo em foco para o centro se o teclado o cobrir.
 */
export function KeyboardWatcher() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;

    const sync = () => {
      if (!vv) return;
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty("--kb-inset", `${Math.round(inset)}px`);
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    };

    let timer: number | undefined;
    const reveal = (el: HTMLElement) => {
      window.clearTimeout(timer);
      // espera o teclado terminar de abrir antes de medir
      timer = window.setTimeout(() => {
        const visible = vv ? vv.height + vv.offsetTop : window.innerHeight;
        const r = el.getBoundingClientRect();
        if (r.bottom > visible - 12 || r.top < (vv?.offsetTop ?? 0) + 12) el.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 320);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!opensKeyboard(e.target)) return;
      root.dataset.kb = "";
      reveal(e.target);
    };
    const onFocusOut = () => {
      // o foco pode estar só passando de um campo para o outro
      window.setTimeout(() => { if (!opensKeyboard(document.activeElement)) delete root.dataset.kb; }, 50);
    };

    sync();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.clearTimeout(timer);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
  return null;
}
