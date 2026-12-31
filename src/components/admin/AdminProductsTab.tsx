import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ImagePlus,
  Link2,
  Loader2,
  PackageCheck,
  PackageX,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  catalogQueryKey,
  createProduct,
  deleteProduct,
  fetchAdminProducts,
  updateProduct,
  uploadProductImage,
  type AdminProduct,
  type ProductInput,
} from "@/lib/catalog";
import { categories, formatPrice } from "@/lib/products";
import { cn } from "@/lib/utils";

type ColorFormState = {
  name: string;
  hex: string;
  image: string;
  gallery: string[];
};

type FormState = {
  name: string;
  slug: string;
  category: string;
  price: string;
  compareAtPrice: string;
  badge: string;
  description: string;
  details: string;
  sizes: string;
  stock: string;
  image: string;
  gallery: string[];
  colors: ColorFormState[];
  isActive: boolean;
  isFeatured: boolean;
};

type FieldErrors = Partial<
  Record<
    "name" | "slug" | "category" | "price" | "compareAtPrice" | "description" | "sizes" | "image" | "colors" | "stock",
    string
  >
>;

const FIELD_ERROR_KEYS = [
  "name",
  "slug",
  "category",
  "price",
  "compareAtPrice",
  "description",
  "sizes",
  "image",
  "colors",
  "stock",
] as const;

const CATEGORY_SUGGESTIONS = Array.from(
  new Set([
    ...categories,
    "Bridal Blouse",
    "Saree",
    "Lehenga",
    "Salwar Suit",
    "Occasion Wear",
    "New Arrivals",
  ]),
);

const inputClass =
  "mt-2 w-full border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-gold";
const labelClass = "text-[10px] uppercase tracking-[0.2em] text-muted-foreground";
const smallButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-2 border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-50";

function makeEmptyForm(): FormState {
  return {
    name: "",
    slug: "",
    category: "Outerwear",
    price: "",
    compareAtPrice: "",
    badge: "",
    description: "",
    details: "",
    sizes: "S, M, L, XL",
    stock: "10",
    image: "",
    gallery: [],
    colors: [{ name: "Obsidian", hex: "#111111", image: "", gallery: [] }],
    isActive: true,
    isFeatured: false,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 90);
}

function parseSizes(value: string) {
  return Array.from(
    new Set(
      value
        .split(/[,\n]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong";
}

function validateForm(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = "Product name is required";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
    errors.slug = "Use lowercase letters, numbers and single hyphens";
  }
  if (!form.category.trim()) errors.category = "Category is required";
  if (!form.price.trim() || !Number.isFinite(Number(form.price)) || Number(form.price) < 0) {
    errors.price = "Enter a valid price (0 or more)";
  }
  if (form.compareAtPrice.trim()) {
    const compareAt = Number(form.compareAtPrice);
    if (!Number.isFinite(compareAt) || compareAt < 0) {
      errors.compareAtPrice = "Enter a valid compare-at price";
    } else if (compareAt <= Number(form.price)) {
      errors.compareAtPrice = "Compare-at price must be higher than the selling price";
    }
  }
  if (!form.description.trim()) errors.description = "Add a product description";
  if (parseSizes(form.sizes).length === 0) errors.sizes = "Add at least one size";
  if (!form.image.trim()) errors.image = "Upload an image or paste an image URL";
  if (!form.colors.some((color) => color.name.trim())) errors.colors = "Add at least one colour";
  const stock = Number(form.stock);
  if (!Number.isInteger(stock) || stock < 0) errors.stock = "Stock must be 0 or more";
  return errors;
}

function buildPayload(form: FormState): ProductInput {
  const image = form.image.trim();
  const gallery = form.gallery.map((item) => item.trim()).filter(Boolean);
  if (image && !gallery.includes(image)) gallery.unshift(image);
  if (gallery.length === 0 && image) gallery.push(image);

  return {
    name: form.name.trim(),
    slug: form.slug.trim().toLowerCase(),
    category: form.category.trim(),
    price: Number(form.price),
    compareAtPrice: form.compareAtPrice.trim() ? Number(form.compareAtPrice) : null,
    badge: form.badge.trim(),
    description: form.description.trim(),
    details: form.details
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean),
    sizes: parseSizes(form.sizes),
    stock: Number(form.stock),
    image,
    gallery,
    colors: form.colors
      .filter((color) => color.name.trim())
      .map((color) => ({
        name: color.name.trim(),
        hex: color.hex.trim().toLowerCase(),
        image: color.image.trim(),
        gallery: color.gallery.map((item) => item.trim()).filter(Boolean),
      })),
    isActive: form.isActive,
    isFeatured: form.isFeatured,
  };
}

export function AdminProductsTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(makeEmptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"main" | "gallery" | null>(null);
  const [uploadingColor, setUploadingColor] = useState<{
    index: number;
    kind: "main" | "gallery";
  } | null>(null);
  const [galleryUrlDraft, setGalleryUrlDraft] = useState("");
  const [colorUrlDrafts, setColorUrlDrafts] = useState<Record<number, string>>({});

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listSearch, setListSearch] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const lastStockRef = useRef<Record<string, number>>({});

  const loadProducts = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const list = await fetchAdminProducts(token);
      for (const item of list) {
        const itemStock = Number(item.stock ?? 0);
        if (itemStock > 0) lastStockRef.current[item.id] = itemStock;
      }
      setProducts(list);
    } catch (err) {
      setListError(errorMessage(err));
    } finally {
      setListLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const clearError = (key: keyof FieldErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFormError(null);
  };

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if ((FIELD_ERROR_KEYS as readonly string[]).includes(key)) {
      clearError(key as keyof FieldErrors);
    }
  };

  const resetForm = () => {
    setForm(makeEmptyForm());
    setEditingId(null);
    setSlugTouched(false);
    setErrors({});
    setFormError(null);
    setGalleryUrlDraft("");
    setColorUrlDrafts({});
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: slugTouched ? prev.slug : slugify(value),
    }));
    clearError("name");
    if (!slugTouched) clearError("slug");
  };

  const startEdit = (product: AdminProduct) => {
    setEditingId(product.id);
    setSlugTouched(true);
    setErrors({});
    setFormError(null);
    setGalleryUrlDraft("");
    setColorUrlDrafts({});
    setForm({
      name: product.name,
      slug: product.slug,
      category: product.category,
      price: String(product.price),
      compareAtPrice:
        product.compareAtPrice != null ? String(product.compareAtPrice) : "",
      badge: product.badge ?? "",
      description: product.description ?? "",
      details: (product.details ?? []).join("\n"),
      sizes: (product.sizes ?? []).join(", "),
      stock: String(product.stock ?? 0),
      image: product.image,
      gallery: [...(product.gallery ?? [])],
      colors:
        product.colors?.length > 0
          ? product.colors.map((color) => ({
              name: color.name,
              hex: color.hex,
              image: color.image ?? "",
              gallery: [...(color.gallery ?? [])],
            }))
          : [{ name: "Obsidian", hex: "#111111", image: "", gallery: [] }],
      isActive: product.isActive !== false,
      isFeatured: Boolean(product.isFeatured),
    });
    document
      .getElementById("admin-product-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleMainFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading("main");
    try {
      const url = await uploadProductImage(token, file);
      setForm((prev) => ({
        ...prev,
        image: url,
        gallery: [url, ...prev.gallery.filter((item) => item !== url)],
      }));
      clearError("image");
      toast.success("Main image uploaded");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploading(null);
    }
  };

  const handleGalleryFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setUploading("gallery");
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        uploaded.push(await uploadProductImage(token, file));
      }
      setForm((prev) => ({
        ...prev,
        gallery: [...prev.gallery, ...uploaded.filter((url) => !prev.gallery.includes(url))],
      }));
      clearError("image");
      toast.success(`${uploaded.length} image${uploaded.length === 1 ? "" : "s"} uploaded`);
    } catch (err) {
      if (uploaded.length > 0) {
        setForm((prev) => ({
          ...prev,
          gallery: [...prev.gallery, ...uploaded.filter((url) => !prev.gallery.includes(url))],
        }));
      }
      toast.error(errorMessage(err));
    } finally {
      setUploading(null);
    }
  };

  const addGalleryUrl = () => {
    const url = galleryUrlDraft.trim();
    if (!url) return;
    setForm((prev) => ({
      ...prev,
      gallery: prev.gallery.includes(url) ? prev.gallery : [...prev.gallery, url],
    }));
    setGalleryUrlDraft("");
    clearError("image");
  };

  const addColor = () => {
    setForm((prev) => ({
      ...prev,
      colors: [...prev.colors, { name: "", hex: "#c9a45c", image: "", gallery: [] }],
    }));
  };

  const updateColor = (index: number, patch: Partial<ColorFormState>) => {
    setForm((prev) => ({
      ...prev,
      colors: prev.colors.map((color, i) => (i === index ? { ...color, ...patch } : color)),
    }));
    clearError("colors");
  };

  const removeColor = (index: number) => {
    setForm((prev) =>
      prev.colors.length <= 1
        ? prev
        : { ...prev, colors: prev.colors.filter((_, i) => i !== index) },
    );
    setColorUrlDrafts({});
  };

  const handleColorMainFile = async (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingColor({ index, kind: "main" });
    try {
      const url = await uploadProductImage(token, file);
      setForm((prev) => ({
        ...prev,
        colors: prev.colors.map((color, i) =>
          i === index
            ? {
                ...color,
                image: url,
                gallery: color.gallery.filter((item) => item !== url),
              }
            : color,
        ),
      }));
      toast.success("Colour main image uploaded");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploadingColor(null);
    }
  };

  const handleColorGalleryFiles = async (
    index: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setUploadingColor({ index, kind: "gallery" });
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        uploaded.push(await uploadProductImage(token, file));
      }
      setForm((prev) => ({
        ...prev,
        colors: prev.colors.map((color, i) =>
          i === index
            ? {
                ...color,
                gallery: [
                  ...color.gallery,
                  ...uploaded.filter(
                    (url) => url !== color.image && !color.gallery.includes(url),
                  ),
                ],
              }
            : color,
        ),
      }));
      toast.success(`${uploaded.length} image${uploaded.length === 1 ? "" : "s"} uploaded`);
    } catch (err) {
      if (uploaded.length > 0) {
        setForm((prev) => ({
          ...prev,
          colors: prev.colors.map((color, i) =>
            i === index
              ? {
                  ...color,
                  gallery: [
                    ...color.gallery,
                    ...uploaded.filter(
                      (url) => url !== color.image && !color.gallery.includes(url),
                    ),
                  ],
                }
              : color,
          ),
        }));
      }
      toast.error(errorMessage(err));
    } finally {
      setUploadingColor(null);
    }
  };

  const addColorGalleryUrl = (index: number) => {
    const url = (colorUrlDrafts[index] ?? "").trim();
    if (!url) return;
    updateColor(index, {
      gallery: Array.from(
        new Set([...(form.colors[index]?.gallery ?? []), url]),
      ).filter((item) => item !== form.colors[index]?.image),
    });
    setColorUrlDrafts((prev) => ({ ...prev, [index]: "" }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError("Please check the highlighted fields before saving.");
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const payload = buildPayload(form);
      if (editingId) {
        const updated = await updateProduct(token, editingId, payload);
        toast.success(`${updated.name} updated`);
      } else {
        const created = await createProduct(token, payload);
        toast.success(`${created.name} published to the store`);
      }
      await loadProducts();
      await queryClient.invalidateQueries({ queryKey: catalogQueryKey });
      resetForm();
    } catch (err) {
      const message = errorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStock = async (product: AdminProduct) => {
    const currentStock = Number(product.stock ?? 0);
    const outOfStock = currentStock <= 0;
    const rememberedStock = lastStockRef.current[product.id] ?? Number(product.lastStock ?? 0);
    const nextStock = outOfStock ? (rememberedStock > 0 ? rememberedStock : 10) : 0;
    if (!outOfStock && currentStock > 0) {
      lastStockRef.current[product.id] = currentStock;
    }
    setTogglingId(product.id);
    try {
      const updated = await updateProduct(token, product.id, { stock: nextStock });
      const updatedStock = Number(updated.stock ?? 0);
      if (updatedStock > 0) lastStockRef.current[updated.id] = updatedStock;
      setProducts((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      if (editingId === updated.id) {
        setForm((prev) => ({ ...prev, stock: String(updated.stock ?? 0) }));
      }
      await queryClient.invalidateQueries({ queryKey: catalogQueryKey });
      toast.success(
        updatedStock <= 0
          ? `${updated.name} is now out of stock`
          : `${updated.name} is back in stock (${updatedStock} unit${updatedStock === 1 ? "" : "s"})`,
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDelete = async (product: AdminProduct) => {
    try {
      await deleteProduct(token, product.id);
      setProducts((list) => list.filter((item) => item.id !== product.id));
      if (editingId === product.id) resetForm();
      await queryClient.invalidateQueries({ queryKey: catalogQueryKey });
      toast.success(`${product.name} deleted`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((product) =>
      [product.name, product.slug, product.category, product.badge ?? ""].some((value) =>
        value.toLowerCase().includes(q),
      ),
    );
  }, [products, listSearch]);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      {/* Create / edit product form */}
      <section
        id="admin-product-form"
        className="scroll-mt-28 border border-border bg-surface-2/40 p-5 md:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="eyebrow text-gold">{editingId ? "Edit piece" : "New piece"}</p>
            <h2 className="mt-2 font-display text-2xl">
              {editingId ? "Update product" : "Create product"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Published products appear immediately in the shop, search and home page.
            </p>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className={smallButtonClass}>
              <X className="size-3.5" /> Cancel edit
            </button>
          )}
        </div>

        <form className="mt-6 space-y-6" onSubmit={handleSubmit} noValidate>
          {formError && (
            <p
              role="alert"
              className="border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
            >
              {formError}
            </p>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="admin-product-name" className={labelClass}>
                Product name *
              </label>
              <input
                id="admin-product-name"
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Ivory Zari Bridal Blouse"
                className={inputClass}
              />
              {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="admin-product-slug" className={labelClass}>
                Slug (URL) *
              </label>
              <input
                id="admin-product-slug"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  updateField("slug", e.target.value.toLowerCase());
                }}
                placeholder="ivory-zari-bridal-blouse"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">/product/{form.slug || "slug"}</p>
              {errors.slug && <p className="mt-1 text-xs text-destructive">{errors.slug}</p>}
            </div>

            <div>
              <label htmlFor="admin-product-category" className={labelClass}>
                Category *
              </label>
              <input
                id="admin-product-category"
                list="admin-category-options"
                value={form.category}
                onChange={(e) => updateField("category", e.target.value)}
                placeholder="Outerwear"
                className={inputClass}
              />
              <datalist id="admin-category-options">
                {CATEGORY_SUGGESTIONS.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
              {errors.category && (
                <p className="mt-1 text-xs text-destructive">{errors.category}</p>
              )}
            </div>

            <div>
              <label htmlFor="admin-product-price" className={labelClass}>
                Selling price (₹) *
              </label>
              <input
                id="admin-product-price"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => updateField("price", e.target.value)}
                placeholder="1890"
                className={inputClass}
              />
              {errors.price && <p className="mt-1 text-xs text-destructive">{errors.price}</p>}
            </div>

            <div>
              <label htmlFor="admin-product-compare" className={labelClass}>
                Compare-at price (₹)
              </label>
              <input
                id="admin-product-compare"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={form.compareAtPrice}
                onChange={(e) => updateField("compareAtPrice", e.target.value)}
                placeholder="Optional original price"
                className={inputClass}
              />
              {errors.compareAtPrice && (
                <p className="mt-1 text-xs text-destructive">{errors.compareAtPrice}</p>
              )}
            </div>

            <div>
              <label htmlFor="admin-product-badge" className={labelClass}>
                Badge
              </label>
              <input
                id="admin-product-badge"
                value={form.badge}
                onChange={(e) => updateField("badge", e.target.value)}
                placeholder="New, Best Seller, Limited..."
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="admin-product-stock" className={labelClass}>
                Stock quantity *
              </label>
              <input
                id="admin-product-stock"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={form.stock}
                onChange={(e) => updateField("stock", e.target.value)}
                className={inputClass}
              />
              {errors.stock && <p className="mt-1 text-xs text-destructive">{errors.stock}</p>}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="admin-product-description" className={labelClass}>
                Description *
              </label>
              <textarea
                id="admin-product-description"
                rows={3}
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="Describe the fabric, cut and craft..."
                className={inputClass}
              />
              {errors.description && (
                <p className="mt-1 text-xs text-destructive">{errors.description}</p>
              )}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="admin-product-details" className={labelClass}>
                Composition &amp; care (one per line)
              </label>
              <textarea
                id="admin-product-details"
                rows={3}
                value={form.details}
                onChange={(e) => updateField("details", e.target.value)}
                placeholder={"100% silk\nHand embroidered\nDry clean only"}
                className={inputClass}
              />
            </div>
          </div>

          {/* Main image */}
          <div className="border-t border-border pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={labelClass}>Main image *</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Upload a file (max 8MB) or paste an image URL.
                </p>
              </div>
              <label
                htmlFor="admin-main-image-file"
                className={cn(smallButtonClass, uploading === "main" && "pointer-events-none opacity-60")}
              >
                {uploading === "main" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                {uploading === "main" ? "Uploading..." : "Upload image"}
              </label>
              <input
                id="admin-main-image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                className="sr-only"
                onChange={handleMainFile}
                disabled={uploading !== null}
              />
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
              <div className="flex h-44 items-center justify-center overflow-hidden border border-border bg-background sm:h-40">
                {form.image ? (
                  <img
                    src={form.image}
                    alt="Main product preview"
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <ImagePlus className="size-6" />
                    <span className="text-[10px] uppercase tracking-widest">No image</span>
                  </div>
                )}
              </div>
              <div className="flex flex-col justify-center gap-3">
                <div>
                  <label htmlFor="admin-product-image-url" className={labelClass}>
                    Image URL
                  </label>
                  <input
                    id="admin-product-image-url"
                    value={form.image}
                    onChange={(e) => updateField("image", e.target.value)}
                    placeholder="/products/p-coat.jpg or https://..."
                    className={inputClass}
                  />
                </div>
                {form.image && (
                  <button
                    type="button"
                    onClick={() => updateField("image", "")}
                    className="self-start text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                  >
                    Remove main image
                  </button>
                )}
              </div>
            </div>
            {errors.image && <p className="mt-2 text-xs text-destructive">{errors.image}</p>}
          </div>

          {/* Gallery */}
          <div className="border-t border-border pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={labelClass}>Gallery images</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Add more views; the main image is included automatically.
                </p>
              </div>
              <label
                htmlFor="admin-gallery-image-file"
                className={cn(smallButtonClass, uploading === "gallery" && "pointer-events-none opacity-60")}
              >
                {uploading === "gallery" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                {uploading === "gallery" ? "Uploading..." : "Add images"}
              </label>
              <input
                id="admin-gallery-image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                multiple
                className="sr-only"
                onChange={handleGalleryFiles}
                disabled={uploading !== null}
              />
            </div>

            <div className="mt-3 flex gap-2">
              <input
                id="admin-product-gallery-url"
                value={galleryUrlDraft}
                onChange={(e) => setGalleryUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addGalleryUrl();
                  }
                }}
                placeholder="Paste gallery image URL"
                className={cn(inputClass, "mt-0 flex-1")}
              />
              <button type="button" onClick={addGalleryUrl} className={smallButtonClass}>
                <Link2 className="size-3.5" /> Add URL
              </button>
            </div>

            {form.gallery.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {form.gallery.map((url, index) => (
                  <div
                    key={`${url}-${index}`}
                    className="group relative aspect-[4/5] overflow-hidden border border-border bg-background"
                  >
                    <img src={url} alt={`Gallery view ${index + 1}`} className="size-full object-cover" />
                    <button
                      type="button"
                      aria-label={`Remove gallery image ${index + 1}`}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          gallery: prev.gallery.filter((_, i) => i !== index),
                        }))
                      }
                      className="absolute right-1 top-1 flex size-6 items-center justify-center border border-border bg-background/90 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Colours + sizes */}
          <div className="grid gap-6 border-t border-border pt-6 md:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>Colours *</p>
                <button type="button" onClick={addColor} className={smallButtonClass}>
                  <Plus className="size-3" /> Add colour
                </button>
              </div>
              <div className="mt-3 space-y-3">
                {form.colors.map((color, index) => {
                  const mainUploading =
                    uploadingColor?.index === index && uploadingColor.kind === "main";
                  const galleryUploading =
                    uploadingColor?.index === index && uploadingColor.kind === "gallery";
                  const anyUploading = uploading !== null || uploadingColor !== null;
                  return (
                    <div key={index} className="border border-border bg-background/40 p-3">
                      <div className="grid grid-cols-[44px_minmax(0,1fr)_36px] items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Colour ${index + 1} swatch`}
                          value={/^#[0-9a-fA-F]{6}$/.test(color.hex) ? color.hex : "#111111"}
                          onChange={(e) => updateColor(index, { hex: e.target.value })}
                          className="h-10 w-11 cursor-pointer border border-border bg-background p-1"
                        />
                        <input
                          aria-label={`Colour ${index + 1} name`}
                          value={color.name}
                          onChange={(e) => updateColor(index, { name: e.target.value })}
                          placeholder="Obsidian"
                          className="w-full border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-gold"
                        />
                        <button
                          type="button"
                          aria-label={`Remove colour ${index + 1}`}
                          onClick={() => removeColor(index)}
                          disabled={form.colors.length <= 1}
                          className="flex size-9 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-destructive hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>

                      {/* Colour main image */}
                      <div className="mt-3 border-t border-border pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            Colour main image
                          </p>
                          <label
                            htmlFor={`admin-color-main-file-${index}`}
                            className={cn(
                              smallButtonClass,
                              "px-2 py-1.5 text-[9px]",
                              (mainUploading || anyUploading) &&
                                "pointer-events-none opacity-50",
                            )}
                          >
                            {mainUploading ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Upload className="size-3" />
                            )}
                            {mainUploading ? "Uploading..." : "Upload"}
                          </label>
                          <input
                            id={`admin-color-main-file-${index}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                            className="sr-only"
                            onChange={(e) => void handleColorMainFile(index, e)}
                            disabled={anyUploading}
                          />
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-[64px_minmax(0,1fr)]">
                          <div className="flex h-20 w-16 items-center justify-center overflow-hidden border border-border bg-background">
                            {color.image ? (
                              <img
                                src={color.image}
                                alt={`${color.name || `Colour ${index + 1}`} main preview`}
                                className="size-full object-cover"
                              />
                            ) : (
                              <ImagePlus className="size-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex min-w-0 flex-col justify-center gap-2">
                            <input
                              aria-label={`Colour ${index + 1} main image URL`}
                              value={color.image}
                              onChange={(e) => updateColor(index, { image: e.target.value })}
                              placeholder="Main image URL"
                              className={cn(inputClass, "mt-0 py-2 text-xs")}
                            />
                            {color.image && (
                              <button
                                type="button"
                                onClick={() => updateColor(index, { image: "" })}
                                className="self-start text-[9px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                              >
                                Remove main image
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Colour gallery images */}
                      <div className="mt-3 border-t border-border pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            Other images
                          </p>
                          <label
                            htmlFor={`admin-color-gallery-file-${index}`}
                            className={cn(
                              smallButtonClass,
                              "px-2 py-1.5 text-[9px]",
                              (galleryUploading || anyUploading) &&
                                "pointer-events-none opacity-50",
                            )}
                          >
                            {galleryUploading ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Plus className="size-3" />
                            )}
                            {galleryUploading ? "Uploading..." : "Add images"}
                          </label>
                          <input
                            id={`admin-color-gallery-file-${index}`}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                            multiple
                            className="sr-only"
                            onChange={(e) => void handleColorGalleryFiles(index, e)}
                            disabled={anyUploading}
                          />
                        </div>
                        <div className="mt-2 flex gap-2">
                          <input
                            aria-label={`Colour ${index + 1} other image URL`}
                            value={colorUrlDrafts[index] ?? ""}
                            onChange={(e) =>
                              setColorUrlDrafts((prev) => ({
                                ...prev,
                                [index]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addColorGalleryUrl(index);
                              }
                            }}
                            placeholder="Paste other image URL"
                            className={cn(inputClass, "mt-0 flex-1 py-2 text-xs")}
                          />
                          <button
                            type="button"
                            onClick={() => addColorGalleryUrl(index)}
                            className={cn(smallButtonClass, "px-2 py-1.5 text-[9px]")}
                          >
                            <Link2 className="size-3" /> Add
                          </button>
                        </div>
                        {color.gallery.length > 0 && (
                          <div className="mt-2 grid grid-cols-4 gap-2">
                            {color.gallery.map((url, urlIndex) => (
                              <div
                                key={`${url}-${urlIndex}`}
                                className="group relative aspect-[4/5] overflow-hidden border border-border bg-background"
                              >
                                <img
                                  src={url}
                                  alt={`${color.name || `Colour ${index + 1}`} image ${urlIndex + 1}`}
                                  className="size-full object-cover"
                                />
                                <button
                                  type="button"
                                  aria-label={`Remove colour ${index + 1} image ${urlIndex + 1}`}
                                  onClick={() =>
                                    updateColor(index, {
                                      gallery: color.gallery.filter((_, i) => i !== urlIndex),
                                    })
                                  }
                                  className="absolute right-1 top-1 flex size-5 items-center justify-center border border-border bg-background/90 text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                                >
                                  <X className="size-2.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {errors.colors && <p className="mt-1 text-xs text-destructive">{errors.colors}</p>}
            </div>

            <div>
              <label htmlFor="admin-product-sizes" className={labelClass}>
                Sizes * (comma separated)
              </label>
              <input
                id="admin-product-sizes"
                value={form.sizes}
                onChange={(e) => updateField("sizes", e.target.value)}
                placeholder="XS, S, M, L, XL"
                className={inputClass}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {parseSizes(form.sizes).map((size) => (
                  <span
                    key={size}
                    className="border border-border px-2.5 py-1 text-[10px] uppercase tracking-widest text-muted-foreground"
                  >
                    {size}
                  </span>
                ))}
              </div>
              {errors.sizes && <p className="mt-1 text-xs text-destructive">{errors.sizes}</p>}
            </div>
          </div>

          {/* Visibility */}
          <div className="flex flex-wrap gap-6 border-t border-border pt-6">
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                id="admin-product-active"
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => updateField("isActive", e.target.checked)}
                className="size-4 accent-gold"
              />
              <span>
                Published
                <span className="block text-[11px] text-muted-foreground">
                  Visible on the storefront
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                id="admin-product-featured"
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => updateField("isFeatured", e.target.checked)}
                className="size-4 accent-gold"
              />
              <span>
                Featured
                <span className="block text-[11px] text-muted-foreground">
                  Highlight in curated edits
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-border pt-6">
            <button
              id="admin-product-submit"
              type="submit"
              disabled={saving || uploading !== null}
              className="inline-flex cursor-pointer items-center gap-2 bg-gold px-7 py-3.5 font-display text-[0.7rem] uppercase tracking-[0.3em] text-background transition-colors hover:bg-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : editingId ? (
                <Save className="size-4" />
              ) : (
                <Plus className="size-4" />
              )}
              {saving
                ? "Saving..."
                : editingId
                  ? "Update product"
                  : "Publish product"}
            </button>
            {!editingId && (
              <button type="button" onClick={resetForm} className={smallButtonClass}>
                Clear form
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Inventory / catalogue list */}
      <section className="border border-border bg-surface-2/40 p-5 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="eyebrow text-gold">Catalogue</p>
            <h2 className="mt-2 font-display text-2xl">Inventory</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {products.length} product{products.length === 1 ? "" : "s"} · edit prices, stock or
              product details.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadProducts()}
            disabled={listLoading}
            className={smallButtonClass}
          >
            {listLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Check className="size-3.5" />
            )}
            Refresh
          </button>
        </div>

        <div className="relative mt-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
            placeholder="Search by name, slug or category..."
            aria-label="Search inventory"
            className="w-full border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-gold"
          />
        </div>

        {listError && (
          <p role="alert" className="mt-4 border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            {listError}
          </p>
        )}

        {listLoading && products.length === 0 ? (
          <div className="mt-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer h-24 w-full" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="mt-6 border border-dashed border-border p-10 text-center">
            <p className="font-display text-lg">
              {products.length === 0 ? "No products yet" : "Nothing matches"}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {products.length === 0
                ? "Create your first product using the form."
                : "Try a different search term."}
            </p>
          </div>
        ) : (
          <div data-lenis-prevent className="mt-5 max-h-[70vh] space-y-3 overflow-y-auto pr-1">
            {filteredProducts.map((product) => {
              const active = product.isActive !== false;
              const outOfStock = Number(product.stock ?? 0) <= 0;
              const isDeleting = confirmDeleteId === product.id;
              return (
                <article
                  key={product.id}
                  className={cn(
                    "border border-border bg-background/60 p-3 transition-colors",
                    editingId === product.id ? "border-gold/60" : "hover:border-gold/30",
                  )}
                >
                  <div className="flex gap-3">
                    <div className="h-20 w-16 shrink-0 overflow-hidden border border-border bg-surface-2">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className={cn("size-full object-cover", outOfStock && "opacity-60 grayscale")}
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-sm">{product.name}</h3>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            /{product.slug}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 border px-2 py-0.5 text-[9px] uppercase tracking-widest",
                            active && !outOfStock
                              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                              : active && outOfStock
                                ? "border-amber-400/50 bg-amber-400/10 text-amber-300"
                                : "border-border bg-foreground/5 text-muted-foreground",
                          )}
                        >
                          {!active ? "Hidden" : outOfStock ? "Out of stock" : "Live"}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="font-display text-sm text-foreground">
                          {formatPrice(product.price)}
                        </span>
                        <span>{product.category}</span>
                        <span className={cn(outOfStock && "text-amber-300")}>
                          Stock: {product.stock ?? 0}
                        </span>
                        {product.badge && <span className="text-gold">{product.badge}</span>}
                      </div>
                    </div>
                  </div>

                  {isDeleting ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-destructive/30 pt-3">
                      <p className="text-xs text-destructive">
                        Delete “{product.name}” permanently?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void confirmDelete(product)}
                          className="cursor-pointer border border-destructive bg-destructive/15 px-3 py-1.5 text-[10px] uppercase tracking-widest text-destructive hover:bg-destructive/25"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className={smallButtonClass}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={() => startEdit(product)}
                        className={smallButtonClass}
                        aria-label={`Edit ${product.name}`}
                      >
                        <Pencil className="size-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleStock(product)}
                        disabled={togglingId === product.id}
                        className={cn(
                          smallButtonClass,
                          outOfStock &&
                            "border-amber-400/50 text-amber-300 hover:border-amber-300 hover:text-amber-200",
                        )}
                        aria-label={
                          outOfStock
                            ? `Mark ${product.name} back in stock`
                            : `Mark ${product.name} out of stock`
                        }
                      >
                        {togglingId === product.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : outOfStock ? (
                          <PackageCheck className="size-3.5" />
                        ) : (
                          <PackageX className="size-3.5" />
                        )}
                        {outOfStock ? "Back in stock" : "Out of stock"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(product.id)}
                        className={cn(
                          smallButtonClass,
                          "ml-auto hover:border-destructive hover:text-destructive",
                        )}
                        aria-label={`Delete ${product.name}`}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
