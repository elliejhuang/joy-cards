/**
 * The source illustrations are single-colour black SVGs. Using them as a CSS mask
 * lets us paint them in the card pink without editing the files.
 */
export function Illustration({ src, className = '' }: { src: string; className?: string }) {
  return (
    <span
      className={`illo ${className}`}
      style={{ maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` }}
      aria-hidden="true"
    />
  )
}
