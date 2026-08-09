import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { PetType } from '@/types/pet';

// Client-side abstraction over the real generation pipeline. The UI never talks
// to Gemini (or any provider) directly — only to our own server route, which is
// the one place the API key lives. Swapping providers later means editing
// app/api/generate-companion+api.ts, not this file or any screen.

export type GenerationErrorCode =
  | 'INVALID_IMAGE'
  | 'GENERATION_FAILURE'
  | 'GENERATION_TIMEOUT'
  | 'NETWORK_FAILURE'
  | 'SERVER_MISCONFIGURED';

export interface GenerationSuccess {
  success: true;
  imageUri: string;
}

export interface GenerationFailure {
  success: false;
  code: GenerationErrorCode;
  message: string;
}

export type GenerationResult = GenerationSuccess | GenerationFailure;

const CLIENT_TIMEOUT_MS = 55_000;

function extractBase64(dataUri: string): { base64: string; mimeType: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUri);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

/**
 * Web: same-origin, relative fetch works as-is.
 * Native + dev: Expo's dev server also serves API routes, reachable at the
 * same host:port the app was loaded from (Constants.expoConfig.hostUri).
 * Native + production: needs a deployed server URL supplied at build time via
 * EXPO_PUBLIC_API_BASE_URL (public — it's just a URL, not a secret).
 * Returns null when no reachable base URL can be determined.
 */
function resolveApiBaseUrl(): string | null {
  if (Platform.OS === 'web') return '';

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) return `http://${hostUri}`;

  const publicBase = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (publicBase) return publicBase.replace(/\/$/, '');

  return null;
}

export async function generatePetCharacter(params: {
  photoUri: string;
  petType: PetType;
}): Promise<GenerationResult> {
  const extracted = extractBase64(params.photoUri);
  if (!extracted) {
    return {
      success: false,
      code: 'INVALID_IMAGE',
      message: 'This photo could not be read. Try taking a new one.',
    };
  }

  const baseUrl = resolveApiBaseUrl();
  if (baseUrl === null) {
    return {
      success: false,
      code: 'SERVER_MISCONFIGURED',
      message: 'No generation server is configured for this build.',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/generate-companion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: extracted.base64,
        mimeType: extracted.mimeType,
        petType: params.petType,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        success: false,
        code: 'GENERATION_TIMEOUT',
        message: 'This is taking longer than expected. Please try again.',
      };
    }
    return {
      success: false,
      code: 'NETWORK_FAILURE',
      message: 'Could not reach the server. Check your connection and try again.',
    };
  } finally {
    clearTimeout(timeoutId);
  }

  let json: any;
  try {
    json = await response.json();
  } catch {
    return {
      success: false,
      code: 'GENERATION_FAILURE',
      message: 'The server returned an unexpected response.',
    };
  }

  if (!response.ok || !json?.success) {
    return {
      success: false,
      code: (json?.code as GenerationErrorCode) ?? 'GENERATION_FAILURE',
      message: json?.message ?? 'Something went wrong while creating your companion.',
    };
  }

  return { success: true, imageUri: `data:${json.mimeType};base64,${json.imageBase64}` };
}
