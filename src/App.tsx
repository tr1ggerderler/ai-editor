import { useEffect, useRef, useState } from "react";
import { GoogleGenAI } from "@google/genai";
import { Bot, Code2, Settings, Plus, Send, PanelLeftClose, Sparkles, KeyRound, Save, Trash2 } from "lucide-react";

type Message = { role: "user" | "model"; text: string };

const DEFAULT_RULES = "Sen NEXUS AI adlı kişisel geliştirme asistanısın. Türkçe, açık ve teknik olarak doğru yanıt ver. Önce kullanıcının istediğini anla; emin olmadığın teknik ayrıntıları uydurma. Dosya veya komut çalıştırdığını iddia etme.";

export default function App() {
  const [apiKey, setApiKey] = useState(localStorage.getItem("nexus_api_key") || "");
  const [model, setModel] = useState(() => { const saved = localStorage.getItem("nexus_model"); return !saved || saved === "gemini-2.5-pro" || saved === "gemini-2.5-flash" || saved === "gemini-2.0-flash" ? "gemini-3.8-flash" : saved; });
  const [rules, setRules] = useState(localStorage.getItem("nexus_rules") || DEFAULT_RULES);
  const [view, setView] = useState<"chat" | "settings">("chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [chatName, setChatName] = useState("Yeni sohbet");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  const saveSettings = () => {
    localStorage.setItem("nexus_api_key", apiKey.trim());
    localStorage.setItem("nexus_model", model);
    localStorage.setItem("nexus_rules", rules);
    setError("Ayarlar bu cihazda kaydedildi.");
    window.setTimeout(() => setError(""), 2500);
  };

  const newChat = () => {
    setMessages([]);
    setChatName("Yeni sohbet");
    setError("");
    setView("chat");
  };

  const sendMessage = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    if (!apiKey.trim()) {
      setError("Önce Ayarlar bölümünden Gemini API anahtarını gir.");
      setView("settings");
      return;
    }

    const next = [...messages, { role: "user" as const, text }];
    setMessages(next);
    setPrompt("");
    setBusy(true);
    setError("");
    if (chatName === "Yeni sohbet") setChatName(text.slice(0, 32));

    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const maxAttempts = 3;
    const retryDelays = [2000, 4000];
    const isTemporaryError = (value: unknown) => {
      const raw = value instanceof Error ? value.message : String(value);
      const status = Number((value as { status?: number; code?: number })?.status ?? (value as { code?: number })?.code);
      return [408, 429, 500, 502, 503, 504].includes(status) ||
        /\\b(408|429|500|502|503|504)\\b|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed|network error|temporar/i.test(raw);
    };

    try {
      let responseText = "";
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let timeoutId: number | undefined;
        try {
          const request = ai.models.generateContent({
            model,
            contents: next.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
            config: { systemInstruction: rules }
          });
          const response = await Promise.race([
            request,
            new Promise<never>((_, reject) => {
              timeoutId = window.setTimeout(
                () => reject(new Error("İstek 45 saniyede yanıt vermedi. Gemini sunucusu yoğun olabilir.")),
                45000
              );
            })
          ]);
          responseText = response.text || "Model boş yanıt döndürdü.";
          break;
        } catch (e) {
          if (attempt >= maxAttempts || !isTemporaryError(e)) throw e;
          setError(`Gemini geçici olarak yanıt vermiyor. ${attempt}. deneme başarısız; tekrar deneniyor...`);
          await new Promise(resolve => window.setTimeout(resolve, retryDelays[attempt - 1]));
        } finally {
          if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        }
      }

      setMessages([...next, { role: "model", text: responseText }]);
      setError("");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError("Gemini isteği başarısız: " + message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Sparkles size={19} /></div><span>NEXUS <b>AI</b></span><button className="icon-btn collapse"><PanelLeftClose size={17}/></button></div>
        <button className="new-chat" onClick={newChat}><Plus size={17}/> Yeni sohbet</button>
        <div className="side-label">ÇALIŞMA ALANI</div>
        <button className={view === "chat" ? "nav-item active" : "nav-item"} onClick={() => setView("chat")}><Code2 size={17}/> Gemini çalışma alanı</button>
        <div className="side-spacer"/>
        <div className="side-bottom">
          <button className={view === "settings" ? "nav-item active" : "nav-item"} onClick={() => setView("settings")}><Settings size={17}/> Ayarlar</button>
          <div className="profile"><div className="avatar">N</div><div><strong>Kişisel çalışma alanı</strong><small>Yerel oturum</small></div></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar"><div className="crumb"><span>Çalışma alanı</span><span className="slash">/</span><strong>{view === "settings" ? "Ayarlar" : chatName}</strong></div><div className="model-pill"><span className="status-dot"/> Gemini bağlantısı</div></header>
        {view === "settings" ? (
          <section className="settings-page">
            <div className="page-heading"><div className="eyebrow">YAPILANDIRMA</div><h1>Ayarlar</h1><p>Modelini ve NEXUS AI davranış kurallarını düzenle.</p></div>
            <div className="settings-card">
              <div className="card-title"><KeyRound size={18}/><div><h2>Gemini API</h2><p>Google AI Studio üzerinden aldığın API anahtarını kullan.</p></div></div>
              <label>API anahtarı</label><input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="AIza..." autoComplete="off"/>
              <label>Model</label><select value={model} onChange={e => setModel(e.target.value)}><option value="gemini-3.8-flash">Gemini 3.8 Flash</option></select>
            </div>
            <div className="settings-card">
              <div className="card-title"><Bot size={18}/><div><h2>Sistem talimatları</h2><p>Asistanın yanıt tarzını ve çalışma yaklaşımını belirle.</p></div></div>
              <label>Genel talimat</label><textarea className="rules" value={rules} onChange={e => setRules(e.target.value)} rows={7}/>
              <div className="card-footer"><span>Bu talimatlar yerel cihazında saklanır.</span><button className="primary-btn" onClick={saveSettings}><Save size={16}/> Ayarları kaydet</button></div>
            </div>
            {error && <div className="notice">{error}</div>}
            <div className="security-note">API anahtarın bu uygulamanın yerel depolamasında tutulur. Paylaşılan veya güvenilmeyen bilgisayarlarda kullanma.</div>
          </section>
        ) : (
          <section className="chat-page">
            {messages.length === 0 ? <div className="welcome"><div className="welcome-icon"><Sparkles size={25}/></div><div className="eyebrow">NEXUS AI · v0.1.0</div><h1>Birlikte geliştirelim.</h1><p>Gemini destekli kişisel geliştirme alanın hazır.</p><div className="suggestions"><button onClick={() => setPrompt("Bu projeyi incele ve geliştirme planı öner.")}><Code2 size={17}/><span><b>Projeyi planla</b><small>Bir geliştirme yol haritası oluştur</small></span></button><button onClick={() => setPrompt("Bir hata ayıklama sürecini adım adım açıkla.")}><Bot size={17}/><span><b>Hata ayıkla</b><small>Sorunları sistematik incele</small></span></button></div></div> :
              <div className="messages">{messages.map((m, i) => <article className={m.role === "user" ? "message user-message" : "message assistant-message"} key={i}><div className="message-icon">{m.role === "user" ? "S" : <Sparkles size={16}/>}</div><div className="message-body"><div className="message-role">{m.role === "user" ? "Sen" : "NEXUS AI"}</div><div className="message-text">{m.text}</div></div></article>)}{busy && <article className="message assistant-message"><div className="message-icon"><Sparkles size={16}/></div><div className="message-body"><div className="message-role">NEXUS AI</div><div className="typing">Yanıt hazırlanıyor<span>...</span></div></div></article>}<div ref={bottomRef}/></div>}
            {error && <div className="error-banner">{error}</div>}
            <div className="composer-wrap"><div className="composer"><textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} placeholder="NEXUS AI'a bir şey sor..." rows={1}/><button className="send-btn" disabled={!prompt.trim() || busy} onClick={() => void sendMessage()}><Send size={17}/></button></div><div className="composer-hint">Enter gönderir · Shift + Enter yeni satır</div></div>
          </section>
        )}
      </main>
    </div>
  );
}
