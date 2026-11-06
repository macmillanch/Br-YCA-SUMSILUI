import Link from "next/link";

export type ButtonVariant = "primary" | "accent" | "ghost" | "inverse" | "ghostInverse";

const VARIANT: Record<ButtonVariant, string> = {
  // Filled actions sit on the deepest forest, not on #00923F: white on the
  // brand green measures 4.05:1, which is UI-and-large only, while white on
  // #043D25 measures 26:1 and carries a label at any size.
  primary: "bg-primary text-on-primary shadow-sm hover:bg-primary-container",
  accent: "bg-tertiary text-on-tertiary shadow-sm hover:bg-tertiary-container",
  ghost:
    "border border-outline-variant bg-surface-container-lowest text-primary hover:bg-surface-container",
  // For buttons sitting on the dark green field. Overriding `primary` or `ghost`
  // with classNames does not work reliably: both sets of utilities end up in the
  // stylesheet, and which one wins is Tailwind's output order, not the class
  // attribute — which is how a white button with white text reached a screenshot.
  inverse: "bg-surface-container-lowest text-primary shadow-lg hover:bg-surface-container-low",
  ghostInverse:
    "border border-on-primary/30 bg-primary-container/60 text-on-primary hover:bg-primary-container",
};

const SIZE = {
  md: "px-space-md py-2",
  lg: "px-space-xl py-3.5",
} as const;

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg font-label-caps text-label-caps " +
  "uppercase tracking-wider transition-colors " +
  "disabled:cursor-not-allowed disabled:opacity-60";

type CommonProps = {
  variant?: ButtonVariant;
  size?: keyof typeof SIZE;
  className?: string;
  children: React.ReactNode;
};

type LinkProps = CommonProps & { href: string } & Omit<React.ComponentProps<typeof Link>, "href">;
type HtmlButtonProps = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { href?: undefined };

export function Button(props: LinkProps | HtmlButtonProps) {
  const { variant = "primary", size = "md", className = "", children, ...rest } = props;
  const classes = `${BASE} ${SIZE[size]} ${VARIANT[variant]} ${className}`;

  if ("href" in props && props.href !== undefined) {
    const { href, ...linkRest } = rest as Omit<LinkProps, keyof CommonProps>;
    return (
      <Link href={href} className={classes} {...linkRest}>
        {children}
      </Link>
    );
  }

  return (
    <button className={classes} {...(rest as HtmlButtonProps)}>
      {children}
    </button>
  );
}
