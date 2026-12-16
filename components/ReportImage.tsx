"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  alt: string;
  /** Classes for the photo itself. */
  className?: string;
  /** Classes for the box that holds the photo and the placeholder. */
  boxClassName?: string;
  /** Extra classes for the box while the photo loads. */
  loadingClassName?: string;
};

/**
 * A report photo with a plain grey placeholder. The placeholder fills the
 * photo's box until the file arrives, so the card never shows a blank gap.
 */
export default function ReportImage({
  src,
  alt,
  className = "",
  boxClassName = "",
  loadingClassName = "min-h-[180px]",
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  // A cached photo can finish before React attaches onLoad.
  useEffect(() => {
    setLoaded(false);
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <span
      className={`relative block overflow-hidden bg-[#e9e9e6] ${boxClassName} ${
        loaded ? "" : loadingClassName
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={`${className} transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}
