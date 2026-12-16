import { connection, NextResponse } from 'next/server';

export const maxDuration = 60;

export async function GET() {
  // Wait for a real request before probing FastAPI, outside the error handler.
  await connection();
  const url = process.env.BACKEND_URL?.trim().replace(/\/+$/, '');
  if (!url) return NextResponse.json({ status: 'offline' }, { status: 503 });
  try {
    const response = await fetch(url + '/', {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok || (await response.json()).status !== 'ready') {
      return NextResponse.json({ status: 'offline' }, { status: 503 });
    }
    return NextResponse.json({ status: 'ready' }, { status: 200 });
  } catch (err) {
    console.error('FastAPI health check failed:', err);
    return NextResponse.json({ status: 'offline' }, { status: 503 });
  }
}
