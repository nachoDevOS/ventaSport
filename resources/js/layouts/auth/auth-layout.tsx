/**
 * MARCO DE LOGIN / REGISTRO / RECUPERAR CONTRASEÑA: mitad izquierda con la marca (siempre oscura) y mitad derecha con el formulario.
 */
import { APP_NAME, AppLogoMark } from '@/components/shared/app-logo';
import { DevelopedBy } from '@/components/shared/developed-by';
import { FlashToast } from '@/components/shared/flash-toast';
import { Link } from '@inertiajs/react';
import { Shirt, ShoppingCart, Wallet } from 'lucide-react';

interface AuthLayoutProps {
    children: React.ReactNode;
    title?: string;
    description?: string;
}

// Lo que trae el sistema (lado izquierdo)
const features = [
    { icon: Shirt, title: 'Stock por talla y color', text: 'Sabes qué queda de cada prenda en cada sucursal.' },
    { icon: ShoppingCart, title: 'Ventas rápidas', text: 'Busca o escanea, cobra en efectivo, QR o mixto e imprime el ticket.' },
    { icon: Wallet, title: 'Caja que cuadra', text: 'Abre y cierra con un solo monto. El sistema calcula la diferencia.' },
];

export default function AuthLayout({ children, title, description }: AuthLayoutProps) {
    return (
        <div className="bg-background grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* Lado izquierdo: la marca (siempre oscuro) */}
            <div className="dark bg-sidebar text-sidebar-foreground relative hidden flex-col justify-between border-r p-10 lg:flex xl:p-12">
                <Link href={route('home')} className="flex items-center gap-3 text-white">
                    <AppLogoMark className="size-9" />
                    <span className="font-display text-base font-semibold">{APP_NAME}</span>
                </Link>

                <div className="max-w-md space-y-10">
                    <h2 className="font-display text-[2rem] leading-[1.15] font-semibold text-balance text-white">
                        Uniformes y accesorios deportivos: inventario y ventas en un solo lugar.
                    </h2>
                    <ul className="space-y-6">
                        {features.map(({ icon: Icon, title, text }) => (
                            <li key={title} className="flex gap-4">
                                <span className="border-sidebar-border text-sidebar-primary flex size-9 shrink-0 items-center justify-center rounded-lg border">
                                    <Icon className="size-4" />
                                </span>
                                <div className="space-y-0.5">
                                    <p className="text-sm font-medium text-white">{title}</p>
                                    <p className="text-sidebar-foreground/70 text-sm leading-relaxed">{text}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>

                <p className="text-sidebar-foreground/50 text-xs">
                    © {new Date().getFullYear()} {APP_NAME}
                </p>
            </div>

            {/* Lado derecho: el formulario (login, registro…) llega como children */}
            <div className="flex items-center justify-center p-6 sm:p-10">
                <div className="w-full max-w-sm space-y-8">
                    <Link href={route('home')} className="flex items-center gap-3 lg:hidden">
                        <AppLogoMark className="size-9" />
                        <span className="font-display text-base font-semibold">{APP_NAME}</span>
                    </Link>
                    <div className="space-y-1.5">
                        <h1 className="font-display text-2xl font-semibold">{title}</h1>
                        <p className="text-muted-foreground text-sm">{description}</p>
                    </div>
                    {children}
                    <DevelopedBy />
                </div>
            </div>
            <FlashToast />
        </div>
    );
}
