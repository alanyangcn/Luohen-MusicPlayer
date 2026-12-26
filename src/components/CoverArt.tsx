import { useEffect, useState } from "react";
import { Music2 } from "lucide-react";
import { toAssetUrl } from "@/lib/ipc";

interface CoverArtProps {
  coverPath: string | null | undefined;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export function CoverArt({
  coverPath,
  alt,
  className = "h-10 w-10 rounded-lg",
  iconClassName = "h-4 w-4",
}: CoverArtProps) {
  const [failed, setFailed] = useState(false);
  const src = toAssetUrl(coverPath);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-white/10 bg-gradient-to-br from-rose-500/20 via-zinc-800/80 to-indigo-500/20 text-zinc-400 ${className}`}
      >
        <Music2 className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`shrink-0 object-cover border border-white/10 ${className}`}
    />
  );
}
