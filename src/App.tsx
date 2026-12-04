import { useEffect, useRef, useState } from "react";
import { GoogleGenAI } from "@google/genai";
import { Bot, Code2, Settings, Plus, Send, PanelLeftClose, Sparkles, KeyRound, Save, FolderOpen, FolderPlus, FileCode, ChevronRight, RefreshCw, MessageSquare } from "lucide-react";

type Message = { role: "user" | "model"; text: string };
type TreeEntry = { name: string; path: string; kind: "file" | "directory"; children?: TreeEntry[] };
type Project = { name: string; path: string; tree: TreeEntry[] };

declare global {
  interface Window {
    nexus: {
      platform: string;
      appVersion: string;
      openProject: () => Promise<Project | null>;
      createProject: (name: string) => Promise<Project | null>;
      refreshProject: () => Promise<Project | null>;
      readFile: (path: string) => Promise<string>;
      writeFile: (path: string, content: string) => Promise<boolean>;
    };
  }
}

function FileTree({ entries, onOpen, depth = 0 }: { entries: TreeEntry[]; onOpen: (entry: TreeEntry) => void; depth?: number }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return <div className="file-tree">{entries.map(entry => {
    const isExpanded = expanded[entry.path] ?? depth === 0;
    return <div key={entry.path}>
      <button
        className={entry.kind === "directory" ? "tree-item directory-item" : "tree-item"}
        style={{ paddingLeft: 10 + depth * 14 }}
        onClick={() => entry.kind === "directory"
          ? setExpanded(current => ({ ...current, [entry.path]: !isExpanded }))
          : onOpen(entry)}
        title={entry.path}
      >
        {entry.kind === "directory"
          ? <ChevronRight className={isExpanded ? "tree-chevron expanded" : "tree-chevron"} size={13}/>
          : <FileCode size={13}/>}
        <span>{entry.name}</span>
      </button>
      {entry.kind === "directory" && isExpanded && entry.children && (
        <FileTree entries={entry.children} onOpen={onOpen} depth={depth + 1}/>
      )}
    </div>;
  })}</div>;
}

const DEFAULT_RULES = "Sen NEXUS AI adlı kişisel geliştirme asistanısın. Türkçe, açık ve teknik olarak doğru yanıt ver. Önce kullanıcının istediğini anla; emin olmadığın teknik ayrıntıları uydurma. Dosya veya komut çalıştırdığını iddia etme.";

export default function App() {
  const [apiKey, setApiKey] = useState(localStorage.getItem("nexus_api_key") || "");
  const [model, setModel] = useState(() => { const saved = localStorage.getItem("nexus_model"); return !saved || saved === "gemini-2.5-pro" || saved === "gemini-2.5-flash" || saved === "gemini-2.0-flash" ? "gemini-3.8-flash" : saved; });
  const [rules, setRules] = useState(localStorage.getItem("nexus_rules") || DEFAULT_RULES);
  const [view, setView] = useState<"chat" | "settings" | "editor">("chat");
  const [project, setProject] = useState<Project | null>(null);
  const [selectedFile, setSelectedFile] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [fileDirty, setFileDirty] = useState(false);
  const [workspaceStatus, setWorkspaceStatus] = useState("");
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

  const openProject = async () => {
    try {
      const opened = await window.nexus.openProject();
      if (opened) {
        setProject(opened);
        setSelectedFile("");
        setFileContent("");
        setFileDirty(false);
        setView("editor");
        setWorkspaceStatus("Proje açıldı.");
      }
    } catch (e) {
      setWorkspaceStatus("Proje açılamadı: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const createProject = async () => {
    const name = window.prompt("Yeni proje adı:");
    if (!name?.trim()) return;
    try {
      const created = await window.nexus.createProject(name);
      if (created) {
        setProject(created);
        setSelectedFile("");
        setFileContent("");
        setFileDirty(false);
        setView("editor");
        setWorkspaceStatus("Proje oluşturuldu.");
      }
    } catch (e) {
      setWorkspaceStatus("Proje oluşturulamadı: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const refreshProject = async () => {
    try {
      const refreshed = await window.nexus.refreshProject();
      if (refreshed) {
        setProject(refreshed);
        setWorkspaceStatus("Dosya listesi yenilendi.");
      }
    } catch (e) {
      setWorkspaceStatus("Yenileme başarısız: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const openFile = async (entry: TreeEntry) => {
    if (fileDirty && !window.confirm("Kaydedilmemiş değişiklikler var. Dosyayı yine de açmak istiyor musun?")) return;
    try {
      const content = await window.nexus.readFile(entry.path);
      setSelectedFile(entry.path);
      setFileContent(content);
      setFileDirty(false);
      setView("editor");
      setWorkspaceStatus("");
    } catch (e) {
      setWorkspaceStatus("Dosya açılamadı: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const saveFile = async () => {
    if (!selectedFile) return;
    try {
      await window.nexus.writeFile(selectedFile, fileContent);
      setFileDirty(false);
      setWorkspaceStatus("Dosya kaydedildi.");
    } catch (e) {
      setWorkspaceStatus("Kaydedilemedi: " + (e instanceof Error ? e.message : String(e)));
    }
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
        /\b(408|429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed|network error|temporar/i.test(raw);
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
        <button className={view === "chat" ? "nav-item active" : "nav-item"} onClick={() => setView("chat")}><MessageSquare size={17}/> Gemini sohbeti</button>
        <button className={view === "editor" ? "nav-item active" : "nav-item"} onClick={() => setView("editor")}><Code2 size={17}/> Kod çalışma alanı</button>
        <div className="project-heading"><span>PROJELER</span><div><button title="Proje aç" onClick={openProject}><FolderOpen size={14}/></button><button title="Yeni proje" onClick={createProject}><FolderPlus size={14}/></button></div></div>
        {project ? <div className="project-current"><strong title={project.path}>{project.name}</strong><button title="Dosyaları yenile" onClick={refreshProject}><RefreshCw size={13}/></button></div> : <div className="empty-project">Henüz proje açılmadı.</div>}
        {project && <FileTree entries={project.tree} onOpen={openFile}/>}
        {workspaceStatus && <div className="workspace-status">{workspaceStatus}</div>}
        <div className="side-spacer"/>
        <div className="side-bottom">
          <button className={view === "settings" ? "nav-item active" : "nav-item"} onClick={() => setView("settings")}><Settings size={17}/> Ayarlar</button>
          <div className="profile"><div className="avatar">N</div><div><strong>Kişisel çalışma alanı</strong><small>Yerel oturum</small></div></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar"><div className="crumb"><span>Çalışma alanı</span><span className="slash">/</span><strong>{view === "settings" ? "Ayarlar" : view === "editor" ? (selectedFile || project?.name || "Kod çalışma alanı") : chatName}</strong></div><div className="model-pill"><span className="status-dot"/> Gemini bağlantısı</div></header>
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
        ) : view === "editor" ? (
          <section className="editor-page">
            <div className="editor-toolbar">
              <div className="editor-file"><FileCode size={15}/>{selectedFile || "Dosya seçilmedi" }{fileDirty && <span className="dirty-dot"/>}</div>
              <div className="editor-actions"><button onClick={refreshProject}><RefreshCw size={14}/> Yenile</button><button className="editor-save" onClick={saveFile} disabled={!selectedFile || !fileDirty}><Save size={14}/> Kaydet</button></div>
            </div>
            {selectedFile ? <textarea className="code-editor" spellCheck={false} value={fileContent} onChange={e => { setFileContent(e.target.value); setFileDirty(true); }} /> :
              <div className="editor-empty"><Code2 size={30}/><h2>{project ? "Bir dosya seç" : "Çalışma alanını başlat"}</h2><p>{project ? "Düzenlemek için soldaki dosya ağacından bir dosya aç." : "Mevcut bir klasörü aç veya yeni bir proje oluştur."}</p><div><button onClick={openProject}><FolderOpen size={15}/> Proje aç</button><button onClick={createProject}><FolderPlus size={15}/> Yeni proje</button></div></div>}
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
