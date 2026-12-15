import { NextResponse } from 'next/server';
import { Client } from '@gradio/client';

export const maxDuration = 60;

const SPACE_URL = 'https://onic17-dramabox-sentiment-api.hf.space';

export async function GET() {
  try {
    await Client.connect(SPACE_URL);
    return NextResponse.json({ status: 'ready' }, { status: 200 });
  } catch (err) {
    console.error('Health check failed for HF Space:', err);
    return NextResponse.json({ status: 'offline' }, { status: 503 });
  }
}
