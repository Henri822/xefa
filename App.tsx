/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import jsPDF from 'jspdf';
import { MAX_STORY_PAGES, BACK_COVER_PAGE, TOTAL_PAGES, INITIAL_PAGES, BATCH_SIZE, DECISION_PAGES, GENRES, TONES, LANGUAGES, ComicFace, Beat, Persona } from './types';
import { Setup } from './Setup';
import { Book } from './Book';
import { useApiKey } from './useApiKey';
import { ApiKeyDialog } from './ApiKeyDialog';

// --- Constants ---
const MODEL_V3 = "gemini-3-pro-image-preview";
const MODEL_IMAGE_GEN_NAME = MODEL_V3;
const MODEL_TEXT_NAME = MODEL_V3;

const App: React.FC = () => {
  // --- API Key Hook ---
  const { validateApiKey, setShowApiKeyDialog, showApiKeyDialog, handleApiKeyDialogContinue } = useApiKey();

  const [hero, setHeroState] = useState<Persona | null>(null);
  const [friend, setFriendState] = useState<Persona | null>(null);
  const [selectedGenre, setSelectedGenre] = useState(GENRES[0]);
  const [selectedLanguage, setSelectedLanguage] = useState(LANGUAGES[0].code);
  const [customPremise, setCustomPremise] = useState("");
  const [storyTone, setStoryTone] = useState(TONES[0]);
  const [richMode, setRichMode] = useState(true);
  
  const heroRef = useRef<Persona | null>(null);
  const friendRef = useRef<Persona | null>(null);

  const setHero = (p: Persona | null) => { setHeroState(p); heroRef.current = p; };
  const setFriend = (p: Persona | null) => { setFriendState(p); friendRef.current = p; };
  
  const [comicFaces, setComicFaces] = useState<ComicFace[]>([]);
  const [currentSheetIndex, setCurrentSheetIndex] = useState(0);
  const [isStarted, setIsStarted] = useState(false);
  
  // --- Transition States ---
  const [showSetup, setShowSetup] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const generatingPages = useRef(new Set<number>());
  const historyRef = useRef<ComicFace[]>([]);

  // --- AI Helpers ---
  const getAI = () => {
    return new GoogleGenAI({ apiKey: process.env.API_KEY });
  };

  const handleAPIError = (e: any) => {
    const msg = String(e);
    console.error("API Error:", msg);
    if (
      msg.includes('Requested entity was not found') || 
      msg.includes('API_KEY_INVALID') || 
      msg.toLowerCase().includes('permission denied')
    ) {
      setShowApiKeyDialog(true);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const generateBeat = async (history: ComicFace[], isRightPage: boolean, pageNum: number, isDecisionPage: boolean): Promise<Beat> => {
    if (!heroRef.current) throw new Error("No Hero");

    const isFinalPage = pageNum === MAX_STORY_PAGES;
    const langName = LANGUAGES.find(l => l.code === selectedLanguage)?.name || "Portuguese";

    const relevantHistory = history
        .filter(p => p.type === 'story' && p.narrative && (p.pageIndex || 0) < pageNum)
        .sort((a, b) => (a.pageIndex || 0) - (b.pageIndex || 0));

    const historyText = relevantHistory.map(p => 
      `[Página ${p.pageIndex}] [Foco: ${p.narrative?.focus_char}] (Legenda: "${p.narrative?.caption || ''}") (Diálogo: "${p.narrative?.dialogue || ''}") (Cena: ${p.narrative?.scene}) ${p.resolvedChoice ? `-> ESCOLHA DO USUÁRIO: "${p.resolvedChoice}"` : ''}`
    ).join('\n');

    let friendInstruction = "Ainda não apresentado.";
    if (friendRef.current) {
        friendInstruction = "ATIVO e PRESENTE.";
    }

    let coreDriver = `GÊNERO: ${selectedGenre}. TOM: ${storyTone}.`;
    if (selectedGenre === 'Personalizado') {
        coreDriver = `PREMISSA DA HISTÓRIA: ${customPremise || "Uma aventura totalmente única e imprevisível"}.`;
    }

    let instruction = `Continue a história. TODO O TEXTO DE SAÍDA (Legendas, Diálogos, Escolhas) DEVE ESTAR EM ${langName.toUpperCase()}. ${coreDriver}`;
    if (richMode) {
        instruction += " MODO RICO ATIVADO. Priorize pensamentos profundos e descrições detalhadas.";
    }

    if (isFinalPage) {
        instruction += " ÚLTIMA PÁGINA. Deve terminar com 'CONTINUA...' (ou equivalente localizado).";
    } else if (isDecisionPage) {
        instruction += " Termine com uma escolha psicológica sobre VALORES ou RISCO.";
    }

    const prompt = `
Você é um roteirista de quadrinhos. PÁGINA ${pageNum} de ${MAX_STORY_PAGES}.
IDIOMA ALVO PARA TEXTO: ${langName} (CRÍTICO: LEGENDAS, DIÁLOGOS, ESCOLHAS DEVEM ESTAR NESTE IDIOMA).
${coreDriver}

PERSONAGENS:
- HERÓI: Ativo.
- COADJUVANTE: ${friendInstruction}

HISTÓRICO ANTERIOR:
${historyText.length > 0 ? historyText : "Comece a aventura."}

REGRAS:
1. SEM REPETIÇÃO.
2. IDIOMA: Todo texto visível ao usuário DEVE estar em ${langName}.
3. A descrição da cena ('scene') DEVE ESTAR SEMPRE EM INGLÊS para o modelo artístico.

SAÍDA APENAS JSON ESTRITO:
{
  "caption": "Texto do narrador em ${langName}.",
  "dialogue": "Fala do personagem em ${langName}.",
  "scene": "Visual description in ENGLISH for the artist model.",
  "focus_char": "hero" OR "friend" OR "other",
  "choices": ["Opção A em ${langName}", "Opção B em ${langName}"] (Apenas se página de decisão)
}
`;
    try {
        const ai = getAI();
        const res = await ai.models.generateContent({ model: MODEL_TEXT_NAME, contents: prompt, config: { responseMimeType: 'application/json' } });
        let rawText = res.text || "{}";
        rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(rawText);
        return parsed as Beat;
    } catch (e) {
        handleAPIError(e);
        return { caption: "...", scene: `Generic scene for page ${pageNum}.`, focus_char: 'hero', choices: [] };
    }
  };

  const launchStory = async () => {
    const hasKey = await validateApiKey();
    if (!hasKey) return;
    
    if (!heroRef.current) return;
    if (selectedGenre === 'Personalizado' && !customPremise.trim()) {
        alert("Por favor, insira uma premissa personalizada para a história.");
        return;
    }
    setIsTransitioning(true);
    
    const coverFace: ComicFace = { id: 'cover', type: 'cover', choices: [], isLoading: true, pageIndex: 0 };
    setComicFaces([coverFace]);
    historyRef.current = [coverFace];
    generatingPages.current.add(0);

    generateSinglePage('cover', 0, 'cover').finally(() => generatingPages.current.delete(0));
    
    setTimeout(async () => {
        setIsStarted(true);
        setShowSetup(false);
        setIsTransitioning(false);
        await generateBatch(1, INITIAL_PAGES);
    }, 1100);
  };

  const handleHeroUpload = async (file: File) => {
       try { const base64 = await fileToBase64(file); setHero({ base64, desc: "O Herói Principal" }); } catch (e) { alert("Falha ao carregar herói"); }
  };
  const handleFriendUpload = async (file: File) => {
       try { const base64 = await fileToBase64(file); setFriend({ base64, desc: "O Coadjuvante" }); } catch (e) { alert("Falha ao carregar coadjuvante"); }
  };

  // Reusing the rest of the logic...
  const generatePersona = async (desc: string): Promise<Persona> => {
      const style = "Modern American comic book art";
      try {
          const ai = getAI();
          const res = await ai.models.generateContent({
              model: MODEL_IMAGE_GEN_NAME,
              contents: { text: `STYLE: Masterpiece ${style} character sheet. Character: ${desc}` },
              config: { imageConfig: { aspectRatio: '1:1' } }
          });
          const part = res.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
          if (part?.inlineData?.data) return { base64: part.inlineData.data, desc };
          throw new Error("Failed");
      } catch (e) { handleAPIError(e); throw e; }
  };

  const generateImage = async (beat: Beat, type: ComicFace['type']): Promise<string> => {
    const contents = [];
    if (heroRef.current?.base64) {
        contents.push({ text: "REFERENCE 1 [HERO]:" });
        contents.push({ inlineData: { mimeType: 'image/jpeg', data: heroRef.current.base64 } });
    }
    if (friendRef.current?.base64) {
        contents.push({ text: "REFERENCE 2 [CO-STAR]:" });
        contents.push({ inlineData: { mimeType: 'image/jpeg', data: friendRef.current.base64 } });
    }
    let promptText = `STYLE: comic book art, detailed. `;
    if (type === 'cover') {
        promptText += `TYPE: Comic Book Cover. TITLE: "INFINITE HEROES".`;
    } else if (type === 'back_cover') {
        promptText += `TYPE: Comic Back Cover.`;
    } else {
        promptText += `TYPE: Vertical comic panel. SCENE: ${beat.scene}.`;
    }
    contents.push({ text: promptText });
    try {
        const ai = getAI();
        const res = await ai.models.generateContent({
          model: MODEL_IMAGE_GEN_NAME,
          contents: contents,
          config: { imageConfig: { aspectRatio: '2:3' } }
        });
        const part = res.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        return part?.inlineData?.data ? `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` : '';
    } catch (e) { handleAPIError(e); return ''; }
  };

  const updateFaceState = (id: string, updates: Partial<ComicFace>) => {
      setComicFaces(prev => prev.map(f => f.id === id ? { ...f, ...updates } : f));
      const idx = historyRef.current.findIndex(f => f.id === id);
      if (idx !== -1) historyRef.current[idx] = { ...historyRef.current[idx], ...updates };
  };

  const generateSinglePage = async (faceId: string, pageNum: number, type: ComicFace['type']) => {
      const isDecision = DECISION_PAGES.includes(pageNum);
      let beat: Beat = { scene: "", choices: [], focus_char: 'other' };
      if (type === 'story') {
           beat = await generateBeat(historyRef.current, pageNum % 2 === 0, pageNum, isDecision);
      }
      updateFaceState(faceId, { narrative: beat, choices: beat.choices, isDecisionPage: isDecision });
      const url = await generateImage(beat, type);
      updateFaceState(faceId, { imageUrl: url, isLoading: false });
  };

  const generateBatch = async (startPage: number, count: number) => {
      const pagesToGen: number[] = [];
      for (let i = 0; i < count; i++) {
          const p = startPage + i;
          if (p <= TOTAL_PAGES && !generatingPages.current.has(p)) pagesToGen.push(p);
      }
      if (pagesToGen.length === 0) return;
      pagesToGen.forEach(p => generatingPages.current.add(p));
      const newFaces = pagesToGen.map(pageNum => ({ id: `page-${pageNum}`, type: pageNum === BACK_COVER_PAGE ? 'back_cover' as const : 'story' as const, choices: [], isLoading: true, pageIndex: pageNum }));
      setComicFaces(prev => [...prev, ...newFaces]);
      newFaces.forEach(f => historyRef.current.push(f));
      for (const pageNum of pagesToGen) {
           await generateSinglePage(`page-${pageNum}`, pageNum, pageNum === BACK_COVER_PAGE ? 'back_cover' : 'story');
           generatingPages.current.delete(pageNum);
      }
  };

  const handleChoice = async (pageIndex: number, choice: string) => {
      updateFaceState(`page-${pageIndex}`, { resolvedChoice: choice });
      const maxPage = Math.max(...historyRef.current.map(f => f.pageIndex || 0));
      if (maxPage + 1 <= TOTAL_PAGES) generateBatch(maxPage + 1, BATCH_SIZE);
  };

  const resetApp = () => {
      setIsStarted(false); setShowSetup(true); setComicFaces([]); setCurrentSheetIndex(0); historyRef.current = []; generatingPages.current.clear(); setHero(null); setFriend(null);
  };

  const downloadPDF = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [480, 720] });
    const pagesToPrint = comicFaces.filter(face => face.imageUrl && !face.isLoading).sort((a, b) => (a.pageIndex || 0) - (b.pageIndex || 0));
    pagesToPrint.forEach((face, index) => {
        if (index > 0) doc.addPage([480, 720], 'portrait');
        if (face.imageUrl) doc.addImage(face.imageUrl, 'JPEG', 0, 0, 480, 720);
    });
    doc.save('Herois-Infinitos.pdf');
  };

  return (
    <div className="comic-scene">
      {showApiKeyDialog && <ApiKeyDialog onContinue={handleApiKeyDialogContinue} />}
      <Setup show={showSetup} isTransitioning={isTransitioning} hero={hero} friend={friend} selectedGenre={selectedGenre} selectedLanguage={selectedLanguage} customPremise={customPremise} richMode={richMode} onHeroUpload={handleHeroUpload} onFriendUpload={handleFriendUpload} onGenreChange={setSelectedGenre} onLanguageChange={setSelectedLanguage} onPremiseChange={setCustomPremise} onRichModeChange={setRichMode} onLaunch={launchStory} />
      <Book comicFaces={comicFaces} currentSheetIndex={currentSheetIndex} isStarted={isStarted} isSetupVisible={showSetup && !isTransitioning} onSheetClick={(i) => { if (i < currentSheetIndex) setCurrentSheetIndex(i); else if (i === currentSheetIndex && comicFaces.find(f => f.pageIndex === i)?.imageUrl) setCurrentSheetIndex(prev => prev + 1); }} onChoice={handleChoice} onOpenBook={() => setCurrentSheetIndex(1)} onDownload={downloadPDF} onReset={resetApp} />
    </div>
  );
};

export default App;