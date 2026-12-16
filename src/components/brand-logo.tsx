import Image from "next/image";
import Link from "next/link";

function BrandLogoContent({ compact }: { compact?: boolean }) {
  return (
    <>
      <Image
        alt=""
        aria-hidden="true"
        className="brand-mark"
        height={48}
        priority
        src="/brand/leaf-assemble-icon.jpg"
        width={48}
      />
      {compact ? null : (
        <span className="brand-name">
          <span className="brand-name-leaf">Leaf</span>
          <span className="brand-name-sub">Assemble</span>
        </span>
      )}
    </>
  );
}

export function BrandLogo({
  className = "",
  compact = false,
  inverse = false,
  href,
  onClick,
}: {
  className?: string;
  compact?: boolean;
  inverse?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const classes = `brand-lockup ${inverse ? "brand-lockup-inverse" : ""} ${className}`.trim();
  if (href) {
    return (
      <Link aria-label="Leaf Assemble" className={classes} href={href} onClick={onClick}>
        <BrandLogoContent compact={compact} />
      </Link>
    );
  }
  return (
    <div className={classes}>
      <BrandLogoContent compact={compact} />
    </div>
  );
}
