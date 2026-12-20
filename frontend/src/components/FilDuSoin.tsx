import { motion } from 'framer-motion';

interface FilDuSoinProps {
  className?: string;
}

/**
 * Signature visuelle MedAssist+ v2 :
 * Un trait Cobalt (#2340F5) qui bat comme un cœur puis trace l'itinéraire du soignant.
 */
export function FilDuSoin({ className = '' }: FilDuSoinProps) {
  return (
    <svg
      viewBox="0 0 880 76"
      fill="none"
      className={`w-full overflow-visible ${className}`}
      aria-hidden="true"
    >
      <motion.path
        d="M0 54 H335 L350 54 L362 22 L376 70 L390 12 L404 54 H445 L515 54 L548 24 H680 L724 24"
        stroke="#2340F5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.25 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1], delay: 0.35 }}
      />
      <motion.circle
        cx="724"
        cy="24"
        r="6"
        fill="#2340F5"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 1.65 }}
      />
      <motion.circle
        cx="724"
        cy="24"
        r="13"
        stroke="#2340F5"
        strokeOpacity="0.28"
        strokeWidth="2"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: [0.8, 1.35, 0.8], opacity: [0.7, 0.15, 0.7] }}
        transition={{ duration: 2.4, repeat: Infinity, delay: 1.7 }}
      />
    </svg>
  );
}
