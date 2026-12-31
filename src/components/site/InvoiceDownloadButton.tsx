import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/store/auth";
import { downloadOrderInvoice } from "@/lib/orders";
import { cn } from "@/lib/utils";

type InvoiceDownloadButtonProps = {
  orderId: string;
  orderNumber: string;
  itemIndex: number;
  itemSlug: string;
  itemName: string;
  className?: string;
};

/**
 * Downloads the per-product PDF invoice for an order. The invoice endpoint is
 * authenticated and owner-scoped, so it is fetched with the Bearer token and
 * saved through a temporary object URL.
 */
export function InvoiceDownloadButton({
  orderId,
  orderNumber,
  itemIndex,
  itemSlug,
  itemName,
  className,
}: InvoiceDownloadButtonProps) {
  const token = useAuth((s) => s.token);
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (!token || busy) return;
    setBusy(true);
    try {
      const lineNumber = String(itemIndex + 1).padStart(2, "0");
      const fallback = `K2-Invoice-${orderNumber}-${lineNumber}-${itemSlug || "item"}.pdf`;
      const filename = await downloadOrderInvoice(token, orderId, itemIndex, fallback);
      toast.success(`Invoice downloaded — ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not download invoice");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleDownload()}
      disabled={busy || !token}
      aria-label={`Download invoice for ${itemName}`}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[10px] uppercase tracking-[0.16em] text-gold underline-offset-4 transition-colors hover:text-gold hover:underline disabled:cursor-wait disabled:opacity-60",
        className,
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <Download className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      {busy ? "Downloading…" : "Download invoice"}
    </button>
  );
}
