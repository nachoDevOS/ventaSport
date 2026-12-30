/**
 * TIPOS DEL DASHBOARD: datos que envía app/Services/DashboardMetrics.php
 */
import { type User } from '@/types';

/** Números de las 4 tarjetas de usuarios. */
export interface DashboardStats {
    total: number;
    active: number;
    verified: number;
    newThisMonth: number;
    growth: number | null;
    onlineToday: number;
}

/** Un punto del gráfico de registros (uno por mes). */
export interface MonthlyRegistration {
    month: string;
    total: number;
}

/** Cuántas cuentas tiene cada rol. */
export interface RoleCount {
    role: string;
    total: number;
}

export type RecentUser = Pick<User, 'id' | 'name' | 'email' | 'avatar' | 'role' | 'is_active' | 'created_at'>;

/** Bloque de usuarios (permiso usuarios.ver). */
export interface DashboardUsers {
    stats: DashboardStats;
    monthly: MonthlyRegistration[];
    roles: RoleCount[];
    recentUsers: RecentUser[];
}

/** Un día del período: los días sin ventas también vienen, con total 0. */
export interface DailySale {
    day: string;
    total: number;
    /** Venta menos el costo de lo vendido ese día */
    profit: number;
    count: number;
}

/** Una venta del listado en vivo. */
export interface RecentSale {
    id: number;
    number: string | null;
    total: number;
    branch: string;
    seller: string | null;
    created_at: string;
}

/** Ventas en un día de la semana (1 = lunes) y una hora (0-23). */
export interface HourlySale {
    weekday: number;
    hour: number;
    count: number;
}

/** Bloque de ventas (permiso reportes.ver). Las variaciones en null no tienen con qué compararse. */
export interface DashboardSales {
    summary: {
        today: number;
        today_count: number;
        today_trend: number | null;
        revenue: number;
        revenue_trend: number | null;
        count: number;
        profit: number;
        margin: number | null;
        average_ticket: number;
        cancelled: number;
    };
    daily: DailySale[];
    hours: HourlySale[];
    topProducts: { id: number; name: string; units: number; revenue: number }[];
    payments: { method: string; label: string; total: number }[];
    categories: { name: string; total: number }[];
    recentSales: RecentSale[];
    branches: { name: string; count: number; total: number }[];
}

export interface LowStockItem {
    /** Id de la variante (talla y color) */
    id: number;
    branch_id: number;
    name: string;
    branch: string;
    stock: number;
    min_stock: number;
}

/** Bloque de stock (permiso inventario.ver). */
export interface DashboardInventory {
    value: number;
    lowStock: { count: number; items: LowStockItem[] };
}
