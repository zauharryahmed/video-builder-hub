import { GoogleGenAI } from '@google/genai';
import type {
  GeminiModelId,
  PageProfile,
  SceneBreakdown,
  Step1Output,
  Step4Output,
} from '../types/studio';

export class GeminiRateLimitError extends Error {
  public readonly status = 429;
  constructor(message: string) {
    super(message);
    this.name = 'GeminiRateLimitError';
  }
}

export class GeminiAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiAuthError';
  }
}

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return String(error).includes('429');
  }
  const errObj = error as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; status?: string; message?: string };
  };
  if (errObj.status === 429 || errObj.code === 429) return true;
  if (errObj.error?.code === 429 || errObj.error?.status === 'RESOURCE_EXHAUSTED') return true;
  const msg = `${errObj.message || ''} ${errObj.error?.message || ''}`.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

function isAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { status?: number; code?: number; message?: string };
  if (errObj.status === 401 || errObj.status === 403) return true;
  const msg = (errObj.message || '').toLowerCase();
  return (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('invalid api key')
  );
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return 'Unknown Gemini API error';
  }
}

function safeParseJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

async function runStructuredInteraction<T>(params: {
  apiKey: string;
  model: GeminiModelId;
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  if (!params.apiKey.trim()) {
    throw new GeminiAuthError('No Gemini API key is saved for the current Google account.');
  }

  const ai = new GoogleGenAI({ apiKey: params.apiKey.trim() });

  try {
    const interaction = await ai.interactions.create({
      model: params.model,
      system_instruction: params.systemInstruction,
      input: params.prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: params.schema,
      },
    });

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      throw new Error('Gemini returned an empty response.');
    }

    return safeParseJson<T>(outputText);
  } catch (error) {
    if (isRateLimitError(error)) {
      throw new GeminiRateLimitError(
        `Rate limit reached (HTTP 429): ${extractErrorMessage(error)}`
      );
    }
    if (isAuthError(error)) {
      throw new GeminiAuthError(
        `Invalid or unauthorized Gemini API key: ${extractErrorMessage(error)}`
      );
    }
    throw new Error(extractErrorMessage(error));
  }
}

export async function runStep1Foundation(params: {
  apiKey: string;
  model: GeminiModelId;
  topic: string;
  genre: string;
  profile: PageProfile;
}): Promise<Step1Output> {
  const systemInstruction = `You are a senior short-form video and comic story architect.
Strict rules:
1. Create a dynamic cast of original, unbranded characters (no copyrighted or trademarked IP) covering every primary and recurring character actually required by the premise and outline (e.g., 1, 2, 4, or more—do not artificially cap the cast at 3, and do not invent unused filler characters).
2. Lock every character's visual appearance, clothing, and palette into a verbatim reusable "lockedPromptBlock".
3. Lock a consistent Storyteller Voice Bible with a verbatim "lockedVoiceBlock".
4. Build a 16-scene outline where each scene is 4 to 5 seconds long, totaling 64 to 80 seconds (strictly inside the 60-90s vertical video target).
5. Honor the active Page Profile visual style ("${params.profile.visualStyle}") and tone ("${params.profile.toneDefault}").`;

  const prompt = `Story Premise / Topic:
${params.topic}

Genre / Angle: ${params.genre}
Page Profile Name: ${params.profile.name}
Visual Style Default: ${params.profile.visualStyle}
Tone Default: ${params.profile.toneDefault}

Generate the Step 1 Foundation:
- storyTitle
- totalDurationSeconds (sum of all 16 scenes, 60-90)
- characterBible (all primary and recurring original unbranded characters required by the premise—no fixed min/max limit)
- voiceBible (single cohesive Storyteller voice profile)
- sceneOutline (exactly 16 scenes numbered 1 through 16, 4-5 seconds each).`;

  const schema = {
    type: 'object',
    properties: {
      storyTitle: { type: 'string' },
      totalDurationSeconds: { type: 'integer' },
      characterBible: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            role: { type: 'string' },
            visualDescription: { type: 'string' },
            outfit: { type: 'string' },
            colorPalette: { type: 'string' },
            lockedPromptBlock: { type: 'string' },
          },
          required: [
            'id',
            'name',
            'role',
            'visualDescription',
            'outfit',
            'colorPalette',
            'lockedPromptBlock',
          ],
        },
      },
      voiceBible: {
        type: 'object',
        properties: {
          personaName: { type: 'string' },
          pace: { type: 'string' },
          tone: { type: 'string' },
          pitch: { type: 'string' },
          deliveryRules: { type: 'string' },
          lockedVoiceBlock: { type: 'string' },
        },
        required: [
          'personaName',
          'pace',
          'tone',
          'pitch',
          'deliveryRules',
          'lockedVoiceBlock',
        ],
      },
      sceneOutline: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            sceneNumber: { type: 'integer' },
            durationSeconds: { type: 'integer' },
            beatTitle: { type: 'string' },
            summary: { type: 'string' },
          },
          required: ['sceneNumber', 'durationSeconds', 'beatTitle', 'summary'],
        },
      },
    },
    required: [
      'storyTitle',
      'totalDurationSeconds',
      'characterBible',
      'voiceBible',
      'sceneOutline',
    ],
  };

  return runStructuredInteraction<Step1Output>({
    apiKey: params.apiKey,
    model: params.model,
    systemInstruction,
    prompt,
    schema,
  });
}

const SCENE_BREAKDOWN_SCHEMA = {
  type: 'object',
  properties: {
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sceneNumber: { type: 'integer' },
          durationSeconds: { type: 'integer' },
          visualAction: { type: 'string' },
          characterBibleRef: { type: 'string' },
          voiceBibleRef: { type: 'string' },
          cameraMotion: { type: 'string' },
          parallaxCue: { type: 'string' },
          bgmCue: { type: 'string' },
          sfxCue: { type: 'string' },
          narration: { type: 'string' },
          subtitles: { type: 'string' },
        },
        required: [
          'sceneNumber',
          'durationSeconds',
          'visualAction',
          'characterBibleRef',
          'voiceBibleRef',
          'cameraMotion',
          'parallaxCue',
          'bgmCue',
          'sfxCue',
          'narration',
          'subtitles',
        ],
      },
    },
  },
  required: ['scenes'],
};

export async function runStep2Scenes1To8(params: {
  apiKey: string;
  model: GeminiModelId;
  topic: string;
  profile: PageProfile;
  step1: Step1Output;
}): Promise<SceneBreakdown[]> {
  const scenes1To8 = params.step1.sceneOutline.slice(0, 8);
  const characterBlocks = params.step1.characterBible
    .map((c) => `${c.name}: ${c.lockedPromptBlock}`)
    .join('\n');

  const systemInstruction = `You are a vertical short-form video director producing exact scene JSON breakdowns.
Rules:
- Visual style for every scene MUST explicitly reflect "${params.profile.visualStyle}".
- Copy the locked Character Bible entries ONLY for characters who actually appear in that scene verbatim into "characterBibleRef", and copy the Voice Bible verbatim into "voiceBibleRef" so downstream rendering stays 100% consistent without crowding frames.
- Narration must be punchy English suited to a 4-5 second clip (8-14 words per scene).
- Subtitles must be synced, concise lower-third display text.`;

  const prompt = `Story Title: ${params.step1.storyTitle}
Original Premise: ${params.topic}
Visual Style: ${params.profile.visualStyle}
Tone: ${params.profile.toneDefault}

LOCKED CHARACTER BIBLE (COPY VERBATIM):
${characterBlocks}

LOCKED VOICE BIBLE (COPY VERBATIM):
${params.step1.voiceBible.lockedVoiceBlock}

SCENE OUTLINE FOR SCENES 1 TO 8:
${JSON.stringify(scenes1To8, null, 2)}

Generate the complete JSON breakdown for Scenes 1 through 8.`;

  const res = await runStructuredInteraction<{ scenes: SceneBreakdown[] }>({
    apiKey: params.apiKey,
    model: params.model,
    systemInstruction,
    prompt,
    schema: SCENE_BREAKDOWN_SCHEMA,
  });

  return res.scenes;
}

export async function runStep3Scenes9To16(params: {
  apiKey: string;
  model: GeminiModelId;
  topic: string;
  profile: PageProfile;
  step1: Step1Output;
  step2: SceneBreakdown[];
}): Promise<SceneBreakdown[]> {
  const scenes9To16 = params.step1.sceneOutline.slice(8, 16);
  const characterBlocks = params.step1.characterBible
    .map((c) => `${c.name}: ${c.lockedPromptBlock}`)
    .join('\n');
  const firstHalfRecap = params.step2
    .map((s) => `Scene ${s.sceneNumber}: ${s.narration}`)
    .join('\n');

  const systemInstruction = `You are a vertical short-form video director completing the second half (Scenes 9-16) of a 60-90s story arc.
Rules:
- Maintain seamless narrative continuity from Scenes 1-8 and deliver a memorable climax + payoff by Scene 16.
- Visual style MUST explicitly reflect "${params.profile.visualStyle}".
- Copy the locked Character Bible entries ONLY for characters who actually appear in that scene verbatim into "characterBibleRef", and copy the Voice Bible verbatim into "voiceBibleRef".
- Narration must be punchy English suited to 4-5 seconds per scene (8-14 words).`;

  const prompt = `Story Title: ${params.step1.storyTitle}
Original Premise: ${params.topic}
Visual Style: ${params.profile.visualStyle}
Tone: ${params.profile.toneDefault}

LOCKED CHARACTER BIBLE (COPY VERBATIM):
${characterBlocks}

LOCKED VOICE BIBLE (COPY VERBATIM):
${params.step1.voiceBible.lockedVoiceBlock}

RECAP OF SCENES 1 TO 8 NARRATION:
${firstHalfRecap}

SCENE OUTLINE FOR SCENES 9 TO 16:
${JSON.stringify(scenes9To16, null, 2)}

Generate the complete JSON breakdown for Scenes 9 through 16.`;

  const res = await runStructuredInteraction<{ scenes: SceneBreakdown[] }>({
    apiKey: params.apiKey,
    model: params.model,
    systemInstruction,
    prompt,
    schema: SCENE_BREAKDOWN_SCHEMA,
  });

  return res.scenes;
}

export async function runStep4ComicAndSocial(params: {
  apiKey: string;
  model: GeminiModelId;
  topic: string;
  profile: PageProfile;
  step1: Step1Output;
  step2: SceneBreakdown[];
  step3: SceneBreakdown[];
}): Promise<Step4Output> {
  const allScenes = [...params.step2, ...params.step3];
  const arcSummary = allScenes
    .map((s) => `Scene ${s.sceneNumber}: ${s.visualAction} | Narration: "${s.narration}"`)
    .join('\n');

  const characterBlocks = params.step1.characterBible
    .map((c) => `${c.name}: ${c.lockedPromptBlock}`)
    .join('\n');

  const systemInstruction = `You are a comic strip prompt engineer and social media copywriter.
Strict rules:
1. Build a unified 6-Panel Comic Prompt in 4:5 vertical aspect ratio using the visual style "${params.profile.visualStyle}".
2. Include the watermark specification inside the comic prompt: "${params.profile.comicWatermarkStyle}" watermark reading "${params.profile.watermarkText}" at ${params.profile.watermarkOpacity}% opacity.
3. Provide 6 distinct panels condensing the full story arc cleanly with speech bubbles or crisp captions.
4. Write a Social Media Caption in English that is STRICTLY between 30 and 40 words long (count carefully before finalizing), followed by exactly 5 relevant hashtags.`;

  const prompt = `Story Title: ${params.step1.storyTitle}
Original Premise: ${params.topic}
Page Profile: ${params.profile.name}
Visual Style: ${params.profile.visualStyle}
Watermark Text: ${params.profile.watermarkText}
Comic Watermark Style: ${params.profile.comicWatermarkStyle} (${params.profile.watermarkOpacity}% opacity)

LOCKED CHARACTER BIBLE:
${characterBlocks}

FULL 16-SCENE STORY ARC:
${arcSummary}

Generate:
1. comicPrompt (single complete prompt specifying 4:5 ratio, 2x3 6-panel grid, character consistency, style, and static ${params.profile.watermarkOpacity}% diagonal center watermark "${params.profile.watermarkText}")
2. panels (array of 6 objects with panelNumber 1..6, visualPrompt, captionOrDialogue)
3. socialCaption (STRICTLY 30 to 40 words in English, no hashtags inside this field)
4. hashtags (array of exactly 5 hashtag strings starting with #).`;

  const schema = {
    type: 'object',
    properties: {
      comicPrompt: { type: 'string' },
      panels: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            panelNumber: { type: 'integer' },
            visualPrompt: { type: 'string' },
            captionOrDialogue: { type: 'string' },
          },
          required: ['panelNumber', 'visualPrompt', 'captionOrDialogue'],
        },
      },
      socialCaption: { type: 'string' },
      hashtags: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: ['comicPrompt', 'panels', 'socialCaption', 'hashtags'],
  };

  return runStructuredInteraction<Step4Output>({
    apiKey: params.apiKey,
    model: params.model,
    systemInstruction,
    prompt,
    schema,
  });
}
