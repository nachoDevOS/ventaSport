/**
 * TIPOS DE LA TIENDA: datos que envían los controladores de app/Http/Controllers/Admin/
 * (productos, compras, inventario, caja, ventas, reportes).
 * Los montos llegan como texto ("12.50") porque Laravel los manda así: se muestran con money().
 */

/** Opción simple de un selector (sucursales, proveedores…). */
export interface Option {
    id: number;
    name: string;
}

/** Usuario resumido (quién registró, anuló…). */
export interface UserRef {
    id: number;
    name: string;
}

export interface ColorOption extends Option {
    /** Color de la muestra: #RRGGBB */
    hex: string | null;
}

/** Filtros comunes de las listas (viajan en la URL). */
export interface ListFilters {
    search?: string;
    branch?: string;
    status?: string;
    from?: string;
    to?: string;
    per_page?: string;
    [key: string]: string | undefined;
}

/* ───────────────────────── PRODUCTOS E INVENTARIO ───────────────────────── */

/** Una talla y color de un producto en el buscador. Ver ProductService::search. */
// "type" (no "interface") porque el carrito del punto de venta lo guarda en useForm de Inertia
export type VariantLookup = {
    id: number;
    size: string | null;
    size_order: number | null;
    color: string | null;
    hex: string | null;
    sku: string;
    barcode: string | null;
    price: number;
    /** Unidades en la sucursal donde se busca */
    stock: number;
    /** Costo promedio en la sucursal (solo en compras y ajustes: admin.products.search) */
    cost?: number | null;
};

/** Producto del buscador con sus tallas y colores. */
export type ProductLookup = {
    id: number;
    name: string;
    type: string;
    image: string | null;
    category: string | null;
    brand: string | null;
    sport: string | null;
    team: string | null;
    gender: string | null;
    /** Se escaneó el código de esta talla: se agrega directo */
    scanned_variant_id: number | null;
    /** Suma de todas las tallas en la sucursal */
    stock: number;
    variants: VariantLookup[];
};

/** Talla y color tal como la guarda la base (App\Models\ProductVariant). */
export interface Variant {
    id: number;
    sku: string;
    barcode: string | null;
    sale_price: string;
    is_active: boolean;
    product: { id: number; name: string; type?: string; image: string | null; min_stock?: number; brand?: Option | null; category?: Option | null };
    size: Option | null;
    color: ColorOption | null;
}

/** Fila de la lista de inventario: una talla con su existencia en la sucursal. */
export interface InventoryVariant extends Variant {
    stock: number | string | null;
    unit_cost: number | string | null;
}

export interface StockMovementRow {
    id: number;
    type: string;
    type_label: string;
    quantity: number;
    balance: number;
    unit_cost: string | number | null;
    note: string | null;
    created_at: string;
    user: string | null;
    document: string | null;
}

/* ───────────────────────── COMPRAS ───────────────────────── */

export interface PurchaseItem {
    id: number;
    quantity: number;
    unit_cost: string;
    subtotal: string;
    variant: Variant;
}

export interface Purchase {
    id: number;
    number: string;
    invoice_number: string | null;
    purchased_at: string;
    total: string;
    status: 'registrada' | 'anulada';
    note: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    created_at: string;
    items_count?: number;
    units?: number | string | null;
    branch: Option;
    supplier: (Option & { nit?: string | null; phone?: string | null }) | null;
    registered_by?: UserRef | null;
    cancelled_by?: UserRef | null;
    items?: PurchaseItem[];
}

/* ───────────────────────── CAJA ───────────────────────── */

export interface CashMovement {
    id: number;
    type: 'ingreso' | 'egreso';
    /** De dónde sale o adónde entra: lo de QR no toca el efectivo de la caja. */
    method: 'efectivo' | 'qr';
    amount: string;
    reason: string;
    created_at: string;
}

export interface CashSession {
    id: number;
    status: 'abierta' | 'pendiente' | 'cerrada';
    opened_at: string;
    closed_at: string | null;
    opening_amount: string;
    expected_amount: string | null;
    counted_amount: string | null;
    difference: string | null;
    close_note: string | null;
    review_note: string | null;
    reviewed_at: string | null;
    cash_register: Option;
    branch: Option;
    user?: UserRef;
    reviewed_by?: UserRef | null;
    movements?: CashMovement[];
}

/**
 * Resumen del turno (CashService::summary). by_method: solo lo cobrado en ventas.
 * income / expense: solo los de efectivo. qr_balance = ventas por QR + qr_income − qr_expense.
 * expected = null cuando el cajero no debe ver el efectivo esperado (config/tienda.php → show_expected_cash).
 */
export interface CashSummary {
    opening: number;
    cash_sales: number;
    income: number;
    expense: number;
    expected: number | null;
    qr_income: number;
    qr_expense: number;
    qr_balance: number;
    sales_count: number;
    sales_total: number;
    by_method: Record<string, number>;
}

/** Turno abierto del usuario para el botón "Mi caja" de la barra superior (HandleInertiaRequests::openCash). */
export interface OpenCash {
    id: number;
    register: string;
    branch: string;
    opened_at: string;
    summary: CashSummary;
    payment_methods: Record<string, string>;
    movement_types: Record<string, string>;
    movement_methods: Record<string, string>;
}

/* ───────────────────────── VENTAS ───────────────────────── */

export interface SalePayment {
    id: number;
    method: string;
    amount: string;
    reference?: string | null;
}

export interface SaleItem {
    id: number;
    quantity: number;
    unit_price: string;
    total: string;
    unit_cost: string | null;
    variant: Variant;
}

export interface Sale {
    id: number;
    number: string;
    /** Suma de los productos */
    subtotal: string;
    /** Descuento general en Bs */
    discount: string;
    discount_reason: string | null;
    total: string;
    cash_received: string;
    change: string;
    status: 'completada' | 'anulada';
    customer_name: string | null;
    customer_document: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    created_at: string;
    branch: Option & { address?: string | null; phone?: string | null };
    registered_by?: UserRef | null;
    /** Rol de quien vendió al momento de la venta */
    registerRole?: string | null;
    cancelled_by?: UserRef | null;
    payments: SalePayment[];
    items?: SaleItem[];
    cash_session?: { id: number; status: string; cash_register?: Option | null };
}
