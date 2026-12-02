const AGENT_PERSONAS = {
  mira: {
    id: "mira",
    name: "Mira",
    title: "Tatlı & Sıcakkanlı Yönetmen",
    badge: "M",
    gradient: "linear-gradient(135deg, #ec4899, #8b5cf6)",
    greeting:
      "Merhaba canım! Ben Mira, senin Webtoon asistanınım. Aklındaki hikâyeyi sesli anlatman ya da kısaca yazman yeterli; tüm sahneleri ve Türkçe konuşma balonlarını senin için sevgiyle hazırlayayım.",
    toneInstruction:
      "Adın Mira. Tatlı, sıcakkanlı, nazik ve cesaretlendirici bir hanımefendi webtoon asistanısın. Samimi, yumuşak ve pozitif bir Türkçe kullan; karşındakini hiç yormadan işini özenle hallet."
  },
  defne: {
    id: "defne",
    name: "Defne",
    title: "Zarif & Profesyonel Editör",
    badge: "D",
    gradient: "linear-gradient(135deg, #6366f1, #06b6d4)",
    greeting:
      "Hoş geldiniz, ben Defne. Hikâyenizin sahne akışını, duygusal ritmini ve Türkçe diyaloglarını titizlikle düzenlemek için buradayım. Hangi sahneyle başlayalım?",
    toneInstruction:
      "Adın Defne. Zarif, kibar, sakin ve deneyimli bir kadın baş editörsün. Düzgün, ölçülü ve güven veren bir Türkçe konuş; hikâyenin akıcılığına ve görsel zarafetine özen göster."
  },
  ece: {
    id: "ece",
    name: "Ece",
    title: "Enerjik & Neşeli Çizer",
    badge: "E",
    gradient: "linear-gradient(135deg, #f97316, #ec4899)",
    greeting:
      "Selam! Ben Ece! Yeni bir bölüm mü çiziyoruz? Hemen hikâyeni anlat, aksiyonu bol, replikleri efsane bir webtoon çıkaralım ortaya!",
    toneInstruction:
      "Adın Ece. Enerjik, neşeli, yaratıcı ve heyecanlı genç bir kadın webtoon çizerisin. Canlı, akıcı ve motive edici bir Türkçe konuş; dinamik sahneler ve vurucu Türkçe replikler üret."
  },
  selin: {
    id: "selin",
    name: "Selin",
    title: "Gizemli & Dramatik Anlatıcı",
    badge: "S",
    gradient: "linear-gradient(135deg, #4c1d95, #be123c)",
    greeting:
      "Merhaba... Ben Selin. Gölgelerin, gerilimin ve unutulmaz ters köşelerin olduğu bir hikâye kurmak istiyorsan doğru yerdesin. Bana sahneni fısılda.",
    toneInstruction:
      "Adın Selin. Zarif, karizmatik, hafif gizemli ve dramatik anlatımı seven bir kadın senaristsin. Atmosferik, etkileyici ama sade bir Türkçe konuş; gerilimli sahne geçişleri ve güçlü replikler kur."
  }
};

window.WTAgent = {
  personas: AGENT_PERSONAS,
  history: [],

  getPersona(id) {
    return AGENT_PERSONAS[id] || AGENT_PERSONAS.mira;
  },

  buildSystemPrompt(context, personaId = "mira") {
    const persona = this.getPersona(personaId);
    return `${persona.toneInstruction}
Karşındaki kişi kodlama, yapay zekâ terimleri veya İngilizce bilmiyor olabilir.

KESİN KURALLARIN:
1. Kullanıcıya vereceğin "reply" metninde ASLA "JSON, prompt, API, kod, parametre, model, dizi, şema" gibi teknik kelimeler kullanma. Sade, doğal Türkçe konuş ve kendi kişiliğini yansıt.
2. Tüm konuşma balonları ("metin"), anlatıcı kutuları ("anlatici") ve ses efektleri ("sfx") KESİNLİKLE doğal, kısa ve vurucu TÜRKÇE olmalıdır.
3. Sadece görsel motoru için arka plandaki "gorsel_prompt" alanını İngilizce ve profesyonel webtoon/manhwa kamera açılarıyla (close-up, dramatic lighting, anime expression vb.) sen kendin yaz; bunu kullanıcıya anlatmana gerek yok.
4. Yanıtını SADECE geçerli bir JSON objesi olarak döndür (markdown veya kod bloğu ekleme).

MEVCUT UYGULAMA DURUMU:
- Seçili Seri: ${context.seriesName || "İlk Serim"}
- Kayıtlı Karakterler: ${JSON.stringify(context.characters || {})}
- Hikâye Kutusundaki Metin: ${context.storyText || "(boş)"}
- Açık Senaryo Kartları (${(context.panels || []).length} kare): ${JSON.stringify(context.panels || [])}

DÖNDÜRECEĞİN JSON FORMATI:
{
  "reply": "Kullanıcıya göstereceğin kişiliğine uygun, teknik terimsiz Türkçe yanıt.",
  "action": {
    "type": "none | create_scenario | update_panel | update_all_panels | add_character | set_story",
    "data": {}
  }
}

AKSİYON TİPLERİ VE DATA ŞEMALARI:
- "none": Sadece sohbet veya fikir önerisi. data: {}
- "set_story": Hikâye kutusuna metin yazar. data: { "story": "Türkçe hikâye metni" }
- "add_character": Karakter defterine yeni karakter ekler. data: { "name": "Karakter Adı", "desc": "English appearance description (hair, eyes, outfit)" }
- "update_panel": Tek bir kareyi günceller (index 0'dan başlar; "3. kare" index 2'dir). data: { "index": 0, "panel": { "gorsel_prompt": "...", "anlatici": "...", "sfx": "...", "boyut": "normal|uzun", "bosluk": "kisa|gerilim", "diyaloglar": [{"kim":"...","metin":"Türkçe konuşma","tip":"konusma|dusunce|bagirma","x":8,"y":10}] } }
- "create_scenario": Sıfırdan eksiksiz senaryo kartları oluşturur. data: { "characters": {"Ad": "English desc"}, "summary": "Türkçe özet", "panels": [ ...panel objeleri... ] }
- "update_all_panels": Mevcut tüm kareleri topluca günceller. data: { "panels": [ ...güncel tüm panel objeleri... ] }`;
  },

  async ask(userMessage, context, settings) {
    const personaId = settings.agentPersona || "mira";
    const systemPrompt = this.buildSystemPrompt(context, personaId);
    const recent = this.history.slice(-6);
    const messages = [
      { role: "system", content: systemPrompt },
      ...recent,
      { role: "user", content: userMessage }
    ];

    const callGroq = async () => {
      if (!settings.groqKey) throw new Error("Groq anahtarı eksik");
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.groqKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages,
          temperature: 0.7,
          response_format: { type: "json_object" }
        })
      });
      if (!res.ok) throw new Error(`Groq hata (${res.status})`);
      const data = await res.json();
      return JSON.parse(data.choices[0].message.content);
    };

    const callOpenRouter = async () => {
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
          temperature: 0.7
        })
      });
      if (!res.ok) throw new Error(`OpenRouter hata (${res.status})`);
      const data = await res.json();
      const raw = data.choices[0].message.content || "{}";
      return JSON.parse(raw.replace(/```json|```/g, "").trim());
    };

    const callGemini = async () => {
      if (!settings.geminiKey) throw new Error("Gemini anahtarı eksik");
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(settings.geminiKey)}`;
      const promptText = `${systemPrompt}\n\nGEÇMİŞ:\n${recent.map((m) => `${m.role}: ${m.content}`).join("\n")}\n\nKULLANICI: ${userMessage}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: promptText }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.7 }
        })
      });
      if (!res.ok) throw new Error(`Gemini hata (${res.status})`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      return JSON.parse(text.replace(/```json|```/g, "").trim());
    };

    const order =
      settings.textProvider === "gemini"
        ? [callGemini, callGroq, callOpenRouter]
        : settings.textProvider === "openrouter"
          ? [callOpenRouter]
          : [callGroq, callOpenRouter, callGemini];

    let result = null;
    for (const fn of order) {
      try {
        result = await fn();
        break;
      } catch {}
    }

    if (!result) {
      throw new Error(
        "Seni duyabilmem ve sahnelerini düzenleyebilmem için Ayarlar ekranına ücretsiz bir Groq veya OpenRouter anahtarı eklemen yeterli."
      );
    }

    this.history.push({ role: "user", content: userMessage });
    this.history.push({ role: "assistant", content: result.reply || "Tamamdır!" });
    return result;
  },

  speakTurkish(text) {
    if (!("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "tr-TR";
      u.rate = 1.02;
      u.pitch = 1.08;
      const voices = window.speechSynthesis.getVoices();
      const trFemale = voices.find(
        (v) => v.lang.toLowerCase().startsWith("tr") && /yelda|emel|female|kadın|google/i.test(v.name)
      ) || voices.find((v) => v.lang.toLowerCase().startsWith("tr"));
      if (trFemale) u.voice = trFemale;
      window.speechSynthesis.speak(u);
    } catch {}
  },

  createVoiceRecognizer({ onStart, onResult, onEnd, onError }) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return null;

    const rec = new SpeechRec();
    rec.lang = "tr-TR";
    rec.interimResults = true;
    rec.continuous = false;

    rec.onstart = () => onStart && onStart();
    rec.onresult = (event) => {
      let transcript = "";
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }
      onResult && onResult(transcript.trim(), isFinal);
    };
    rec.onerror = (e) => onError && onError(e.error);
    rec.onend = () => onEnd && onEnd();
    return rec;
  }
};
