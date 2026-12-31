import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  PackagePlus,
  ShieldAlert,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/store/auth";
import { shopConfig } from "@/config/shop.config";
import { AdminProductsTab } from "@/components/admin/AdminProductsTab";
import { AdminOrdersTab } from "@/components/admin/AdminOrdersTab";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: `Admin panel — ${shopConfig.shopName}` },
      { name: "description", content: "Studio admin panel for products and orders." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

type AdminTab = "products" | "orders";

const TABS: {
  id: AdminTab;
  label: string;
  hint: string;
  icon: typeof PackagePlus;
}[] = [
  {
    id: "products",
    label: "Create product",
    hint: "Publish, edit & manage inventory",
    icon: PackagePlus,
  },
  {
    id: "orders",
    label: "Orders",
    hint: "Track & fulfil customer orders",
    icon: ShoppingBag,
  },
];

const inputClass =
  "w-full border border-border bg-background px-3 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-gold";

function AdminPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const login = useAuth((s) => s.login);
  const logout = useAuth((s) => s.logout);
  const refreshMe = useAuth((s) => s.refreshMe);

  const [tab, setTab] = useState<AdminTab>("products");
  const [checking, setChecking] = useState(Boolean(token));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Confirm the stored session with the server whenever the admin panel opens,
  // so a revoked token or changed role can never linger in the UI.
  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setChecking(false);
      return;
    }
    setChecking(true);
    void refreshMe().finally(() => {
      if (!cancelled) setChecking(false);
    });
    return () => {
      cancelled = true;
    };
    // Only re-run when the token identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setLoginError("Enter your admin email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login(cleanEmail, password);
      if (signedIn.role !== "admin") {
        const message = "This account does not have admin access.";
        setLoginError(message);
        toast.error(message);
        return;
      }
      toast.success(`Welcome back, ${signedIn.name.split(" ")[0]}.`);
      setPassword("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign-in failed";
      setLoginError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    logout();
    setTab("products");
    setLoginError(null);
    toast.success("Signed out");
  };

  /* ----------------------------- Checking state ---------------------------- */
  if (token && checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5">
        <div className="flex flex-col items-center gap-4 text-center">
          <Loader2 className="size-6 animate-spin text-gold" />
          <p className="eyebrow text-muted-foreground">Verifying admin session</p>
        </div>
      </div>
    );
  }

  /* ------------------------------ Signed out ------------------------------- */
  if (!token || !user) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-background px-5 py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(201,164,92,0.12),transparent_60%)]"
        />
        <div className="relative w-full max-w-md">
          <Link
            to="/"
            className="eyebrow inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-gold"
          >
            <ArrowLeft className="size-3.5" />
            Back to store
          </Link>

          <div className="mt-8 border border-border bg-surface-2/40 p-6 shadow-lux md:p-9">
            <div className="flex size-11 items-center justify-center border border-gold/40 bg-gold/10 text-gold">
              <Lock className="size-5" />
            </div>
            <p className="eyebrow mt-6 text-gold">Studio access</p>
            <h1 className="mt-3 font-display text-4xl">Admin panel</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Sign in with an administrator account to manage products and customer orders.
            </p>

            <form className="mt-8 space-y-5" onSubmit={handleLogin} noValidate>
              {loginError && (
                <p
                  role="alert"
                  className="border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
                >
                  {loginError}
                </p>
              )}

              <div>
                <label htmlFor="admin-email" className="eyebrow">
                  Email address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className={cn(inputClass, "mt-3")}
                  required
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="eyebrow">
                  Password
                </label>
                <div className="relative mt-3">
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={cn(inputClass, "pr-11")}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-gold"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <button
                id="admin-login-submit"
                type="submit"
                disabled={submitting}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-gold px-6 py-3.5 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <LayoutDashboard className="size-4" />
                )}
                {submitting ? "Signing in..." : "Sign in to admin"}
              </button>
            </form>
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground">
            Administrator accounts are created on the server with{" "}
            <code className="text-foreground/80">node scripts/create-admin.mjs</code>.
          </p>
        </div>
      </div>
    );
  }

  /* ------------------------------ Not an admin ----------------------------- */
  if (user.role !== "admin") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-16">
        <div className="w-full max-w-md border border-border bg-surface-2/40 p-7 text-center md:p-9">
          <div className="mx-auto flex size-12 items-center justify-center border border-destructive/40 bg-destructive/10 text-destructive">
            <ShieldAlert className="size-5" />
          </div>
          <p className="eyebrow mt-6 text-destructive">Access restricted</p>
          <h1 className="mt-3 font-display text-3xl">Admin access required</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            You are signed in as{" "}
            <span className="text-foreground">{user.email}</span>, which is a customer account.
            Sign out and use an administrator account to open the studio panel.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex cursor-pointer items-center justify-center gap-2 bg-gold px-6 py-3 font-display text-[0.7rem] uppercase tracking-[0.25em] text-background transition-colors hover:bg-gold/90"
            >
              <LogOut className="size-4" />
              Sign out & switch account
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 border border-border px-6 py-3 font-display text-[0.7rem] uppercase tracking-[0.25em] text-foreground transition-colors hover:border-gold hover:text-gold"
            >
              <ArrowLeft className="size-4" />
              Back to store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------- Admin UI ------------------------------- */
  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Admin top bar */}
      <header className="sticky top-0 z-40 border-b border-border glass">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8 md:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <p className="truncate font-display text-base leading-tight tracking-[0.18em]">
                {shopConfig.shopName}
              </p>
              <p className="text-[10px] uppercase tracking-[0.28em] text-gold">Studio admin</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-foreground/80 transition-colors hover:border-gold hover:text-gold sm:px-4"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">View storefront</span>
              <span className="sm:hidden">Store</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex cursor-pointer items-center gap-2 border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-foreground/80 transition-colors hover:border-destructive hover:text-destructive sm:px-4"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-6 md:px-8 md:pt-9">
        {/* Page heading + tabs */}
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow text-gold">Control room</p>
            <h1 className="mt-2 font-display text-4xl md:text-5xl">Admin panel</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Signed in as <span className="text-foreground">{user.name}</span> ({user.email}).
              Manage the catalogue and every order from one place.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Admin sections"
          className="mt-8 grid grid-cols-2 gap-2 border-b border-border sm:flex sm:gap-6"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                id={`admin-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`admin-panel-${item.id}`}
                onClick={() => setTab(item.id)}
                className={cn(
                  "group relative flex cursor-pointer items-center gap-2.5 pb-3.5 pt-2 text-left transition-colors sm:gap-3 sm:pb-4",
                  selected ? "text-gold" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0 sm:size-5" />
                <span className="min-w-0">
                  <span className="block font-display text-sm leading-tight tracking-[0.08em] sm:text-base">
                    {item.label}
                  </span>
                  <span className="mt-0.5 hidden text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:block">
                    {item.hint}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-0 -bottom-px h-0.5 transition-colors",
                    selected ? "bg-gold" : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>

        <div
          id={`admin-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`admin-tab-${tab}`}
          className="mt-7"
        >
          {tab === "products" ? (
            <AdminProductsTab token={token} />
          ) : (
            <AdminOrdersTab token={token} />
          )}
        </div>
      </div>
    </div>
  );
}
