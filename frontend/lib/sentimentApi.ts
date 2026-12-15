export type BackendSentimentLabel = 'Positif' | 'Netral' | 'Negatif';

export interface HealthCheckResponse {
  status: 'ready' | 'offline';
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

  constructor(
    message: string,
    options?: { status?: number; isNetworkError?: boolean }
  ) {
    super(message);
    this.name = 'SentimentApiError';
    this.status = options?.status;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

export async function checkBackendHealth(
  signal?: AbortSignal
): Promise<HealthCheckResponse> {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal,
    });

    if (!response.ok) {
      return { status: 'offline' };
    }

    const data = (await response.json()) as Partial<HealthCheckResponse>;
    return {
      status: data?.status === 'ready' ? 'ready' : 'offline',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { status: 'offline' };
  }
}

export const checkHealth = checkBackendHealth;

export async function predictSentiment(text: string): Promise<PredictResponse> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new SentimentApiError(
      'Teks ulasan tidak boleh kosong. Masukkan ulasan Dramabox terlebih dahulu.',
      { status: 400 }
    );
  }

  try {
    const response = await fetch('/api/predict', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: trimmed }),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const message =
        payload &&
        typeof payload === 'object' &&
        'error' in payload &&
        typeof payload.error === 'string'
          ? payload.error
          : `Permintaan analisis gagal (HTTP ${response.status}).`;

      throw new SentimentApiError(message, {
        status: response.status,
        isNetworkError: response.status >= 500,
      });
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.score_100 !== 'number' ||
      typeof payload.sentiment !== 'string' ||
      !payload.scores
    ) {
      throw new SentimentApiError(
        'Format respons dari layanan analisis tidak sesuai spesifikasi.'
      );
    }

    return payload as PredictResponse;
  } catch (err) {
    if (err instanceof SentimentApiError) {
      throw err;
    }
    throw new SentimentApiError(
      'Tidak dapat terhubung ke layanan analisis sentimen. Periksa koneksi Anda lalu coba lagi.',
      { isNetworkError: true }
    );
  }
}

export const analyzeSentiment = predictSentiment;
