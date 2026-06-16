import { Database } from "bun:sqlite";
import { CopperDb } from "../src/modules/copperdb";
import type { PriceSource } from "../src/modules/copperPrice";
import type { CopperData, PricePoint } from "../src/modules/CopperData";

/** A stub price source that returns a fixed series (empty by default). */
export function makeSource(serie: PricePoint[] = []): PriceSource {
    return {
        getCopperData: async (): Promise<CopperData> => ({
            version: "test",
            autor: "test",
            codigo: "test",
            nombre: "test",
            unidad_medida: "USD/lb",
            serie,
        }),
    };
}

export const emptySource = makeSource();

/** A CopperDb backed by a fresh in-memory database and a stub price source. */
export function memDb(source: PriceSource = emptySource): CopperDb {
    return new CopperDb({ database: new Database(":memory:"), priceSource: source });
}

/** A YYYY-MM-DD date string, `offsetDays` before today (UTC). */
export function utcDate(offsetDays = 0): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - offsetDays);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * A chronological series of `n` points ending today, starting at `basePrice`
 * and increasing by `step` each day.
 */
export function makeSeries(n: number, basePrice: number, step: number): PricePoint[] {
    const points: PricePoint[] = [];
    for (let i = n - 1; i >= 0; i--) {
        points.push({ fecha: utcDate(i), valor: basePrice + (n - 1 - i) * step });
    }
    return points;
}

function pad(n: number): string {
    return String(n).padStart(2, "0");
}
