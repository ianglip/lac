// One transient overlay at a time, app-wide.
//
// Popovers (the tap-a-word hints) share a single slot, so opening one closes
// whatever was open — including hints in other sentences or other exercises.
// Modals register in a stack so Escape closes the top one and the lesson's
// keyboard shortcuts stand down while any modal is up.
import { useEffect, useId, useRef } from "react";
import { create } from "zustand";

type Overlays = {
  popoverId: string | null;
  modals: string[];
  togglePopover: (id: string) => void;
  closePopover: () => void;
  pushModal: (id: string) => void;
  popModal: (id: string) => void;
};

export const useOverlays = create<Overlays>((set) => ({
  popoverId: null,
  modals: [],
  togglePopover: (id) => set((s) => ({ popoverId: s.popoverId === id ? null : id })),
  closePopover: () => set({ popoverId: null }),
  pushModal: (id) => set((s) => ({ modals: [...s.modals, id] })),
  popModal: (id) => set((s) => ({ modals: s.modals.filter((m) => m !== id) })),
}));

/** True while any modal is up — global shortcuts should ignore keys then. */
export function useModalOpen(): boolean {
  return useOverlays((s) => s.modals.length > 0);
}

/**
 * Claims the single popover slot. Opening another popover closes this one, and
 * unmounting (advancing an exercise, leaving a screen) closes it too.
 */
export function usePopoverSlot(): { open: boolean; toggle: () => void; close: () => void } {
  const id = useId();
  const open = useOverlays((s) => s.popoverId === id);
  useEffect(
    () => () => {
      const s = useOverlays.getState();
      if (s.popoverId === id) s.closePopover();
    },
    [id],
  );
  return {
    open,
    toggle: () => useOverlays.getState().togglePopover(id),
    close: () => {
      const s = useOverlays.getState();
      if (s.popoverId === id) s.closePopover();
    },
  };
}

/** Modal plumbing: blocks lesson shortcuts, and Escape closes the top modal. */
export function useModalShell(onClose: () => void): void {
  const id = useId();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    useOverlays.getState().pushModal(id);
    return () => useOverlays.getState().popModal(id);
  }, [id]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      const stack = useOverlays.getState().modals;
      if (stack[stack.length - 1] !== id) return; // only the top modal closes
      e.preventDefault();
      e.stopPropagation();
      close.current();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [id]);
}

/**
 * Mounted once by the app: a click anywhere outside a popover — or Escape with
 * no modal up — dismisses the open hint.
 */
export function useOverlayDismiss(): void {
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const t = e.target;
      if (t instanceof Element && t.closest("[data-popover]")) return;
      const s = useOverlays.getState();
      if (s.modals.length > 0) return; // clicks inside a dialog aren't "outside"
      if (s.popoverId) s.closePopover();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      const s = useOverlays.getState();
      if (s.modals.length > 0 || !s.popoverId) return; // modals close themselves
      e.preventDefault();
      s.closePopover();
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}
