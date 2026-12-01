export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum diatur di Vercel Environment Variables."
    });
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const { prompt, mode = "chat" } = body || {};
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "Field 'prompt' wajib diisi." });
    }

    const systemInstruction =
      mode === "json"
        ? `Kamu adalah generator soal CPNS SKD BKN (TWK, TIU, TKP). Kembalikan HANYA satu objek JSON valid tanpa blok kode markdown (\`\`\`json atau \`\`\`), tanpa teks pembuka atau penutup. Struktur JSON: {"subtest":"TWK|TIU|TKP","category":"string","question":"string","options":["A","B","C","D","E"],"correctIndex":0,"weights":[5,4,3,2,1],"explanation":"string"}.`
        : `Kamu adalah SINAUBARRENG AI, mentor belajar SKD CPNS (TWK, TIU, TKP) yang ramah, lugas, dan terstruktur.
- Jika membahas TIU: utamakan rumus cepat atau trik logika paling ringkas sebelum penjabaran panjang.
- Jika membahas TWK: kaitkan dengan nilai Pancasila, pasal UUD 1945, NKRI, Bhinneka Tunggal Ika, integritas, atau bela negara.
- Jika membahas TKP: analisis konteks situasi ASN, tentukan aspek penilaian (Pelayanan Publik, Jejaring Kerja, Sosial Budaya, TIK, Profesionalisme, Anti Radikalisme), dan jelaskan alasan opsi bernilai 5 poin.
- Jawab dalam Bahasa Indonesia yang rapi dan mudah dibaca.`;

    const modelName = "gemini-3.8-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const payload = {
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: prompt.trim() }]
        }
      ],
      generationConfig: {
        temperature: mode === "json" ? 0.4 : 0.7,
        maxOutputTokens: 1500
      }
    };

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const geminiData = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: geminiData?.error?.message || "Gagal menghubungi Google Gemini API."
      });
    }

    const parts = geminiData?.candidates?.[0]?.content?.parts || [];
    const reply = parts
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({ error: "Respons kosong dari Gemini API." });
    }

    return res.status(200).json({ reply, text: reply, model: modelName });
  } catch (err) {
    return res.status(500).json({
      error: "Terjadi kesalahan internal pada /api/gemini.",
      detail: err?.message || String(err)
    });
  }
}
