import type { PageProfile } from '../types/studio';

export type VideoWatermarkMode = 'vertical-loop' | 'static-corner' | 'none';
export type ComicWatermarkMode = 'diagonal-center' | 'static-corner' | 'none';

export interface PresetMediaRule {
  presetKey: string;
  mediaPipelineEnabled: boolean;
  styleName: string;
  promptStyleDirective: string;
  videoAspectRatio: '9:16';
  comicAspectRatio: '4:5';
  videoResolution: {
    width: number;
    height: number;
  };
  comicResolution: {
    width: number;
    height: number;
  };
  watermark: {
    text: string;
    opacity: number; // 0.0 to 1.0
    videoMode: VideoWatermarkMode;
    comicMode: ComicWatermarkMode;
  };
  subtitleRule: {
    enabled: boolean;
    position: 'lower-third';
    syncWithNarration: boolean;
  };
  imageModel: string;
  ttsModel: string;
  ttsVoice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  inactiveNotice?: string;
}

/**
 * Preset-scoped media configuration map keyed by preset ID.
 * Media rules are isolated per page preset rather than hardcoded globally.
 */
export const PRESET_MEDIA_RULES: Record<string, PresetMediaRule> = {
  'fb-hideki-takeru': {
    presetKey: 'fb-hideki-takeru',
    mediaPipelineEnabled: true,
    styleName: 'Flat-Style 2D Vector Cartoon',
    promptStyleDirective:
      'Flat-Style 2D Vector Cartoon illustration, crisp clean vector linework, bold cel-shaded flat colors, expressive character posing, high readability vertical framing, zero photorealism, zero text overlays.',
    videoAspectRatio: '9:16',
    comicAspectRatio: '4:5',
    videoResolution: { width: 720, height: 1280 },
    comicResolution: { width: 1080, height: 1350 },
    watermark: {
      text: 'FB HIDEKI TAKERU',
      opacity: 0.2,
      videoMode: 'vertical-loop',
      comicMode: 'diagonal-center',
    },
    subtitleRule: {
      enabled: true,
      position: 'lower-third',
      syncWithNarration: true,
    },
    imageModel: 'gemini-3.1-flash-lite-image',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    ttsVoice: 'Kore',
  },
};

function normalizePresetKey(profile: PageProfile): string {
  const byId = profile.id.trim().toLowerCase();
  if (PRESET_MEDIA_RULES[byId]) return byId;
  const byName = profile.name.trim().toLowerCase();
  if (byName === 'fb hideki takeru' || byId === 'hideki-takeru') {
    return 'fb-hideki-takeru';
  }
  return byId;
}

/**
 * Resolves the media rule config for a given PageProfile.
 * Non-Hideki presets keep their own independent rule slots and placeholder/fallback behavior.
 */
export function getPresetMediaRule(profile: PageProfile): PresetMediaRule {
  const key = normalizePresetKey(profile);
  const configured = PRESET_MEDIA_RULES[key];
  if (configured) {
    return configured;
  }

  return {
    presetKey: profile.id,
    mediaPipelineEnabled: false,
    styleName: profile.visualStyle,
    promptStyleDirective: `${profile.visualStyle} style, clean composition.`,
    videoAspectRatio: '9:16',
    comicAspectRatio: '4:5',
    videoResolution: { width: 720, height: 1280 },
    comicResolution: { width: 1080, height: 1350 },
    watermark: {
      text: profile.watermarkText,
      opacity: Math.min(1, Math.max(0.05, profile.watermarkOpacity / 100)),
      videoMode: profile.videoWatermarkStyle.toLowerCase().includes('loop')
        ? 'vertical-loop'
        : 'static-corner',
      comicMode: profile.comicWatermarkStyle.toLowerCase().includes('diagonal')
        ? 'diagonal-center'
        : 'static-corner',
    },
    subtitleRule: {
      enabled: true,
      position: 'lower-third',
      syncWithNarration: true,
    },
    imageModel: 'gemini-3.1-flash-lite-image',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    ttsVoice: 'Kore',
    inactiveNotice: `Preset "${profile.name}" uses its own modular rule slot (${profile.visualStyle} · ${profile.watermarkText} @ ${profile.watermarkOpacity}%). Automated image & video rendering is currently enabled specifically for FB HIDEKI TAKERU; use Steps 1–4 Raw JSON and prompt exports for this preset.`,
  };
}
