import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, User } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/store/auth";
import { cn } from "@/lib/utils";

type ProfileMenuProps = {
  variant: "desktop" | "mobile";
  className?: string;
  avatarClassName?: string;
  iconClassName?: string;
};

/**
 * Profile control for the header / mobile bottom nav.
 * - Signed out: links to the /account sign-in page.
 * - Signed in: opens a small popover with the user's details and a Sign out button
 *   (never navigates to the account page).
 */
export function ProfileMenu({
  variant,
  className,
  avatarClassName,
  iconClassName,
}: ProfileMenuProps) {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const signedIn = Boolean(token && user);
  const avatarUrl = user?.avatar?.trim() || null;

  if (!signedIn) {
    return (
      <Link to="/account" aria-label="Profile" className={cn("cursor-pointer", className)}>
        <User className={iconClassName} />
      </Link>
    );
  }

  const handleSignOut = () => {
    setOpen(false);
    logout();
    toast.success("Signed out");
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/account")) {
      void navigate({ to: "/", replace: true });
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Profile" className={cn("cursor-pointer", className)}>
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={user?.name ? `${user.name} profile photo` : "Profile photo"}
              referrerPolicy="no-referrer"
              className={avatarClassName}
            />
          ) : (
            <User className={iconClassName} />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={variant === "mobile" ? "center" : "end"}
        side={variant === "mobile" ? "top" : "bottom"}
        sideOffset={variant === "mobile" ? 16 : 12}
        collisionPadding={12}
        className="w-64 border-border bg-background p-0 text-foreground shadow-lux"
      >
        <div className="flex items-center gap-3 border-b border-border p-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="size-10 shrink-0 rounded-full object-cover ring-1 ring-border"
            />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground/5">
              <User className="size-5 text-foreground/70" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-base leading-tight">{user?.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          </div>
        </div>
        <div className="p-2">
          {user?.role === "admin" && (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className={cn(
                "flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-gold transition-colors",
                "hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:outline-none",
              )}
            >
              <LayoutDashboard className="size-4" />
              Admin panel
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className={cn(
              "flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-foreground/80 transition-colors",
              "hover:bg-foreground/5 hover:text-gold focus-visible:bg-foreground/5 focus-visible:text-gold focus-visible:outline-none",
            )}
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
