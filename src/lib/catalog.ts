import { useQuery } from "@tanstack/react-query";
import { ApiError, apiFetch } from "@/lib/api";
import {
  getProduct as getFallbackProduct,
  products as fallbackProducts,
  type Product,
} from "@/lib/products";

export type ProductColor = { name: string; hex: string; image?: string; gallery?: string[] };

export type ProductInput = {
  name: string;
  slug: string;
  price: number;
  compareAtPrice?: number | null;
  category: string;
  description: string;
  details: string[];
  colors: ProductColor[];
  sizes: string[];
  image: string;
  gallery: string[];
  badge?: string;
  stock: number;
  isActive: boolean;
  isFeatured: boolean;
};

export type AdminProduct = Product & {
  stock: number;
  lastStock?: number;
  isActive: boolean;
  isFeatured: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const catalogQueryKey = ["catalog"] as const;

export async function fetchProducts(): Promise<Product[]> {
  const data = await apiFetch<{ products: Product[] }>("/products");
  return data.products ?? [];
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  try {
    const data = await apiFetch<{ product: Product }>(
      `/products/${encodeURIComponent(slug)}`,
    );
    return data.product ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/**
 * Live catalogue from MongoDB. Falls back to the bundled default catalogue
 * while the request is loading or if the API is unreachable, so the storefront
 * never renders empty. Admin-created products show up as soon as the request
 * resolves (and after the catalog query is invalidated).
 */
export function useCatalog() {
  const query = useQuery({
    queryKey: catalogQueryKey,
    queryFn: fetchProducts,
    staleTime: 20_000,
    retry: 1,
  });
  return {
    products: query.data ?? fallbackProducts,
    loading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
}

export { getFallbackProduct };

// ---------------------------------------------------------------------------
// Admin product API
// ---------------------------------------------------------------------------

export async function fetchAdminProducts(token: string): Promise<AdminProduct[]> {
  const data = await apiFetch<{ products: AdminProduct[] }>("/admin/products", { token });
  return data.products ?? [];
}

export async function createProduct(
  token: string,
  input: ProductInput,
): Promise<AdminProduct> {
  const data = await apiFetch<{ product: AdminProduct }>("/admin/products", {
    method: "POST",
    token,
    body: input,
  });
  return data.product;
}

export async function updateProduct(
  token: string,
  id: string,
  input: Partial<ProductInput>,
): Promise<AdminProduct> {
  const data = await apiFetch<{ product: AdminProduct }>(
    `/admin/products/${encodeURIComponent(id)}`,
    { method: "PATCH", token, body: input },
  );
  return data.product;
}

export async function deleteProduct(token: string, id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/admin/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token,
  });
}

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];

export async function uploadProductImage(token: string, file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Use a JPG, PNG, WEBP, GIF or AVIF image");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Image must be under 8MB");
  }

  // Convert File to base64 string (Vercel serverless JSON-friendly)
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result?.toString() || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const res = await fetch("/api/admin/uploads", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ base64 }),
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON error response
  }

  if (!res.ok) {
    const message =
      data && typeof data === "object" && "message" in data
        ? String((data as { message?: unknown }).message)
        : `Image upload failed (${res.status})`;
    throw new Error(message);
  }

  const url = data && typeof data === "object" && "url" in data ? String(data.url) : "";
  if (!url) throw new Error("Image upload returned no URL");
  return url;
}
