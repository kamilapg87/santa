"use client";

import Link, { useLinkStatus } from "next/link";

/** Снежинка, которая крутится рядом со ссылкой, пока открывается страница. */
function PendingSnowflake() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`ml-1 inline-block text-xs transition-opacity duration-150 ${
        pending ? "animate-spin-slow opacity-100" : "w-0 opacity-0"
      }`}
    >
      ❄
    </span>
  );
}

export default function NavLink({
  href,
  className,
  children,
  ...rest
}: React.ComponentProps<typeof Link> & { href: string }) {
  return (
    <Link href={href} className={className} {...rest}>
      {children}
      <PendingSnowflake />
    </Link>
  );
}
