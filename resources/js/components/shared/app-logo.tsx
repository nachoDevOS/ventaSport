/**
 * LOGO y nombre del sistema (menú lateral y login). Para usar tu propio logo, guarda la imagen en public/images/
 * (cuadrada, ideal 256×256 px, PNG con fondo transparente) y escribe su ruta en LOGO_SRC.
 */
import { Shirt } from 'lucide-react';

export const APP_NAME = 'VentaSport';

// Ej: '/images/logo.png'. null = se muestra la camiseta
const LOGO_SRC: string | null = null;

/** Solo el logo cuadrado (se usa en el menú lateral y en el login). */
export function AppLogoMark({ className = '' }: { className?: string }) {
    if (LOGO_SRC) {
        return <img src={LOGO_SRC} alt="Logo" className={`aspect-square size-8 shrink-0 rounded-lg object-contain ${className}`} />;
    }

    return (
        <div className={`logo-mark flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg text-white ${className}`}>
            <Shirt className="size-[58%]" strokeWidth={2.25} />
        </div>
    );
}

/** Logo + nombre del sistema (arriba del menú lateral). */
export default function AppLogo() {
    return (
        <>
            <AppLogoMark />
            <div className="ml-1 grid flex-1 text-left text-sm">
                <span className="font-display mb-0.5 truncate leading-none font-semibold">{APP_NAME}</span>
                <span className="text-sidebar-foreground/60 truncate text-xs">Inventario y ventas</span>
            </div>
        </>
    );
}
