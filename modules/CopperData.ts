export interface CopperData {
    version: string;
    autor: string;
    codigo: string;
    nombre: string;
    unidad_medida: string;
    serie: PricePoint[];
}

export interface PricePoint {
    fecha: string;
    valor: number;
}

export function isPricePoint(obj: any): obj is PricePoint {
    return (
        obj !== null &&
        typeof obj === 'object' &&
        typeof obj.fecha === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(obj.fecha) &&
        typeof obj.valor === 'number' &&
        !isNaN(obj.valor)
    );
}

export function isCopperPriceResponse(obj: any): obj is CopperData {
    if (!obj || typeof obj !== 'object') return false;

    if (typeof obj.version !== 'string') return false;
    if (typeof obj.autor !== 'string') return false;
    if (typeof obj.codigo !== 'string') return false;
    if (typeof obj.nombre !== 'string') return false;
    if (typeof obj.unidad_medida !== 'string') return false;

    if (!Array.isArray(obj.serie)) return false;

    if (obj.serie.length === 0) return false;

    return obj.serie.every(isPricePoint);
}
