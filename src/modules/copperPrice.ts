export function getPriceTrend(serie: PricePoint[]): string {
    if (serie.length < 2) return "0.00%";

    const firstPrice = serie[serie.length - 1]?.valor;
    const lastPrice = serie[0]?.valor;
    const change = ((lastPrice! - firstPrice!) / firstPrice!) * 100;
    const sign = change >= 0 ? "▲ +" : "▼ ";

    return `${sign}${change.toFixed(2)}%`;
}

import axios from "axios"
import { isCopperPriceResponse, type CopperData, type PricePoint } from "./CopperData";

export const PriceClient = {
    async getCopperData(): Promise<CopperData> {
        try {
            const response = await axios({
                method: 'get',
                url: 'https://findic.cl/api/libra_cobre',
            })

            const data = response.data

            if (!isCopperPriceResponse(data)) {
                throw new Error('Api Error!')
            }

            return data

        } catch (error) {
            if (axios.isAxiosError(error)) {
                throw new Error(`HTTP Error: ${error.response?.status} - ${error.message}`);
            }
            throw error;
        }
    }
}

