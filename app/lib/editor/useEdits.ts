"use client";
import { useCallback, useState } from "react";

type History<T> = {
  past: T[];
  present: T;
  future: T[];
  key: string;
  at: number;
};

const MERGE_MS = 800;

export default function useEdits<T extends object>(initial: T) {
  const [h, setH] = useState<History<T>>({
    past: [],
    present: initial,
    future: [],
    key: "",
    at: 0,
  });

  const update = useCallback((patch: Partial<T>, record = true) => {
    setH(s => {
      const present = { ...s.present, ...patch };
      if (!record) return { ...s, present };
      const key = Object.keys(patch).join();
      const now = Date.now();
      const merge = key === s.key && now - s.at < MERGE_MS;
      return {
        past: merge ? s.past : [...s.past, s.present].slice(-50),
        present,
        future: [],
        key,
        at: now,
      };
    });
  }, []);

  const undo = useCallback(
    () =>
      setH(s =>
        s.past.length
          ? {
              past: s.past.slice(0, -1),
              present: s.past[s.past.length - 1],
              future: [s.present, ...s.future],
              key: "",
              at: 0,
            }
          : s,
      ),
    [],
  );

  const redo = useCallback(
    () =>
      setH(s =>
        s.future.length
          ? {
              past: [...s.past, s.present],
              present: s.future[0],
              future: s.future.slice(1),
              key: "",
              at: 0,
            }
          : s,
      ),
    [],
  );

  const reset = useCallback(
    (patch: Partial<T> = {}) =>
      setH(s => ({
        past: [...s.past, s.present],
        present: { ...initial, ...patch },
        future: [],
        key: "",
        at: 0,
      })),
    [initial],
  );

  const load = useCallback(
    (patch: Partial<T> = {}) =>
      setH({
        past: [],
        present: { ...initial, ...patch },
        future: [],
        key: "",
        at: 0,
      }),
    [initial],
  );

  return {
    edits: h.present,
    update,
    undo,
    redo,
    reset,
    load,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  };
}
