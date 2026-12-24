import base64
import io
import re
from typing import List, Optional

import pandas as pd
import torch
import torch.nn.functional as F
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from transformers import AutoModelForSequenceClassification, AutoTokenizer
from wordcloud import WordCloud

app = FastAPI(title="SentiOS Dramabox API", version="1.1.0")

# Izinkan akses dari Next.js lokal maupun Vercel
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://dramabox-sentiment-beta.vercel.app",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODEL_ID = "Onic17/xlmr-dramabox-sentiment"
THRESHOLD = 0.75  # Probabilitas di bawah 75% otomatis masuk Netral

STOPWORDS_ID_EN = {
    "yang", "dan", "di", "ke", "dari", "ini", "itu", "nya", "aja", "saja",
    "banget", "bgt", "juga", "untuk", "dengan", "dgn", "yg", "saya", "aku",
    "kamu", "kita", "mereka", "tidak", "tak", "gak", "ga", "gk", "nggak",
    "bukan", "ada", "bisa", "udah", "sudah", "belum", "lagi", "kalau", "kalo",
    "karna", "karena", "tapi", "tetapi", "namun", "atau", "sama", "pada",
    "dalam", "buat", "jadi", "harus", "akan", "mau", "sih", "deh", "dong",
    "kok", "kan", "loh", "lah", "nih", "tuh", "yah", "ya",
    "the", "and", "is", "are", "was", "were", "to", "of", "in", "a", "an",
    "for", "on", "with", "this", "that", "it", "be", "as", "at", "by", "or",
    "but", "not", "very", "so", "too", "my", "me", "i", "you", "they", "we",
    "app", "aplikasi", "aplikasinya", "drama", "dramanya", "dramabox", "nonton",
}

CANDIDATE_TEXT_COLS = [
    "text", "teks", "ulasan", "review", "komentar", "comment",
    "content", "pesan", "isi", "deskripsi", "message",
]

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
print(f"Loading model {MODEL_ID} on {device}...")

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_ID)
model.to(device)
model.eval()
print("Model siap digunakan!")


class ReviewInput(BaseModel):
    text: str


class BatchTextsInput(BaseModel):
    texts: List[str]


def format_prediction(text: str, prob_neg: float, prob_pos: float) -> dict:
    raw_neu = 1.0 - abs(prob_pos - prob_neg)
    total = prob_pos + prob_neg + raw_neu
    pct_pos = round((prob_pos / total) * 100, 1)
    pct_neg = round((prob_neg / total) * 100, 1)
    pct_neu = round(100.0 - pct_pos - pct_neg, 1)

    if prob_pos >= THRESHOLD:
        sentiment = "Positif"
        confidence = round(prob_pos * 100, 1)
    elif prob_neg >= THRESHOLD:
        sentiment = "Negatif"
        confidence = round(prob_neg * 100, 1)
    else:
        sentiment = "Netral"
        confidence = round(raw_neu * 100, 1)

    return {
        "text": text,
        "sentiment": sentiment,
        "score_100": round(prob_pos * 100),
        "polarity": round(prob_pos - prob_neg, 2),
        "confidence": confidence,
        "scores": {
            "positif": pct_pos,
            "netral": pct_neu,
            "negatif": pct_neg,
        },
        "raw_probs": {
            "negatif": round(prob_neg * 100, 2),
            "positif": round(prob_pos * 100, 2),
        },
    }


def generate_wordcloud_base64(texts: List[str], colormap: str) -> Optional[str]:
    cleaned_parts = []
    for t in texts:
        t = re.sub(r"http\S+|www\.\S+", " ", str(t).lower())
        t = re.sub(r"[^a-z\s]", " ", t)
        cleaned_parts.append(t)

    combined = " ".join(cleaned_parts)
    tokens = [w for w in combined.split() if len(w) > 2 and w not in STOPWORDS_ID_EN]
    if len(tokens) < 2:
        return None

    try:
        wc = WordCloud(
            width=800,
            height=400,
            background_color="#F6F2FF",
            colormap=colormap,
            stopwords=STOPWORDS_ID_EN,
            max_words=60,
            collocations=False,
        ).generate(" ".join(tokens))

        buf = io.BytesIO()
        wc.to_image().save(buf, format="PNG")
        encoded = base64.b64encode(buf.getvalue()).decode("utf-8")
        return f"data:image/png;base64,{encoded}"
    except Exception as exc:
        print(f"WordCloud generation skipped ({colormap}): {exc}")
        return None


def _read_csv_flexible(content: bytes) -> pd.DataFrame:
    last_exc: Optional[Exception] = None
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            df = pd.read_csv(io.BytesIO(content), encoding=encoding, sep=None, engine="python")
            return df
        except Exception as exc:
            last_exc = exc
            try:
                return pd.read_csv(io.BytesIO(content), encoding=encoding)
            except Exception as fallback_exc:
                last_exc = fallback_exc
    raise last_exc or ValueError("File CSV tidak dapat dibaca.")


def _predict_texts_sync(texts: List[str]) -> List[dict]:
    cleaned = [str(t).strip() for t in texts if str(t).strip()]
    if not cleaned:
        return []
    if len(cleaned) > 128:
        raise HTTPException(
            status_code=400,
            detail="Maksimal 128 teks per permintaan pada /predict-batch-texts.",
        )

    batch_size = 32
    results = []
    for start in range(0, len(cleaned), batch_size):
        chunk = cleaned[start : start + batch_size]
        inputs = tokenizer(
            chunk,
            return_tensors="pt",
            truncation=True,
            max_length=128,
            padding=True,
        ).to(device)

        with torch.no_grad():
            outputs = model(**inputs)
            probs_batch = F.softmax(outputs.logits, dim=-1).cpu().tolist()

        for txt, probs in zip(chunk, probs_batch):
            pred = format_prediction(txt, float(probs[0]), float(probs[1]))
            results.append({
                "text": txt,
                "sentiment": pred["sentiment"],
                "score_100": pred["score_100"],
                "confidence": pred["confidence"],
                "prob_positif": pred["raw_probs"]["positif"],
                "prob_negatif": pred["raw_probs"]["negatif"],
            })
    return results


def _process_batch_sync(
    content: bytes,
    filename: str,
    text_column: Optional[str],
    max_rows: Optional[int] = None,
) -> dict:
    lower_name = filename.lower()

    try:
        if lower_name.endswith(".csv"):
            df = _read_csv_flexible(content)
        elif lower_name.endswith(".xlsx"):
            df = pd.read_excel(io.BytesIO(content), engine="openpyxl")
        elif lower_name.endswith(".xls"):
            try:
                df = pd.read_excel(io.BytesIO(content))
            except ImportError as exc:
                raise HTTPException(
                    status_code=400,
                    detail="Format Excel lama (.xls) tidak didukung di server. Simpan ulang file sebagai .xlsx atau .csv.",
                ) from exc
        else:
            raise HTTPException(
                status_code=400,
                detail="Format file tidak didukung. Gunakan file CSV atau Excel (.xlsx / .xls).",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gagal membaca file: {exc}") from exc

    if df.empty or len(df.columns) == 0:
        raise HTTPException(status_code=400, detail="File tidak memiliki data.")

    columns = [str(c) for c in df.columns]
    df.columns = columns

    selected_col = text_column if text_column in columns else None
    if not selected_col:
        for col in columns:
            if col.strip().lower() in CANDIDATE_TEXT_COLS:
                selected_col = col
                break
    if not selected_col:
        object_cols = [c for c in columns if df[c].dtype == "object"]
        selected_col = object_cols[0] if object_cols else columns[0]

    raw_texts = [
        str(val).strip()
        for val in df[selected_col].fillna("").tolist()
    ]
    valid_texts = [t for t in raw_texts if t]

    if not valid_texts:
        raise HTTPException(
            status_code=400,
            detail=f'Kolom "{selected_col}" tidak berisi teks yang dapat dianalisis.',
        )

    total_in_file = len(valid_texts)
    truncated = bool(max_rows and max_rows > 0 and total_in_file > max_rows)
    if truncated and max_rows is not None:
        valid_texts = valid_texts[:max_rows]

    batch_size = 32
    results = []
    pos_texts: List[str] = []
    neg_texts: List[str] = []
    counts = {"positif": 0, "netral": 0, "negatif": 0}

    for start in range(0, len(valid_texts), batch_size):
        chunk = valid_texts[start : start + batch_size]
        inputs = tokenizer(
            chunk,
            return_tensors="pt",
            truncation=True,
            max_length=128,
            padding=True,
        ).to(device)

        with torch.no_grad():
            outputs = model(**inputs)
            probs_batch = F.softmax(outputs.logits, dim=-1).cpu().tolist()

        for offset, (txt, probs) in enumerate(zip(chunk, probs_batch)):
            pred = format_prediction(txt, float(probs[0]), float(probs[1]))
            sent = pred["sentiment"]
            if sent == "Positif":
                counts["positif"] += 1
                pos_texts.append(txt)
            elif sent == "Negatif":
                counts["negatif"] += 1
                neg_texts.append(txt)
            else:
                counts["netral"] += 1

            results.append({
                "index": start + offset + 1,
                "text": txt,
                "sentiment": sent,
                "score_100": pred["score_100"],
                "confidence": pred["confidence"],
                "prob_positif": pred["raw_probs"]["positif"],
                "prob_negatif": pred["raw_probs"]["negatif"],
            })

    total = len(results)
    percentages = {
        "positif": round((counts["positif"] / total) * 100, 1),
        "netral": round((counts["netral"] / total) * 100, 1),
        "negatif": round((counts["negatif"] / total) * 100, 1),
    }

    payload = {
        "filename": filename,
        "text_column": selected_col,
        "columns": columns,
        "total_rows": total,
        "summary": {
            "counts": counts,
            "percentages": percentages,
        },
        "wordclouds": {
            "positif": generate_wordcloud_base64(pos_texts, "YlGn"),
            "negatif": generate_wordcloud_base64(neg_texts, "Reds"),
        },
        "results": results,
    }
    if truncated:
        payload["notice"] = (
            f"Menampilkan {total:,} dari {total_in_file:,} baris sesuai batas baris yang dipilih."
        )
    return payload


@app.get("/")
def health_check():
    return {
        "status": "ready",
        "model": MODEL_ID,
        "device": str(device),
    }


@app.post("/predict")
def predict_sentiment(data: ReviewInput):
    text = data.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Teks ulasan tidak boleh kosong.")

    inputs = tokenizer(
        text,
        return_tensors="pt",
        truncation=True,
        max_length=128,
        padding=True,
    ).to(device)

    with torch.no_grad():
        outputs = model(**inputs)
        probs = F.softmax(outputs.logits, dim=-1)[0]

    return format_prediction(text, float(probs[0]), float(probs[1]))


@app.post("/predict-batch-texts")
async def predict_batch_texts(data: BatchTextsInput):
    if not data.texts:
        raise HTTPException(status_code=400, detail="Daftar teks tidak boleh kosong.")

    items = await run_in_threadpool(_predict_texts_sync, data.texts)
    if not items:
        raise HTTPException(status_code=400, detail="Tidak ada teks valid untuk dianalisis.")
    return {"results": items}


@app.post("/predict-batch")
async def predict_batch(
    file: UploadFile = File(...),
    text_column: Optional[str] = Form(default=None),
    max_rows: Optional[int] = Form(default=None),
):
    filename = file.filename or "dataset.csv"
    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="File yang diunggah kosong.")

    return await run_in_threadpool(
        _process_batch_sync, content, filename, text_column, max_rows
    )
