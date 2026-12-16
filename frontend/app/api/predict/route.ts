import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 60;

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

    const url = process.env.BACKEND_URL?.trim().replace(/\/+$/, '');
    if (!url) {
      return NextResponse.json(
        { error: 'BACKEND_URL belum diatur di Vercel.' },
        { status: 503 }
      );
    }
    const response = await fetch(url + '/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      redirect: 'error',
      signal: AbortSignal.timeout(50000),
    });
    if (!response.ok) throw new Error(`FastAPI HTTP ${response.status}`);
    const data = await response.json();

    if (!data || typeof data !== 'object') {
      return NextResponse.json(
        { error: 'Format respons FastAPI tidak valid.' },
        { status: 502 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error('FastAPI prediction failed:', err);
    return NextResponse.json(
      {
        error:
          'Analisis gagal. Pastikan Codespace aktif, model siap, dan port 8000 dapat diakses.',
      },
      { status: 502 }
    );
  }
}
