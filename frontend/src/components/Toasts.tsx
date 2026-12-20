import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export function Toasts() {
  const { toasts } = useAppState();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-5 left-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:items-end"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const styles =
            toast.variante === 'foret'
              ? 'bg-[#0F7A55] text-white'
              : toast.variante === 'corail'
                ? 'bg-[#E2513A] text-white'
                : 'bg-[#0A1633] text-white';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full px-5 py-3 text-sm font-medium shadow-xl ${styles}`}
            >
              {toast.variante === 'foret' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : toast.variante === 'corail' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#FFB547]" />
              )}
              <span>{toast.texte}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
