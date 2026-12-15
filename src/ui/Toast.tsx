import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { spring } from "../lib/motion";
import { listeners, type Toast } from "../lib/toast";


export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const add = (t: Toast) => {
      setToasts((ts) => [...ts.slice(-2), t]);
      setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== t.id)), 4500);
    };
    listeners.add(add);
    return () => void listeners.delete(add);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            role={t.tone === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={spring}
            className={`pointer-events-auto max-w-md rounded-xs border px-4 py-2.5 text-sm shadow-2xl ${
              t.tone === "error" ? "border-scribble/50 bg-surface text-chalk" : "border-line bg-surface text-chalk"
            }`}
          >
            {t.tone === "error" && <span className="mr-2 font-hand text-lg leading-none text-scribble">oops —</span>}
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
