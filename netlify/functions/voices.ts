import {
  createClonedVoice,
  deleteClonedVoice,
  isCustomVoiceId,
  mapVoiceCloneError,
} from './voiceClone';

type NetlifyEvent = {
  httpMethod: string;
  body: string | null;
  path?: string;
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
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(503, {
      error:
        'Gemini API is not configured. Add GEMINI_API_KEY (from a Paid Tier 1 or higher project — voice cloning does not work on the free tier) in the server environment variables.',
    });
  }

  try {
    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body || '{}');
      const created = await createClonedVoice(apiKey, {
        name: body.name,
        sourceAudioBase64: body.sourceAudioBase64,
        consentAudioBase64: body.consentAudioBase64,
      });
      return jsonResponse(201, created);
    }

    if (event.httpMethod === 'DELETE') {
      // ID may arrive in the path (/api/voices/voice_...) or in the JSON body.
      const pathId = (event.path || '').split('/').filter(Boolean).pop() || '';
      let bodyId = '';
      try {
        bodyId = JSON.parse(event.body || '{}').id || '';
      } catch {
        bodyId = '';
      }
      const id = isCustomVoiceId(pathId) ? pathId : bodyId;
      if (!isCustomVoiceId(id)) {
        return jsonResponse(400, { error: 'Invalid voice ID.' });
      }
      await deleteClonedVoice(apiKey, id);
      return jsonResponse(200, { deleted: true, id });
    }

    return jsonResponse(405, { error: 'Method not allowed.' });
  } catch (error: any) {
    const action = event.httpMethod === 'DELETE' ? 'delete' : 'create';
    if (error?.status === 400 && error?.message) {
      return jsonResponse(400, { error: error.message });
    }
    const mapped = mapVoiceCloneError(error, action);
    console.error('Voice cloning error:', mapped.status, mapped.message);
    return jsonResponse(mapped.status, { error: mapped.message, code: mapped.code });
  }
}
