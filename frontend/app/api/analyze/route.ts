// import { text } from "motion/react-m";
// import { NextRequest, NextResponse } from "next/server";

// interface HFPrediction {
//   label: string;
//   score: number;
// }

// // Helper khusus model 2-kelas ("NEGATIF" & "POSITIF") milik Onic17/indobert-dramabox-sentiment
// function parseHFProbs(predictions: HFPrediction[]) {
//   let rawPos = 0;
//   let rawNeg = 0;

//   for (const item of predictions) {
//     const lbl = item.label.toUpperCase();
//     if (lbl === "POSITIF" || lbl === "LABEL_1") rawPos = item.score;
//     else if (lbl === "NEGATIF" || lbl === "LABEL_0") rawNeg = item.score;
//   }

//   // Hitung ketidakpastian/keseimbangan (jika pos & neg mendekati 50:50, sinyal Netral meningkat)
//   const certainty = Math.abs(rawPos - rawNeg); // 0.0 (ragu-ragu) s/d 1.0 (sangat yakin)
//   const neu = certainty < 0.4 ? (0.4 - certainty) * 1.5 : 0;

//   // Distribusikan ulang agar proporsional dengan bar Positif, Netral, Negatif di UI
//   const remaining = Math.max(0, 1 - neu);
//   const pos = rawPos * remaining;
//   const neg = rawNeg * remaining;

//   return { pos, neu, neg };
// }

// export async function POST(req: NextRequest) {
//   try {
//     const hfToken = process.env.HF_TOKEN?.trim();
//     const hfModelId = process.env.HF_MODEL_ID?.trim();

//     if (!hfToken || !hfModelId) {
//       return NextResponse.json(
//         {
//           error:
//             "HF_TOKEN atau HF_MODEL_ID belum dikonfigurasi di .env.local / Secrets.",
//         },
//         { status: 500 },
//       );
//     }

//     const body = await req.json();
//     const text = typeof body?.text === "string" ? body.text.trim() : "";

//     if (!text) {
//       return NextResponse.json(
//         { error: "Teks untuk dianalisis tidak boleh kosong." },
//         { status: 400 },
//       );
//     }

//     if (text.length > 10000) {
//       return NextResponse.json(
//         { error: "Panjang teks melebihi batas maksimum 10.000 karakter." },
//         { status: 400 },
//       );
//     }

//     const hfUrl = `https://router.huggingface.co/hf-inference/models/${hfModelId}`;
//     const headers = {
//       Authorization: `Bearer ${hfToken}`,
//       "Content-Type": "application/json",
//     };

//     // 1. Panggil prediksi untuk teks utama dengan format standar single-input (bebas error 400)
//     const mainResponse = await fetch(hfUrl, {
//       method: "POST",
//       headers,
//       body: JSON.stringify({ inputs: text }),
//     });

//     if (!mainResponse.ok) {
//       const errDetail = await mainResponse.text();
//       console.error("HF Main Error:", mainResponse.status, errDetail);
//       return NextResponse.json(
//         {
//           error: `Hugging Face Error (${mainResponse.status}): ${errDetail}`,
//         },
//         { status: mainResponse.status },
//       );
//     }

//     // Format output standar single-input: [[{ label: "POSITIF", score: 0.98 }, ...]]
//     const mainRaw = await mainResponse.json();
//     const mainPreds: HFPrediction[] = Array.isArray(mainRaw[0])
//       ? mainRaw[0]
//       : mainRaw;

//     if (!Array.isArray(mainPreds) || mainPreds.length === 0) {
//       return NextResponse.json(
//         { error: "Model Hugging Face tidak mengembalikan prediksi." },
//         { status: 502 },
//       );
//     }

//     // 2. Hitung metrik utama dari prediksi kalimat utuh
//     const { pos, neu, neg } = parseHFProbs(mainPreds);

//     const rawPolarity = pos - neg; // -1.00 s/d +1.00
//     const score = Math.max(
//       0,
//       Math.min(100, Math.round(((rawPolarity + 1) / 2) * 100)),
//     );
//     const polarity = Number(Math.max(-1, Math.min(1, rawPolarity)).toFixed(2));
//     const maxProb = Math.max(pos, neu, neg);
//     const confidence = Math.max(50, Math.min(99, Math.round(maxProb * 100)));

//     let category: "POSITIF" | "NETRAL" | "NEGATIF" = "NETRAL";
//     if (score >= 65) category = "POSITIF";
//     else if (score <= 40) category = "NEGATIF";

//     // Normalisasi distribusi agar totalnya tepat 100
//     const sum = pos + neu + neg || 1;
//     const normPos = Math.round((pos / sum) * 100);
//     const normNeg = Math.round((neg / sum) * 100);
//     const normNeu = Math.max(0, 100 - normPos - normNeg);

//     // 3. Ekstraksi bobot kata kunci secara paralel (aman dari error batch 400)
//     const candidateWords = Array.from(
//       new Set<string>(
//         text
//           .toLowerCase()
//           .replace(/[^\w\s]/g, " ")
//           .split(/\s+/)
//           .filter((w: string) => w.length >= 4),
//       ),
//     ).slice(0, 8);

//     const keywordResults = await Promise.all(
//       candidateWords.map(async (word) => {
//         const maskedText = text
//           .replace(new RegExp(`\\b${word}\\b`, "gi"), "")
//           .replace(/\s+/g, " ")
//           .trim();

//         if (!maskedText) return { word, val: 0 };

//         const res = await fetch(hfUrl, {
//           method: "POST",
//           headers,
//           body: JSON.stringify({ inputs: maskedText }),
//         });

//         if (!res.ok) return { word, val: 0 };
//         const raw = await res.json();
//         const preds: HFPrediction[] = Array.isArray(raw[0]) ? raw[0] : raw;
//         const mProbs = parseHFProbs(preds);
//         const maskedPolarity = mProbs.pos - mProbs.neg;
//         const impact = Math.round((rawPolarity - maskedPolarity) * 25);

//         return {
//           word,
//           val: Math.max(-25, Math.min(25, impact)),
//         };
//       }),
//     );

//     const keywords = keywordResults
//       .filter((k) => k.val !== 0)
//       .sort((a, b) => Math.abs(b.val) - Math.abs(a.val));

//     // 4. Deteksi bahasa sederhana & ringkasan nada otomatis
//     const hasEnWords =
//       /\b(the|and|is|very|good|bad|fast|slow|great|service)\b/i.test(text);
//     const hasIdWords =
//       /\b(yang|dan|tidak|sangat|cepat|bagus|kecewa|barang|kualitas)\b/i.test(
//         text,
//       );
//     const detectedLanguage =
//       hasEnWords && hasIdWords
//         ? "ID / EN MIX"
//         : hasEnWords
//           ? "EN AUTO"
//           : "ID AUTO";

//     const topWord = keywords[0]?.word;
//     let toneSummary =
//       "Nada teks cenderung seimbang atau informatif antara apresiasi dan catatan perbaikan.";
//     if (category === "POSITIF") {
//       toneSummary = topWord
//         ? `Nada teks dominan positif dengan keyakinan ${confidence}%, didorong kuat oleh frasa "${topWord}".`
//         : `Nada teks dominan positif dan puas dengan tingkat keyakinan model sebesar ${confidence}%.`;
//     } else if (category === "NEGATIF") {
//       toneSummary = topWord
//         ? `Nada teks menunjukkan ketidakpuasan (${confidence}%), dengan pemicu utama pada kata "${topWord}".`
//         : `Nada teks menunjukkan ketidakpuasan yang jelas. Disarankan tindak lanjut pada keluhan utama.`;
//     }

//     // 5. Kembalikan JSON dengan format yang 100% sama seperti route.ts sebelumnya
//     return NextResponse.json({
//       score,
//       polarity,
//       confidence,
//       category,
//       distribution: {
//         positive: normPos,
//         neutral: normNeu,
//         negative: normNeg,
//       },
//       detectedLanguage,
//       keywords,
//       toneSummary,
//       source: "huggingface",
//     });
//   } catch (err) {
//     const message =
//       err instanceof Error
//         ? err.message
//         : "Terjadi kesalahan saat menganalisis sentimen.";
//     return NextResponse.json({ error: message }, { status: 500 });
//   }
// }

// ######## KODE 2
// import { NextRequest, NextResponse } from "next/server";

// interface HFPrediction {
//   label: string;
//   score: number;
// }

// // Helper khusus model 2-kelas ("NEGATIF" & "POSITIF") milik Onic17/indobert-dramabox-sentiment
// function parseHFProbs(predictions: HFPrediction[]) {
//   let rawPos = 0;
//   let rawNeg = 0;

//   for (const item of predictions) {
//     const lbl = item.label.toUpperCase();
//     if (lbl === "POSITIF" || lbl === "LABEL_1") rawPos = item.score;
//     else if (lbl === "NEGATIF" || lbl === "LABEL_0") rawNeg = item.score;
//   }

//   // Hitung ketidakpastian/keseimbangan (jika pos & neg mendekati 50:50, sinyal Netral meningkat)
//   const certainty = Math.abs(rawPos - rawNeg); // 0.0 (ragu-ragu) s/d 1.0 (sangat yakin)
//   const neu = certainty < 0.4 ? (0.4 - certainty) * 1.5 : 0;

//   // Distribusikan ulang agar proporsional dengan bar Positif, Netral, Negatif di UI
//   const remaining = Math.max(0, 1 - neu);
//   const pos = rawPos * remaining;
//   const neg = rawNeg * remaining;

//   return { pos, neu, neg };
// }

// export async function POST(req: NextRequest) {
//   try {
//     const body = await req.json();
//     const text = typeof body?.text === "string" ? body.text.trim() : "";

//     if (!text) {
//       return NextResponse.json(
//         { error: "Teks untuk dianalisis tidak boleh kosong." },
//         { status: 400 },
//       );
//     }

//     if (text.length > 10000) {
//       return NextResponse.json(
//         { error: "Panjang teks melebihi batas maksimum 10.000 karakter." },
//         { status: 400 },
//       );
//     }

//     const apiUrl =
//       process.env.SENTIMENT_API_URL?.trim() || "http://127.0.0.1:8000/predict";

//     const headers = {
//       "Content-Type": "application/json",
//     };

//     // 1. Panggil prediksi untuk teks utama ke server Python lokal
//     const mainResponse = await fetch(apiUrl, {
//       method: "POST",
//       headers,
//       body: JSON.stringify({ inputs: text }),
//     });

//     if (!mainResponse.ok) {
//       const errDetail = await mainResponse.text();
//       console.error("Local API Error:", mainResponse.status, errDetail);
//       return NextResponse.json(
//         {
//           error: `Server Lokal Error (${mainResponse.status}): ${errDetail}`,
//         },
//         { status: mainResponse.status },
//       );
//     }

//     // Format output standar single-input: [[{ label: "POSITIF", score: 0.98 }, ...]]
//     const mainRaw = await mainResponse.json();
//     const mainPreds: HFPrediction[] = Array.isArray(mainRaw[0])
//       ? mainRaw[0]
//       : mainRaw;

//     if (!Array.isArray(mainPreds) || mainPreds.length === 0) {
//       return NextResponse.json(
//         { error: "Model lokal tidak mengembalikan prediksi." },
//         { status: 502 },
//       );
//     }

//     // 2. Hitung metrik utama dari prediksi kalimat utuh
//     const { pos, neu, neg } = parseHFProbs(mainPreds);

//     const rawPolarity = pos - neg; // -1.00 s/d +1.00
//     const score = Math.max(
//       0,
//       Math.min(100, Math.round(((rawPolarity + 1) / 2) * 100)),
//     );
//     const polarity = Number(Math.max(-1, Math.min(1, rawPolarity)).toFixed(2));
//     const maxProb = Math.max(pos, neu, neg);
//     const confidence = Math.max(50, Math.min(99, Math.round(maxProb * 100)));

//     let category: "POSITIF" | "NETRAL" | "NEGATIF" = "NETRAL";
//     if (score >= 65) category = "POSITIF";
//     else if (score <= 40) category = "NEGATIF";

//     // Normalisasi distribusi agar totalnya tepat 100
//     const sum = pos + neu + neg || 1;
//     const normPos = Math.round((pos / sum) * 100);
//     const normNeg = Math.round((neg / sum) * 100);
//     const normNeu = Math.max(0, 100 - normPos - normNeg);

//     // 3. Ekstraksi bobot kata kunci secara paralel ke server Python lokal
//     const candidateWords = Array.from(
//       new Set<string>(
//         text
//           .toLowerCase()
//           .replace(/[^\w\s]/g, " ")
//           .split(/\s+/)
//           .filter((w: string) => w.length >= 4),
//       ),
//     ).slice(0, 8);

//     const keywordResults = await Promise.all(
//       candidateWords.map(async (word) => {
//         const maskedText = text
//           .replace(new RegExp(`\\b${word}\\b`, "gi"), "")
//           .replace(/\s+/g, " ")
//           .trim();

//         if (!maskedText) return { word, val: 0 };

//         const res = await fetch(apiUrl, {
//           method: "POST",
//           headers,
//           body: JSON.stringify({ inputs: maskedText }),
//         });

//         if (!res.ok) return { word, val: 0 };
//         const raw = await res.json();
//         const preds: HFPrediction[] = Array.isArray(raw[0]) ? raw[0] : raw;
//         const mProbs = parseHFProbs(preds);
//         const maskedPolarity = mProbs.pos - mProbs.neg;
//         const impact = Math.round((rawPolarity - maskedPolarity) * 25);

//         return {
//           word,
//           val: Math.max(-25, Math.min(25, impact)),
//         };
//       }),
//     );

//     const keywords = keywordResults
//       .filter((k) => k.val !== 0)
//       .sort((a, b) => Math.abs(b.val) - Math.abs(a.val));

//     // 4. Deteksi bahasa sederhana & ringkasan nada otomatis
//     const hasEnWords =
//       /\b(the|and|is|very|good|bad|fast|slow|great|service)\b/i.test(text);
//     const hasIdWords =
//       /\b(yang|dan|tidak|sangat|cepat|bagus|kecewa|barang|kualitas)\b/i.test(
//         text,
//       );
//     const detectedLanguage =
//       hasEnWords && hasIdWords
//         ? "ID / EN MIX"
//         : hasEnWords
//           ? "EN AUTO"
//           : "ID AUTO";

//     const topWord = keywords[0]?.word;
//     let toneSummary =
//       "Nada teks cenderung seimbang atau informatif antara apresiasi dan catatan perbaikan.";
//     if (category === "POSITIF") {
//       toneSummary = topWord
//         ? `Nada teks dominan positif dengan keyakinan ${confidence}%, didorong kuat oleh frasa "${topWord}".`
//         : `Nada teks dominan positif dan puas dengan tingkat keyakinan model sebesar ${confidence}%.`;
//     } else if (category === "NEGATIF") {
//       toneSummary = topWord
//         ? `Nada teks menunjukkan ketidakpuasan (${confidence}%), dengan pemicu utama pada kata "${topWord}".`
//         : `Nada teks menunjukkan ketidakpuasan yang jelas. Disarankan tindak lanjut pada keluhan utama.`;
//     }

//     // 5. Kembalikan JSON dengan format yang 100% sama seperti route.ts sebelumnya
//     return NextResponse.json({
//       score,
//       polarity,
//       confidence,
//       category,
//       distribution: {
//         positive: normPos,
//         neutral: normNeu,
//         negative: normNeg,
//       },
//       detectedLanguage,
//       keywords,
//       toneSummary,
//       source: "local-indobert",
//     });
//   } catch (err) {
//     const message =
//       err instanceof Error
//         ? err.message
//         : "Terjadi kesalahan saat menganalisis sentimen.";
//     return NextResponse.json({ error: message }, { status: 500 });
//   }
// }

///// KODE 3

import { NextRequest, NextResponse } from "next/server";

interface HFPrediction {
  label: string;
  score: number;
}

interface KeywordItem {
  word: string;
  val: number;
}

function extractModelProbs(predictions: HFPrediction[]) {
  let pos = 0;
  let neu = 0;
  let neg = 0;

  for (const item of predictions) {
    const lbl = item.label.toUpperCase();
    if (lbl === "POSITIF" || lbl === "POSITIVE" || lbl === "LABEL_2") {
      pos = item.score;
    } else if (lbl === "NETRAL" || lbl === "NEUTRAL" || lbl === "LABEL_1") {
      neu = item.score;
    } else if (lbl === "NEGATIF" || lbl === "NEGATIVE" || lbl === "LABEL_0") {
      neg = item.score;
    }
  }

  // Mapping eksplisit untuk model 2-kelas (0: NEGATIF, 1: POSITIF)
  if (predictions.length === 2) {
    for (const item of predictions) {
      const lbl = item.label.toUpperCase();
      if (lbl === "POSITIF" || lbl === "LABEL_1") pos = item.score;
      else if (lbl === "NEGATIF" || lbl === "LABEL_0") neg = item.score;
    }
    neu = 0;
  }

  return { pos, neu, neg };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";

    if (!text) {
      return NextResponse.json(
        { error: "Teks untuk dianalisis tidak boleh kosong." },
        { status: 400 },
      );
    }

    if (text.length > 10000) {
      return NextResponse.json(
        { error: "Panjang teks melebihi batas maksimum 10.000 karakter." },
        { status: 400 },
      );
    }

    const apiUrl =
      process.env.SENTIMENT_API_URL?.trim() || "http://127.0.0.1:8000/predict";

    // Kirim 1x request saja ke FastAPI (probabilitas + gradient keywords dihitung oleh IndoBERT)
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: text }),
    });

    if (!response.ok) {
      const errDetail = await response.text();
      return NextResponse.json(
        { error: `Model Server Error (${response.status}): ${errDetail}` },
        { status: response.status },
      );
    }

    const result = await response.json();
    const mainPreds: HFPrediction[] = Array.isArray(result?.predictions)
      ? result.predictions
      : [];
    const keywords: KeywordItem[] = Array.isArray(result?.keywords)
      ? result.keywords
      : [];

    if (mainPreds.length === 0) {
      return NextResponse.json(
        { error: "Model tidak mengembalikan probabilitas prediksi." },
        { status: 502 },
      );
    }

    // 1. Metrik murni dari probabilitas Softmax model
    const { pos, neu, neg } = extractModelProbs(mainPreds);

    const rawPolarity = pos - neg;
    const score = Math.max(
      0,
      Math.min(100, Math.round(((rawPolarity + 1) / 2) * 100)),
    );
    const polarity = Number(Math.max(-1, Math.min(1, rawPolarity)).toFixed(2));

    // Kategori ditentukan murni oleh Argmax probabilitas model
    let category: "POSITIF" | "NETRAL" | "NEGATIF" = "NETRAL";
    let maxProb = neu;

    if (pos >= neg && pos >= neu) {
      category = "POSITIF";
      maxProb = pos;
    } else if (neg > pos && neg >= neu) {
      category = "NEGATIF";
      maxProb = neg;
    }

    const confidence = Math.round(maxProb * 100);

    const sum = pos + neu + neg || 1;
    const normPos = Math.round((pos / sum) * 100);
    const normNeg = Math.round((neg / sum) * 100);
    const normNeu = Math.max(0, 100 - normPos - normNeg);

    // 2. Ringkasan otomatis berdasarkan output model
    const topWord = keywords[0]?.word;
    const toneSummary = topWord
      ? `Prediksi model ${category} (${confidence}%), dengan kontribusi gradien token terbesar pada "${topWord}".`
      : `Prediksi model ${category} dengan tingkat keyakinan Softmax sebesar ${confidence}%.`;

    return NextResponse.json({
      score,
      polarity,
      confidence,
      category,
      distribution: {
        positive: normPos,
        neutral: normNeu,
        negative: normNeg,
      },
      detectedLanguage: "INDOBERT",
      keywords,
      toneSummary,
      source: "pure-indobert-gradient",
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat menganalisis sentimen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}