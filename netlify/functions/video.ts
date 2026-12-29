import { generateVideo, mapVideoError } from './videoGen';

type NetlifyEvent = {
  httpMethod: string;
  body: string | null;
};

type NetlifyResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

function jsonResponse(statusCode: number, payload: Record<string, unknown>): NetlifyResponse {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  };
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(503, {
      error: 'Gemini API is not configured. Add GEMINI_API_KEY in Netlify environment variables.',
      code: 'invalid_api_key',
    });
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const result = await generateVideo(apiKey, body);
    return jsonResponse(200, { ...result });
  } catch (error: any) {
    if (error?.code === 'bad_request') {
      return jsonResponse(400, { error: error.message, code: 'bad_request' });
    }
    const mapped = mapVideoError(error);
    return jsonResponse(mapped.status, { error: mapped.message, code: mapped.code });
  }
}
