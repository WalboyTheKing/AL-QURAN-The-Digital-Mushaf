import { useEffect, useState } from 'react';
import { WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setVisible(false);
      return;
    }

    setVisible(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 4000);

    return () => window.clearTimeout(timer);
  }, [isOnline]);

  if (isOnline || !visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-lg bg-[#9a6b16] px-3 py-1.5 text-xs font-medium text-white shadow-lg border border-white/15 max-w-[92vw]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">Hors-ligne — Lecture du Mushaf disponible</span>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Fermer l’indicateur hors-ligne"
        className="p-0.5 rounded hover:bg-white/15 shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
