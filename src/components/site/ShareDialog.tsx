import { useEffect, useState } from "react";
import { Check, Copy, Mail, MessageSquare, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ShareDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  title: string;
};

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}

async function copyToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Fall through to the legacy copy path below.
    }
  }
  // Fallback for browsers/contexts where the async Clipboard API is blocked.
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!ok) throw new Error("Copy failed");
}

export function ShareDialog({ open, onOpenChange, url, title }: ShareDialogProps) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const shareText = `Check out ${title} from K2 Ladies`;
  const fullMessage = `${shareText} — ${url}`;
  const encUrl = encodeURIComponent(url);
  const encText = encodeURIComponent(shareText);
  const encMessage = encodeURIComponent(fullMessage);

  const appLinks = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encMessage}`,
      icon: <WhatsAppIcon className="size-5" />,
      iconClass: "bg-[#25D366] text-white",
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${encUrl}&text=${encText}`,
      icon: <TelegramIcon className="size-5" />,
      iconClass: "bg-[#229ED9] text-white",
    },
    {
      label: "X",
      href: `https://twitter.com/intent/tweet?url=${encUrl}&text=${encText}`,
      icon: <XIcon className="size-4" />,
      iconClass: "border border-border bg-black text-white",
    },
    {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
      icon: <FacebookIcon className="size-5" />,
      iconClass: "bg-[#1877F2] text-white",
    },
    {
      label: "Email",
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encMessage}`,
      icon: <Mail className="size-5" />,
      iconClass: "bg-gold/15 text-gold",
    },
    {
      label: "SMS",
      href: `sms:?&body=${encMessage}`,
      icon: <MessageSquare className="size-5" />,
      iconClass: "bg-gold/15 text-gold",
    },
  ];

  const handleOpenChange = (next: boolean) => {
    if (!next) setCopied(false);
    onOpenChange(next);
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title, text: shareText, url });
      handleOpenChange(false);
    } catch (err) {
      if ((err as Error | undefined)?.name !== "AbortError") {
        toast.error("Could not open share sheet");
      }
    }
  };

  const handleCopy = async () => {
    try {
      await copyToClipboard(url);
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md border-border bg-surface-2 p-0 text-foreground">
        <DialogHeader className="border-b border-border px-6 py-5 text-left">
          <DialogTitle className="font-display text-xl tracking-wide">Share this piece</DialogTitle>
          <DialogDescription className="truncate text-xs text-muted-foreground">
            {title}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 pb-6 pt-5">
          <div className="grid grid-cols-3 gap-3">
            {appLinks.map((app) => (
              <a
                key={app.label}
                href={app.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleOpenChange(false)}
                className="group flex flex-col items-center gap-2 border border-border px-2 py-4 text-center transition-colors hover:border-gold"
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full transition-transform group-hover:scale-110",
                    app.iconClass,
                  )}
                >
                  {app.icon}
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground group-hover:text-gold">
                  {app.label}
                </span>
              </a>
            ))}
          </div>

          {canNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="mt-3 flex w-full items-center justify-center gap-2 border border-border py-3 text-[11px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:border-gold hover:text-gold"
            >
              <Share2 className="size-4" /> More apps
            </button>
          )}

          <div className="mt-5 border-t border-border pt-5">
            <p className="eyebrow">Or copy link</p>
            <div className="mt-3 flex gap-2">
              <input
                readOnly
                value={url}
                aria-label="Product link"
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 border border-border bg-transparent px-3 py-2.5 text-xs text-muted-foreground outline-none focus:border-gold"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="flex shrink-0 items-center gap-2 bg-gold px-4 py-2.5 font-display text-[0.65rem] uppercase tracking-[0.2em] text-background transition-colors hover:bg-gold/90"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
