// Original flat illustration for the sign-in header: a basket of produce,
// drawn in the Market Fresh palette, no gradients or photos.
interface BasketIllustrationProps {
  className?: string
}

export function BasketIllustration({ className }: BasketIllustrationProps) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
      {/* handle */}
      <path d="M38 44 C38 22 82 22 82 44" fill="none" stroke="#F6F4EE" strokeWidth="5" strokeLinecap="round" />
      {/* basket body */}
      <path d="M20 44 L100 44 L88 84 Q87 90 81 90 L39 90 Q33 90 32 84 Z" fill="#F6F4EE" />
      <path d="M26 54 L94 54 L91 64 L29 64 Z" fill="#E4DFD3" />
      {/* tomato */}
      <circle cx="46" cy="36" r="13" fill="#B23A27" />
      <path d="M43 25 q3 -7 10 -3" fill="none" stroke="#1E6B47" strokeWidth="3" strokeLinecap="round" />
      {/* carrot */}
      <polygon points="68,42 82,18 90,40" fill="#F4C552" />
      <path d="M76 20 q6 -9 13 -3" fill="none" stroke="#1E6B47" strokeWidth="3" strokeLinecap="round" />
      {/* lettuce */}
      <circle cx="60" cy="42" r="11" fill="#9FCBAE" />
    </svg>
  )
}
