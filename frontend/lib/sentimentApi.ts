import { Client } from '@gradio/client';

export type BackendSentimentLabel = 'Positif' | 'Netral' | 'Negatif';

export interface HealthCheckResponse {
  status: 'ready' | 'offline';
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

const SPACE_ID =
  process.env.NEXT_PUBLIC_HF_SPACE?.trim() || 'Onic17/dramabox-sentiment-api';

let clientPromise: Promise<Client> | null = null;

function getGradioClient(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = Client.connect(SPACE_ID).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

export async function checkBackendHealth(
  signal?: AbortSignal
): Promise<HealthCheckResponse> {
  try {
    await getGradioClient();

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    return {
      status: 'ready',
      model: 'Onic17/xlmr-dramabox-sentiment',
      device: 'huggingface-space',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      status: 'offline',
      model: 'Onic17/xlmr-dramabox-sentiment',
      device: 'huggingface-space',
    };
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

  try {
    const client = await getGradioClient();
    const result = await client.predict('/predict', { text: trimmed });
    const rawFirst = (result.data as unknown[])?.[0];
    const data =
      typeof rawFirst === 'string'
        ? (JSON.parse(rawFirst) as PredictResponse)
        : (rawFirst as PredictResponse | undefined);

    if (
      !data ||
      typeof data !== 'object' ||
      typeof data.score_100 !== 'number' ||
      typeof data.sentiment !== 'string' ||
      !data.scores
    ) {
      throw new SentimentApiError(
        'Format respons dari Hugging Face Space tidak sesuai spesifikasi.'
      );
    }

    return data;
  } catch (err) {
    if (err instanceof SentimentApiError) {
      throw err;
    }
    // Reset cached client so next request retries fresh connection
    clientPromise = null;
    throw new SentimentApiError(
      `Tidak dapat terhubung ke Hugging Face Space (${SPACE_ID}). Pastikan Space sedang aktif lalu coba lagi.`,
      { isNetworkError: true }
    );
  }
}
