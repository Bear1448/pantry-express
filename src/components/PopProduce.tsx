// Original flat illustration for the sign-in header: a cluster of produce in the
// Pop tab colors (no gradients, no photos), replacing the Market Fresh basket.
interface PopProduceProps {
  className?: string
}

export function PopProduce({ className }: PopProduceProps) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
      {/* lemon, top left */}
      <circle cx="26" cy="38" r="15" className="fill-saffron" />
      <path d="M32 23c3-7 10-10 16-8-2 6-8 11-16 8Z" className="fill-lime" />
      {/* blueberries, bottom left */}
      <circle cx="16" cy="72" r="7" className="fill-sky" />
      <circle cx="29" cy="78" r="6" className="fill-sky" />
      <circle cx="22" cy="86" r="5" className="fill-sky" />
      {/* pepper, bottom center, clear of the eggplant above it */}
      <path
        d="M60 92c-11 0-18-11-16-23 2-11 11-20 22-20 9 0 15 8 15 18 0 14-10 25-21 25Z"
        className="fill-coral"
      />
      {/* eggplant, top right, well clear of the pepper */}
      <path
        d="M100 18c9 0 15 9 13 19-2 10-11 17-19 14-8-3-12-13-8-22 3-7 8-11 14-11Z"
        className="fill-lilac"
      />
    </svg>
  )
}
