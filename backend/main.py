from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch
import torch.nn.functional as F

app = FastAPI(title="SentiOS Dramabox API", version="1.0.0")

# Izinkan akses dari Next.js (localhost:3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODEL_ID = "Onic17/xlmr-dramabox-sentiment"
THRESHOLD = 0.75  # Probabilitas di bawah 75% otomatis masuk Netral

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
print(f"Loading model {MODEL_ID} on {device}...")

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_ID)
model.to(device)
model.eval()
print("Model siap digunakan!")


class ReviewInput(BaseModel):
    text: str


@app.get("/")
def health_check():
    return {
        "status": "ready",
        "model": MODEL_ID,
        "device": str(device)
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
        padding=True
    ).to(device)

    with torch.no_grad():
        outputs = model(**inputs)
        probs = F.softmax(outputs.logits, dim=-1)[0]

    prob_neg = float(probs[0])
    prob_pos = float(probs[1])

    # Hitung skor Netral berdasarkan seberapa dekat prob_pos & prob_neg (maksimal saat 50/50)
    raw_neu = 1.0 - abs(prob_pos - prob_neg)

    # Normalisasi 3 bar (Positif, Netral, Negatif) agar totalnya 100%
    total = prob_pos + prob_neg + raw_neu
    pct_pos = round((prob_pos / total) * 100, 1)
    pct_neg = round((prob_neg / total) * 100, 1)
    pct_neu = round(100.0 - pct_pos - pct_neg, 1)

    # Tentukan label akhir dengan confidence threshold
    if prob_pos >= THRESHOLD:
        sentiment = "Positif"
        confidence = round(prob_pos * 100, 1)
    elif prob_neg >= THRESHOLD:
        sentiment = "Negatif"
        confidence = round(prob_neg * 100, 1)
    else:
        sentiment = "Netral"
        confidence = round(raw_neu * 100, 1)

    # Skor 0-100 & Polaritas -1.00 s/d +1.00 untuk tampilan SCORE_METER.SYS
    score_100 = round(prob_pos * 100)
    polarity = round(prob_pos - prob_neg, 2)

    return {
        "text": text,
        "sentiment": sentiment,
        "score_100": score_100,
        "polarity": polarity,
        "confidence": confidence,
        "scores": {
            "positif": pct_pos,
            "netral": pct_neu,
            "negatif": pct_neg,
        },
        "raw_probs": {
            "negatif": round(prob_neg * 100, 2),
            "positif": round(prob_pos * 100, 2),
        }
    }