import axios from "axios"
import { isCopperPriceResponse, type CopperData } from "./CopperData";

/** A source of copper price data. Lets callers inject stubs in tests. */
export interface PriceSource {
    getCopperData(): Promise<CopperData>;
}

export const PriceClient: PriceSource = {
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

