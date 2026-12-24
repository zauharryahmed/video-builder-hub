import type { PageProfile, StoryDraft } from '../types/studio';

const DRAFT_STORAGE_KEY = 'current_draft';
const PROFILES_STORAGE_KEY = 'page_profiles';

export const DEFAULT_PAGE_PROFILES: PageProfile[] = [
  {
    id: 'fb-hideki-takeru',
    name: 'FB HIDEKI TAKERU',
    watermarkText: 'FB HIDEKI TAKERU',
    videoWatermarkStyle: 'Smooth continuous vertical loop bottom-to-top',
    comicWatermarkStyle: 'Static diagonal center',
    watermarkOpacity: 20,
    visualStyle: 'Flat-Style 2D Vector Cartoon',
    toneDefault: 'Punchy, fast-paced hook with dramatic curiosity and clear payoff',
    isDefault: true,
  },
];

export function getUserApiKey(uid: string): string {
  try {
    return localStorage.getItem(`gemini_key_${uid}`)?.trim() || '';
  } catch {
    return '';
  }
}

export function setUserApiKey(uid: string, key: string): void {
  localStorage.setItem(`gemini_key_${uid}`, key.trim());
}

export function clearUserApiKey(uid: string): void {
  localStorage.removeItem(`gemini_key_${uid}`);
}

export function loadPageProfiles(): PageProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(DEFAULT_PAGE_PROFILES));
      return DEFAULT_PAGE_PROFILES;
    }
    const parsed = JSON.parse(raw) as PageProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(DEFAULT_PAGE_PROFILES));
      return DEFAULT_PAGE_PROFILES;
    }
    return parsed;
  } catch {
    return DEFAULT_PAGE_PROFILES;
  }
}

export function savePageProfiles(profiles: PageProfile[]): void {
  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
}

export function createEmptyDraft(defaultProfileId = 'fb-hideki-takeru'): StoryDraft {
  return {
    id: `draft_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    selectedProfileId: defaultProfileId,
    selectedModel: 'gemini-helium',
    topic: '',
    genre: 'Mystery & Everyday Twist',
    step1: null,
    step2: null,
    step3: null,
    step4: null,
  };
}

export function loadDraft(): StoryDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return createEmptyDraft();
    }
    const parsed = JSON.parse(raw) as Partial<StoryDraft>;
    return {
      ...createEmptyDraft(),
      ...parsed,
    };
  } catch {
    return createEmptyDraft();
  }
}

export function saveDraft(draft: StoryDraft): void {
  const next: StoryDraft = {
    ...draft,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
}
