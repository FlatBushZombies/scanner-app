// Server-only route (Expo Router "+api" convention — never bundled into the
// client). This is the sole place the Gemini API key is read/used.
//
// Client contract:
//   POST /api/generate-companion
//   body: { imageBase64: string; mimeType: string; petType: 'cat' | 'dog' | 'other' }
//   200 -> { success: true; imageBase64: string; mimeType: string }
//   4xx/5xx -> { success: false; code: GenerationErrorCode; message: string }

const GEMINI_MODEL = 'gemini-2.5-flash-image';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// Generous but bounded — protects the endpoint from oversized payloads while
// comfortably fitting a compressed ~900px-wide JPEG (client already resizes
// via expo-image-manipulator before this ever gets called).
const MAX_BASE64_LENGTH = 9_000_000; // ~6.5MB decoded
const GENERATION_TIMEOUT_MS = 45_000;

type GenerationErrorCode =
  | 'INVALID_IMAGE'
  | 'GENERATION_FAILURE'
  | 'GENERATION_TIMEOUT'
  | 'NETWORK_FAILURE'
  | 'SERVER_MISCONFIGURED';

function errorResponse(status: number, code: GenerationErrorCode, message: string) {
  return Response.json({ success: false, code, message }, { status });
}

function buildPrompt(petType: string): string {
  const species = petType === 'cat' ? 'cat' : petType === 'dog' ? 'dog' : 'pet';
  return (
    `Transform the ${species} in this photo into a charming hand-illustrated companion character ` +
    'while preserving the exact visual identity of the animal. Keep the same species, coat colors, ' +
    'markings, facial characteristics, ear shape, tail shape, and any distinctive features exactly as ' +
    'shown in the photo — this must clearly be recognizable as this specific animal, not a generic or ' +
    'different one. Render it as a sophisticated tactile editorial illustration: subtle hand-drawn ' +
    'imperfections, soft paper texture, a restrained warm color palette, and a clean readable silhouette. ' +
    'Pose the pet centered, sitting or standing naturally, on a plain soft off-white background with ' +
    'generous empty margin around it — no scene, no props, no text, no watermark. It should read as an ' +
    'isolated character illustration ready to be composited elsewhere, not a full scene. The result should ' +
    'feel like this exact real pet translated into a premium illustrated world, not a different animal.'
  );
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return errorResponse(
      500,
      'SERVER_MISCONFIGURED',
      'GEMINI_API_KEY is not configured on the server. Add it to your environment and restart the server.',
    );
  }

  let body: { imageBase64?: string; mimeType?: string; petType?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'INVALID_IMAGE', 'Request body was not valid JSON.');
  }

  const { imageBase64, mimeType, petType } = body;

  if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length === 0) {
    return errorResponse(400, 'INVALID_IMAGE', 'No image data was provided.');
  }
  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return errorResponse(400, 'INVALID_IMAGE', 'The photo is too large. Try a different photo.');
  }
  if (!mimeType || !/^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)) {
    return errorResponse(400, 'INVALID_IMAGE', 'Unsupported image format.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GENERATION_TIMEOUT_MS);

  try {
    const geminiResponse = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: buildPrompt(petType ?? 'pet') },
              { inline_data: { mime_type: mimeType, data: imageBase64 } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text().catch(() => '');
      console.error('[generate-companion] Gemini API error', geminiResponse.status, errorText.slice(0, 500));
      return errorResponse(
        502,
        'GENERATION_FAILURE',
        'The image generation service returned an error. Please try again.',
      );
    }

    const data = await geminiResponse.json();
    const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((part) => part?.inlineData?.data || part?.inline_data?.data);

    if (!imagePart) {
      const textPart = parts.find((part) => typeof part?.text === 'string');
      console.error('[generate-companion] No image in Gemini response', textPart?.text?.slice(0, 300));
      return errorResponse(
        502,
        'GENERATION_FAILURE',
        'The generator did not return an image. Try a clearer, well-lit photo.',
      );
    }

    const inline = imagePart.inlineData ?? imagePart.inline_data;
    return Response.json({
      success: true,
      imageBase64: inline.data,
      mimeType: inline.mimeType ?? inline.mime_type ?? 'image/png',
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return errorResponse(504, 'GENERATION_TIMEOUT', 'Generation took too long. Please try again.');
    }
    console.error('[generate-companion] Unexpected failure', error);
    return errorResponse(502, 'NETWORK_FAILURE', 'Could not reach the image generation service.');
  } finally {
    clearTimeout(timeout);
  }
}
