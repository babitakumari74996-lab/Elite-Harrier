import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type GoogleCredentialResponse = {
  credential?: string;
};

type GoogleAccountsId = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: string;
      size?: string;
      shape?: string;
      text?: string;
      width?: number;
      logo_alignment?: string;
    },
  ) => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id: GoogleAccountsId;
      };
    };
  }
}

const GIS_SCRIPT = "https://accounts.google.com/gsi/client";
let gisPromise: Promise<void> | null = null;

function loadGis(): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Google sign-in is only available in the browser"));
  }
  if (window.google?.accounts?.id) return Promise.resolve();

  if (!gisPromise) {
    gisPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SCRIPT;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisPromise = null;
        reject(new Error("Could not load Google sign-in"));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

type Props = {
  disabled?: boolean;
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
};

function GoogleGLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleSignInButton({ disabled = false, onCredential, onError }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onCredential, onError });
  callbacksRef.current = { onCredential, onError };
  const [ready, setReady] = useState(false);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    let resizeTimer: number | undefined;
    let accountsId: GoogleAccountsId | null = null;
    let observer: ResizeObserver | null = null;
    setReady(false);

    const markReady = () => {
      if (!cancelled) setReady(true);
    };

    const render = () => {
      const el = containerRef.current;
      if (cancelled || !el || !accountsId) return;

      // Render Google's real button at the exact container width so there is
      // no clipped/blank area around the clickable button.
      const availableWidth = el.parentElement?.clientWidth || 400;
      const width = Math.max(200, Math.min(400, Math.floor(availableWidth)));

      el.innerHTML = "";
      accountsId.renderButton(el, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width,
        logo_alignment: "left",
      });

      const iframe = el.querySelector<HTMLIFrameElement>("iframe");
      if (!iframe) {
        markReady();
        return;
      }
      iframe.addEventListener("load", markReady, { once: true });
      // Safety net in case the load event fired before we attached the listener.
      window.setTimeout(markReady, 1500);
    };

    loadGis()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        accountsId = window.google?.accounts?.id ?? null;
        if (!accountsId) return;

        accountsId.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              callbacksRef.current.onCredential(response.credential);
            } else {
              callbacksRef.current.onError?.("Google sign-in was cancelled");
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        render();

        const parent = containerRef.current.parentElement;
        if (parent && typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(() => {
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => render(), 150);
          });
          observer.observe(parent);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        callbacksRef.current.onError?.(
          err instanceof Error ? err.message : "Could not load Google sign-in",
        );
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(resizeTimer);
    };
  }, [clientId]);

  if (!clientId) return null;

  return (
    <div className="mt-8">
      <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      <div
        className={cn(
          "relative mx-auto mt-5 h-10 w-full max-w-[400px] cursor-pointer overflow-hidden rounded-xl",
          "focus-within:ring-2 focus-within:ring-gold focus-within:ring-offset-2 focus-within:ring-offset-background",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        {!ready && (
          <div
            aria-hidden="true"
            className="pointer-events-none flex h-full w-full items-center justify-center gap-3 rounded-xl border border-[#dadce0] bg-white px-4 text-[15px] font-medium tracking-normal text-[#1f1f1f] opacity-70 shadow-[0_1px_2px_rgba(60,64,67,0.08)]"
          >
            <GoogleGLogo className="size-5 shrink-0" />
            <span>Continue with Google</span>
          </div>
        )}
        <div
          ref={containerRef}
          className={cn(
            "flex h-full w-full items-center justify-center [&_iframe]:block",
            !ready && "pointer-events-none absolute inset-0 opacity-0",
          )}
        />
      </div>
    </div>
  );
}
