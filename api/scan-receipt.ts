// Vercel Serverless Function: /api/scan-receipt
// Securely calls Gemini Vision or OpenAI Vision using server-only environment variables.
// NEVER exposes API keys to the browser.

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

const MAX_BASE64_LENGTH = 11_000_000 // ~8 MB binary

const EXTRACTION_PROMPT = `You are a precision financial receipt and payment screenshot OCR extractor for SpendWise (primarily Indian INR receipts, UPI screenshots, grocery/restaurant bills, fuel/travel invoices).
Extract ALL expense transactions visible in the image.
Return ONLY valid JSON matching this exact structure:
{
  "transactions": [
    {
      "title": "short expense title",
      "merchant": "shop, restaurant, payee, or merchant name",
      "amount": 1250.00,
      "currency": "INR",
      "date": "YYYY-MM-DD or null if unreadable",
      "time": "HH:MM or null",
      "category": "one of: Food and dining, Groceries, Transportation, Fuel, Shopping, Entertainment, Education, Healthcare, Bills and utilities, Rent, Travel, Personal care, Subscriptions, Family, Gifts, Other",
      "paymentMethod": "one of: Cash, UPI, Debit card, Credit card, Bank transfer, Wallet, Other, or null if not visible",
      "taxAmount": 0.00 or null,
      "referenceId": "UPI ref / invoice number / UTR or null",
      "notes": "brief helpful context e.g. GST included",
      "items": [{"name": "item name", "quantity": 1, "price": 100.00}],
      "confidence": 0.92,
      "uncertainFields": ["list any field names you are unsure about"]
    }
  ]
}
Rules:
- Never guess or invent numbers. If a field is unreadable, set it to null and include its name in uncertainFields.
- Only set paymentMethod if explicitly visible on the receipt/screenshot.
- If multiple separate transactions appear on a bank/UPI statement screenshot, return multiple objects in "transactions".`

interface ReqLike {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface ResLike {
  status: (code: number) => ResLike
  json: (data: unknown) => void
  setHeader: (name: string, value: string) => void
}

async function verifySupabaseTokenIfConfigured(authHeader: string | undefined): Promise<boolean> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim()
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl || !supabaseAnonKey || !authHeader?.startsWith('Bearer ')) {
    return true // Allow demo/local mode calls if no bearer token was sent
  }
  const token = authHeader.slice(7).trim()
  if (!token) return false
  try {
    const resp = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    })
    return resp.ok
  } catch {
    return false
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
  const authorized = await verifySupabaseTokenIfConfigured(authHeader)
  if (!authorized) {
    return res.status(401).json({ error: 'Invalid or expired session token.' })
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
    imageBase64?: string
    mimeType?: string
  } | null

  const imageBase64 = body?.imageBase64?.trim()
  const mimeType = body?.mimeType?.trim().toLowerCase()

  if (!imageBase64 || !mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({
      error: 'Invalid image payload. Upload a JPEG, PNG, WEBP, or HEIC image.',
    })
  }

  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return res.status(413).json({
      error: 'Image exceeds the 8 MB limit. Please upload a smaller image.',
    })
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  const openaiKey = process.env.OPENAI_API_KEY?.trim()

  if (!geminiKey && !openaiKey) {
    return res.status(503).json({
      errorCode: 'AI_NOT_CONFIGURED',
      error:
        'AI Receipt Scanner is not configured on the server yet. Add GEMINI_API_KEY or OPENAI_API_KEY in Vercel Project Settings → Environment Variables.',
    })
  }

  try {
    if (geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`
      const resp = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: EXTRACTION_PROMPT },
                { inlineData: { mimeType, data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      })

      if (!resp.ok) {
        const errText = await resp.text()
        return res.status(502).json({
          error: `Gemini Vision API error (${resp.status}): ${errText.slice(0, 200)}`,
        })
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text
      if (!rawText) {
        return res.status(502).json({ error: 'Empty response from Gemini Vision.' })
      }
      const parsed = JSON.parse(rawText) as { transactions?: unknown[] }
      return res.status(200).json({
        provider: 'gemini-2.5-flash',
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      })
    }

    // OpenAI Vision fallback
    const openaiResp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: EXTRACTION_PROMPT },
              {
                type: 'image_url',
                image_url: { url: `data:${mimeType};base64,${imageBase64}` },
              },
            ],
          },
        ],
      }),
    })

    if (!openaiResp.ok) {
      const errText = await openaiResp.text()
      return res.status(502).json({
        error: `OpenAI Vision API error (${openaiResp.status}): ${errText.slice(0, 200)}`,
      })
    }

    const openaiData = (await openaiResp.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const rawContent = openaiData.choices?.[0]?.message?.content
    if (!rawContent) {
      return res.status(502).json({ error: 'Empty response from OpenAI Vision.' })
    }
    const parsed = JSON.parse(rawContent) as { transactions?: unknown[] }
    return res.status(200).json({
      provider: 'gpt-4o-mini',
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    })
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Receipt extraction failed.',
    })
  }
}
