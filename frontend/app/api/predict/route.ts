import { NextRequest, NextResponse } from 'next/server';
import { Client } from '@gradio/client';

export const maxDuration = 60;

const SPACE_URL = 'https://onic17-dramabox-sentiment-api.hf.space';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!text) {
      return NextResponse.json(
        { error: 'Teks ulasan tidak boleh kosong.' },
        { status: 400 }
      );
    }

    const client = await Client.connect(SPACE_URL);
    const result = await client.predict('/predict', { text });
    const rawFirst = (result.data as unknown[])?.[0];
    const data =
      typeof rawFirst === 'string' ? JSON.parse(rawFirst) : rawFirst;

    if (!data || typeof data !== 'object') {
      return NextResponse.json(
        { error: 'Format respons dari Hugging Face Space tidak valid.' },
        { status: 502 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error('Prediction failed for HF Space:', err);
    return NextResponse.json(
      {
        error:
          'Gagal terhubung ke Hugging Face Space. Pastikan Space sedang aktif lalu coba lagi.',
      },
      { status: 502 }
    );
  }
}
