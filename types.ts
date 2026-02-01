/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export const MAX_STORY_PAGES = 10;
export const BACK_COVER_PAGE = 11;
export const TOTAL_PAGES = 11;
export const INITIAL_PAGES = 2;
export const GATE_PAGE = 2;
export const BATCH_SIZE = 6;
export const DECISION_PAGES = [3];

export const GENRES = ["Terror Clássico", "Ação de Super-Herói", "Ficção Científica Sombria", "Alta Fantasia", "Detetive Neon Noir", "Apocalipse Devastado", "Comédia Leve", "Drama Adolescente / Cotidiano", "Personalizado"];
export const TONES = [
    "FOCADO EM AÇÃO (Diálogos curtos e diretos. Foco em movimento.)",
    "MONÓLOGO INTERIOR (Legendas densas revelando pensamentos.)",
    "SARCÁSTICO (Personagens usam humor como defesa.)",
    "OPERÁTICO (Declarações dramáticas e grandes apostas.)",
    "CASUAL (Diálogos naturais, foco em relacionamentos.)",
    "OTIMISTA (Tom caloroso, gentil e esperançoso.)"
];

export const LANGUAGES = [
    { code: 'pt-BR', name: 'Português (Brasil)' },
    { code: 'en-US', name: 'Inglês (EUA)' },
    { code: 'ar-EG', name: 'Árabe (Egito)' },
    { code: 'de-DE', name: 'Alemão (Alemanha)' },
    { code: 'es-MX', name: 'Espanhol (México)' },
    { code: 'fr-FR', name: 'Francês (França)' },
    { code: 'hi-IN', name: 'Hindi (Índia)' },
    { code: 'id-ID', name: 'Indonésio (Indonésia)' },
    { code: 'it-IT', name: 'Italiano (Itália)' },
    { code: 'ja-JP', name: 'Japonês (Japão)' },
    { code: 'ko-KR', name: 'Coreano (Coreia do Sul)' },
    { code: 'ru-RU', name: 'Russo (Rússia)' },
    { code: 'ua-UA', name: 'Ucraniano (Ucrânia)' },
    { code: 'vi-VN', name: 'Vietnamita (Vietnã)' },
    { code: 'zh-CN', name: 'Chinês (China)' }
];

export interface ComicFace {
  id: string;
  type: 'cover' | 'story' | 'back_cover';
  imageUrl?: string;
  narrative?: Beat;
  choices: string[];
  resolvedChoice?: string;
  isLoading: boolean;
  pageIndex?: number;
  isDecisionPage?: boolean;
}

export interface Beat {
  caption?: string;
  dialogue?: string;
  scene: string;
  choices: string[];
  focus_char: 'hero' | 'friend' | 'other';
}

export interface Persona {
  base64: string;
  desc: string;
}