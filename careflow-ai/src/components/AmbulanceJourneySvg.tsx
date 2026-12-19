import { useI18n } from '../i18n';

export function AmbulanceJourneySvg() {
  const { t } = useI18n();
  const stops = [
    t.journey.registration,
    t.journey.consultation,
    t.journey.investigations,
    t.journey.treatment,
    t.journey.discharge,
    t.journey.follow_up,
  ];

  return (
    <div className="w-full rounded-xl border border-slate-700/50 bg-slate-950/75 px-4 pt-4 pb-3 overflow-hidden">
      <div className="relative h-14 w-full overflow-hidden">
        {/* Subtle roadway track */}
        <svg
          className="absolute inset-x-0 bottom-2 w-full h-5"
          viewBox="0 0 800 20"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="10" x2="800" y2="10" stroke="rgba(56,189,248,0.28)" strokeWidth="2" />
          <line
            x1="0"
            y1="10"
            x2="800"
            y2="10"
            stroke="rgba(34,211,238,0.65)"
            strokeWidth="2"
            strokeDasharray="14 14"
            className="animate-route-pulse"
          />
        </svg>

        {/* Moving Ambulance vector */}
        <div className="animate-ambulance absolute bottom-4 left-0 w-24 h-10 will-change-transform">
          <svg viewBox="0 0 110 46" className="w-full h-full drop-shadow-[0_0_10px_rgba(34,211,238,0.45)]" aria-hidden="true">
            {/* Soft headlight beam */}
            <polygon points="94,26 110,18 110,36" fill="rgba(56,189,248,0.22)" />
            {/* Ambulance body */}
            <rect x="6" y="10" width="60" height="24" rx="4" fill="#e2e8f0" />
            <path d="M66 15 H84 L95 25 V34 H66 Z" fill="#cbd5e1" />
            <path d="M70 18 H82 L90 25 H70 Z" fill="#0ea5e9" opacity="0.85" />
            {/* Cross emblem */}
            <rect x="29" y="15" width="6" height="14" rx="1" fill="#06b6d4" />
            <rect x="25" y="19" width="14" height="6" rx="1" fill="#06b6d4" />
            {/* Beacon light */}
            <rect x="36" y="6" width="8" height="4" rx="2" fill="#22d3ee" className="animate-route-pulse" />
            {/* Wheels */}
            <circle cx="24" cy="35" r="6" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
            <circle cx="78" cy="35" r="6" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
          </svg>
        </div>
      </div>

      {/* Connected journey stages */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-800/80">
        {stops.map((label, idx) => (
          <div key={label} className="text-center min-w-0">
            <div className="text-[11px] font-mono tabular-nums text-cyan-400/90">0{idx + 1}</div>
            <div className="text-[11px] text-slate-300 truncate">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
