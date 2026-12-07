import { NextResponse, type NextRequest } from 'next/server'
import { clientAddress, createRateLimiter } from '@/lib/games/community-words/rateLimit'
import { getElevenLabsVoice } from '@/lib/games/timeless-minds/elevenlabs-voices'
import {
  MAX_THINKER_ID_LENGTH,
  MAX_TTS_TEXT_LENGTH,
  TTS_DAILY_CHARACTER_BUDGET,
  TTS_PER_CLIENT,
  createDailyBudget,
} from '@/lib/games/timeless-minds/tts-guard'

const ELEVENLABS_API_URL = 'https://api.elevenlabs.io/v1'

const isLimited = createRateLimiter(TTS_PER_CLIENT)
const spendCharacters = createDailyBudget(TTS_DAILY_CHARACTER_BUDGET)

/**
 * POST /api/timeless-minds/tts
 *
 * Converts text to speech using ElevenLabs API.
 * Returns PCM16 audio data at 16kHz (required by Simli).
 *
 * Falls back to a simple response if ElevenLabs is unavailable. Every
 * refusal carries `fallback: true`, which the page answers with the
 * browser's own voice.
 */
export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json().catch(() => null)
    const { text: rawText, thinkerId } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const text = typeof rawText === 'string' ? rawText.trim() : ''

    if (!text || typeof thinkerId !== 'string' || !thinkerId || thinkerId.length > MAX_THINKER_ID_LENGTH) {
      return NextResponse.json(
        { error: 'Missing text or thinkerId', fallback: true },
        { status: 400 }
      )
    }

    if (text.length > MAX_TTS_TEXT_LENGTH) {
      return NextResponse.json(
        { error: 'Text too long', fallback: true },
        { status: 413 }
      )
    }

    if (isLimited(clientAddress(request))) {
      return NextResponse.json(
        { error: 'Too many requests', fallback: true },
        { status: 429, headers: { 'Retry-After': String(TTS_PER_CLIENT.windowMs / 1000) } }
      )
    }

    const apiKey = process.env.ELEVENLABS_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'ElevenLabs API key not configured', fallback: true },
        { status: 503 }
      )
    }

    if (!spendCharacters(text.length)) {
      console.error('TTS daily character budget reached')
      return NextResponse.json(
        { error: 'Voice unavailable for now', fallback: true },
        { status: 503 }
      )
    }

    const voiceConfig = getElevenLabsVoice(thinkerId)

    // Call ElevenLabs TTS API
    // Use PCM 16kHz format for Simli compatibility
    const response = await fetch(
      `${ELEVENLABS_API_URL}/text-to-speech/${voiceConfig.voiceId}?output_format=pcm_16000`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_turbo_v2',
          voice_settings: {
            stability: voiceConfig.stability,
            similarity_boost: voiceConfig.similarityBoost,
            style: voiceConfig.style,
            speed: voiceConfig.speed,
            use_speaker_boost: true,
          },
        }),
      }
    )

    if (!response.ok) {
      const errorBody = await response.text()
      console.error('ElevenLabs API error:', response.status, errorBody)

      if (response.status === 401) {
        return NextResponse.json(
          { error: 'Invalid ElevenLabs API key', fallback: true },
          { status: 503 }
        )
      }

      if (response.status === 429) {
        return NextResponse.json(
          { error: 'ElevenLabs rate limit exceeded', fallback: true },
          { status: 503 }
        )
      }

      return NextResponse.json(
        { error: 'ElevenLabs TTS failed', fallback: true },
        { status: 503 }
      )
    }

    // Return raw PCM audio as binary
    const audioBuffer = await response.arrayBuffer()

    return new Response(audioBuffer, {
      headers: {
        'Content-Type': 'audio/pcm',
        'X-Audio-Format': 'pcm_16000',
        'X-Sample-Rate': '16000',
        'X-Voice-Id': voiceConfig.voiceId,
        'X-Voice-Name': voiceConfig.voiceName,
      },
    })
  } catch (error) {
    console.error('TTS route error:', error)
    return NextResponse.json(
      { error: 'Internal server error', fallback: true },
      { status: 500 }
    )
  }
}
