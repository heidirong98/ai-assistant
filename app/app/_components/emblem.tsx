import css from "../mobile.module.css";

export function Emblem({
  img,
  size = "list",
}: {
  img: number;
  size?: "feature" | "list";
}) {
  const tone = [css.tone0, css.tone1, css.tone2, css.tone3][img] ?? css.tone3;
  return (
    <span
      aria-hidden="true"
      className={`${css.emblem} ${tone} ${size === "feature" ? css.emblemFeature : ""}`}
    >
      {img === 0 && (
        <svg viewBox="0 0 80 80" fill="none">
          <circle cx="40" cy="40" r="28" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
          <circle cx="40" cy="40" r="18" stroke="currentColor" strokeOpacity="0.34" strokeWidth="1" strokeDasharray="2 3" />
          <circle cx="40" cy="40" r="7" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.2" />
          <line x1="12" y1="40" x2="68" y2="40" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
          <line x1="40" y1="12" x2="40" y2="68" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
          <circle cx="58" cy="27" r="2.2" fill="currentColor" fillOpacity="0.7" />
        </svg>
      )}
      {img === 1 && (
        <svg viewBox="0 0 80 80" fill="none">
          <rect x="16" y="20" width="48" height="40" rx="2" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
          <line x1="16" y1="44" x2="64" y2="44" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1" />
          <line x1="34" y1="20" x2="34" y2="60" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
          <path d="M22 44V32H34" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.2" />
          <circle cx="51" cy="31" r="4" stroke="currentColor" strokeOpacity="0.58" strokeWidth="1.2" />
        </svg>
      )}
      {img === 2 && (
        <svg viewBox="0 0 80 80" fill="none">
          <path
            d="M12 46C22 30 32 30 40 42C48 54 58 54 68 36"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <path
            d="M12 36C22 50 32 50 40 38C48 26 58 26 68 44"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="40" cy="40" r="2.4" fill="currentColor" fillOpacity="0.72" />
        </svg>
      )}
      {img >= 3 && (
        <svg viewBox="0 0 80 80" fill="none">
          <circle cx="40" cy="37" r="19" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.15" />
          <line x1="16" y1="56" x2="64" y2="56" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1" />
          <line x1="40" y1="14" x2="40" y2="64" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
          <circle cx="49" cy="28" r="2.6" fill="#9A6342" fillOpacity="0.82" />
        </svg>
      )}
    </span>
  );
}
