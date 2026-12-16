import { webUrl } from '../lib/importDraft'

export function RecipeThumbnail({ url }: { url: string | null }) {
  if (!url || !webUrl.safeParse(url).success) return null
  return (
    <img
      key={url}
      src={url}
      alt=""
      width={52}
      height={52}
      className="size-[52px] shrink-0 rounded-xl object-cover"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={(event) => {
        event.currentTarget.style.visibility = 'hidden'
      }}
    />
  )
}
