const STYLE_PROMPTS = {
  webtoon: "korean webtoon manhwa style, clean cel shading, crisp lineart, vibrant digital coloring, vertical composition",
  anime: "high quality modern anime key visual, detailed lighting, expressive eyes, clean lineart",
  dark_fantasy: "dark fantasy webtoon art style, dramatic shadows, moody atmospheric lighting, detailed lineart",
  sketch: "manga ink illustration, sharp black and white screentone contrast, dynamic speed lines"
};

window.WTAI = {
  buildScenarioSystemPrompt(panelCount, existingCharacters = {}, lastSummary = "") {
    const charNote = Object.keys(existingCharacters).length
      ? `Mevcut karakter sözlüğü (görünümlerini koru): ${JSON.stringify(existingCharacters)}. `
      : "";
    const sumNote = lastSummary ? `Önceki bölüm özeti: ${lastSummary}. ` : "";

    return `Sen profesyonel bir webtoon senaristisin. Verilen hikâyeyi tam ${panelCount} panele böl ve YALNIZCA geçerli bir JSON objesi döndür (markdown veya açıklama yazma).
${charNote}${sumNote}
JSON şeması:
{
  "characters": {
    "KarakterAdı": "English visual appearance tag (hair, eyes, outfit)"
  },
  "summary": "Bu bölümün 1-2 cümlelik Türkçe özeti",
  "panels": [
    {
      "gorsel_prompt": "Detailed English scene prompt for image generation (pose, camera angle, background, lighting, NO text/speech bubbles)",
      "anlatici": "İsteğe bağlı kısa anlatıcı kutusu metni (yoksa boş string)",
      "sfx": "İsteğe bağlı ses efekti (örn: TAK!, FŞŞT!, yoksa boş string)",
      "boyut": "normal veya uzun",
      "bosluk": "kisa veya gerilim",
      "diyaloglar": [
        { "kim": "Karakter", "metin": "Türkçe konuşma", "tip": "konusma | dusunce | bagirma", "x": 6, "y": 6 }
      ]
    }
  ]
}`;
  },

  buildManualPromptTemplate(story, panelCount, existingCharacters = {}, lastSummary = "") {
    const sys = this.buildScenarioSystemPrompt(panelCount, existingCharacters, lastSummary);
    return `${sys}\n\nHİKÂYE:\n${story || "[Hikâyeni buraya yaz]"}`;
  },

  async splitStoryToPanels(story, { panelCount, existingCharacters, lastSummary }, settings) {
    const systemPrompt = this.buildScenarioSystemPrompt(panelCount, existingCharacters, lastSummary);
    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: story }
    ];

    const tryGroq = async () => {
      if (!settings.groqKey) throw new Error("Groq anahtarı eksik");
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.groqKey}`
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages,
          temperature: 0.6,
          response_format: { type: "json_object" }
        })
      });
      if (!res.ok) throw new Error(`Groq hata (${res.status})`);
      const data = await res.json();
      return JSON.parse(data.choices[0].message.content);
    };

    const tryOpenRouter = async () => {
      if (!settings.openrouterKey) throw new Error("OpenRouter anahtarı eksik");
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.openrouterKey}`
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages,
          temperature: 0.6
        })
      });
      if (!res.ok) throw new Error(`OpenRouter hata (${res.status})`);
      const data = await res.json();
      const raw = data.choices[0].message.content;
      return JSON.parse(raw.replace(/```json|```/g, "").trim());
    };

    const tryGemini = async () => {
      if (!settings.geminiKey) throw new Error("Gemini API anahtarı eksik");
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(settings.geminiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nHİKÂYE:\n${story}` }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.6 }
        })
      });
      if (!res.ok) throw new Error(`Gemini hata (${res.status})`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      return JSON.parse(text.replace(/```json|```/g, "").trim());
    };

    const order =
      settings.textProvider === "gemini"
        ? [tryGemini, tryGroq, tryOpenRouter]
        : settings.textProvider === "openrouter"
          ? [tryOpenRouter]
          : [tryGroq, tryOpenRouter, tryGemini];

    let lastErr = new Error("Metin API anahtarı tanımlı değil.");
    for (const fn of order) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  },

  buildFullImagePrompt(panel, characters, styleKey) {
    const styleTag = STYLE_PROMPTS[styleKey] || STYLE_PROMPTS.webtoon;
    const charTags = Object.entries(characters || {})
      .map(([name, desc]) => `${name}: ${desc}`)
      .join(", ");
    const base = panel.gorsel_prompt || "dramatic anime scene";
    return `${styleTag}. ${charTags ? `Characters: ${charTags}. ` : ""}${base}, no text, no speech bubble, no watermark`;
  },

  async generatePanelImage(panel, characters, styleKey, settings) {
    const prompt = this.buildFullImagePrompt(panel, characters, styleKey);
    const width = 768;
    const height = panel.boyut === "uzun" ? 1152 : 960;
    const provider = settings.imageProvider || "mock";

    if (provider === "custom") {
      if (!settings.customUrl) throw new Error("Ayarlar'da Kendi Motor URL'si boş.");
      const base = settings.customUrl.replace(/\/$/, "");
      const headers = { "Content-Type": "application/json" };
      if (settings.customToken) headers["x-motor-token"] = settings.customToken;
      const res = await fetch(`${base}/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({ prompt, width, height })
      });
      if (!res.ok) throw new Error(`Özel motor hatası (${res.status})`);
      return await res.blob();
    }

    if (provider === "cloudflare") {
      if (!settings.cfUrl) throw new Error("Ayarlar'da Cloudflare Worker URL'si boş.");
      const res = await fetch(settings.cfUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, width, height })
      });
      if (!res.ok) throw new Error(`Cloudflare hatası (${res.status})`);
      return await res.blob();
    }

    if (provider === "pollinations") {
      const encoded = encodeURIComponent(prompt);
      let url = `https://gen.pollinations.ai/image/${encoded}?model=flux&width=${width}&height=${height}&nologo=true`;
      if (settings.pollinationsKey) {
        url += `&key=${encodeURIComponent(settings.pollinationsKey)}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Pollinations hatası (${res.status})`);
      return await res.blob();
    }

    return await this.createPlaceholderBlob(panel.gorsel_prompt || "Sahne", width, height);
  },

  createPlaceholderBlob(text, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "#1d1b38");
    grad.addColorStop(1, "#0f101a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#7c5cff";
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    ctx.fillStyle = "#9a9ab0";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("YER TUTUCU KARE (TEST MODU)", width / 2, 76);

    ctx.fillStyle = "#f2f2f7";
    ctx.font = "22px sans-serif";
    const words = (text || "").split(/\s+/);
    let line = "";
    let y = height / 2 - 40;
    for (const w of words) {
      const test = line + w + " ";
      if (ctx.measureText(test).width > width - 100) {
        ctx.fillText(line, width / 2, y);
        line = w + " ";
        y += 32;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, width / 2, y);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }
};
