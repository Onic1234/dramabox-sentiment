export type BackendSentimentLabel = 'Positif' | 'Netral' | 'Negatif';

export interface HealthCheckResponse {
  status: string;
  model: string;
  device: string;
}

export interface PredictResponse {
  text: string;
  sentiment: BackendSentimentLabel;
  score_100: number;
  polarity: number;
  confidence: number;
  scores: {
    positif: number;
    netral: number;
    negatif: number;
  };
  raw_probs: {
    negatif: number;
    positif: number;
  };
}

export class SentimentApiError extends Error {
  status?: number;
  isNetworkError: boolean;

  constructor(message: string, options?: { status?: number; isNetworkError?: boolean }) {
    super(message);
    this.name = 'SentimentApiError';
    this.status = options?.status;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  const base = configured || 'http://127.0.0.1:8000';
  return base.replace(/\/+$/, '');
}

export async function checkBackendHealth(
  signal?: AbortSignal
): Promise<HealthCheckResponse> {
  const baseUrl = getApiBaseUrl();

  try {
    const response = await fetch(`${baseUrl}/`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });

    if (!response.ok) {
      throw new SentimentApiError(
        `Backend mengembalikan status HTTP ${response.status}.`,
        { status: response.status }
      );
    }

    const data = (await response.json()) as HealthCheckResponse;
    return data;
  } catch (err) {
    if (err instanceof SentimentApiError) {
      throw err;
    }
    throw new SentimentApiError(
      `Tidak dapat terhubung ke backend FastAPI di ${baseUrl}. Pastikan server backend sedang berjalan.`,
      { isNetworkError: true }
    );
  }
}

export async function predictSentiment(text: string): Promise<PredictResponse> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new SentimentApiError(
      'Teks ulasan tidak boleh kosong. Masukkan ulasan Dramabox terlebih dahulu.',
      { status: 400 }
    );
  }

  const baseUrl = getApiBaseUrl();

  try {
    const response = await fetch(`${baseUrl}/predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: trimmed }),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const detail =
        payload && typeof payload === 'object' && 'detail' in payload && typeof payload.detail === 'string'
          ? payload.detail
          : `Permintaan analisis gagal (HTTP ${response.status}).`;
      throw new SentimentApiError(detail, { status: response.status });
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.score_100 !== 'number' ||
      typeof payload.sentiment !== 'string' ||
      !payload.scores
    ) {
      throw new SentimentApiError(
        'Format respons dari backend tidak sesuai spesifikasi.'
      );
    }

    return payload as PredictResponse;
  } catch (err) {
    if (err instanceof SentimentApiError) {
      throw err;
    }
    throw new SentimentApiError(
      `Backend FastAPI (${baseUrl}) tidak aktif atau tidak dapat dijangkau. Pastikan server sudah berjalan lalu coba lagi.`,
      { isNetworkError: true }
    );
  }
}
