import {
  Injectable, Logger, HttpException, HttpStatus,
  NotFoundException, BadRequestException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

/** Ringkasan produk dari Product Service. */
export interface ProductAvailability {
  id: number;
  name: string;
  price: number;
  stock: number;
}

export interface DependencyHealth {
  status: 'up' | 'down';
  responseTimeMs: number;
  error?: string;
}

const RETRYABLE_CODES = ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN'];
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 300;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function errorCode(error: unknown): string | undefined {
  const e = error as AxiosError & { cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

/** Mengambil pesan error dari body error NestJS ({ statusCode, message, error }). */
function upstreamMessage(error: AxiosError): string | undefined {
  const data = error.response?.data as { message?: string | string[] } | undefined;
  if (!data?.message) return undefined;
  return Array.isArray(data.message) ? data.message.join('; ') : data.message;
}

/**
 * ProductClientService: seluruh komunikasi Order Service -> Product Service.
 * Setiap HTTP call memakai try-catch, dicatat di log, dan error-nya dipetakan:
 *   404 -> 404, 400 -> 400, 5xx -> 502, service mati -> 503, timeout -> 504.
 */
@Injectable()
export class ProductClientService {
  private readonly logger = new Logger(ProductClientService.name);

  constructor(private readonly httpService: HttpService) { }

  /** Request dengan retry (maks. 3 percobaan, hanya untuk kegagalan koneksi). */
  private async request(method: 'get' | 'post', url: string, body?: unknown): Promise<unknown> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const startedAt = Date.now();
      const label = `${method.toUpperCase()} ${url}`;
      try {
        this.logger.log(`[REQUEST] ${label} (percobaan ${attempt}/${MAX_ATTEMPTS})`);
        const response = await firstValueFrom(
          method === 'get' ? this.httpService.get(url) : this.httpService.post(url, body),
        );
        this.logger.log(`[RESPONSE] ${label} -> ${response.status} (${Date.now() - startedAt} ms)`);
        // Product Service membungkus response: { statusCode, message, data, timestamp }
        const payload = response.data as { data?: unknown };
        return payload?.data ?? payload;
      } catch (error) {
        const axiosError = error as AxiosError;
        const code = errorCode(error);
        const outcome = axiosError.response?.status ?? code ?? 'UNKNOWN';
        this.logger.warn(`[ERROR] ${label} -> ${outcome} (${Date.now() - startedAt} ms)`);

        const retryable = !axiosError.response && !!code && RETRYABLE_CODES.includes(code);
        if (!retryable || attempt === MAX_ATTEMPTS) {
          throw this.toHttpException(axiosError);
        }
        await sleep(RETRY_DELAY_MS);
      }
    }
    throw new Error('Tidak seharusnya sampai di sini');
  }

  private toHttpException(error: AxiosError): HttpException {
    const code = errorCode(error);
    if (error.response) {
      const status = error.response.status;
      const message = upstreamMessage(error);
      if (status === 404) return new NotFoundException(message ?? 'Produk tidak ditemukan');
      if (status === 400) return new BadRequestException(message ?? 'Permintaan ke Product Service tidak valid');
      if (status >= 500) {
        return new HttpException('Product Service mengalami error internal', HttpStatus.BAD_GATEWAY);
      }
      return new HttpException(message ?? 'Product Service menolak permintaan', status);
    }
    if (code && RETRYABLE_CODES.includes(code)) {
      return new HttpException('Product Service sedang tidak tersedia', HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
      return new HttpException('Product Service timeout', HttpStatus.GATEWAY_TIMEOUT);
    }
    return new HttpException('Gagal berkomunikasi dengan Product Service', HttpStatus.BAD_GATEWAY);
  }

  /** GET /products/:id/availability -> stok dan harga produk. */
  async getAvailability(productId: number): Promise<ProductAvailability> {
    return (await this.request('get', `/products/${productId}/availability`)) as ProductAvailability;
  }

  /** POST /products/:id/reduce-stock -> mengurangi stok produk. */
  async reduceStock(productId: number, quantity: number): Promise<ProductAvailability> {
    return (await this.request('post', `/products/${productId}/reduce-stock`, {
      quantity,
    })) as ProductAvailability;
  }

  /** Health check koneksi ke Product Service. */
  async checkHealth(): Promise<DependencyHealth> {
    const startedAt = Date.now();
    try {
      await firstValueFrom(this.httpService.get('/', { timeout: 2000 }));
      return { status: 'up', responseTimeMs: Date.now() - startedAt };
    } catch (error) {
      return {
        status: 'down',
        responseTimeMs: Date.now() - startedAt,
        error: errorCode(error) ?? (error as Error).message,
      };
    }
  }
}
