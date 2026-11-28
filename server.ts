import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface GroundingSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: Array<{
    text: string;
    uri?: string;
    author?: string;
  }>;
}

function extractGroundingSources(response: unknown): {
  sources: GroundingSource[];
  widgetContextToken?: string;
} {
  const resObj = response as {
    candidates?: Array<{
      groundingMetadata?: {
        googleMapsWidgetContextToken?: string;
        groundingChunks?: Array<{
          maps?: {
            uri?: string;
            title?: string;
            placeId?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                reviewId?: string;
                googleMapsUri?: string;
                title?: string;
              }>;
            };
          };
        }>;
      };
    }>;
  };

  const metadata = resObj?.candidates?.[0]?.groundingMetadata;
  const chunks = metadata?.groundingChunks ?? [];
  const sources: GroundingSource[] = [];
  const seenUris: Record<string, boolean> = {};

  for (const chunk of chunks) {
    if (!chunk.maps?.uri) continue;
    const uri = chunk.maps.uri;
    if (seenUris[uri]) continue;
    seenUris[uri] = true;

    const snippets =
      chunk.maps.placeAnswerSources?.reviewSnippets?.map((s) => ({
        text: s.title || 'Google Maps Review',
        uri: s.googleMapsUri,
      })) ?? [];

    sources.push({
      title: chunk.maps.title || 'Google Maps Place',
      uri,
      placeId: chunk.maps.placeId,
      reviewSnippets: snippets.length > 0 ? snippets : undefined,
    });
  }

  return {
    sources,
    widgetContextToken: metadata?.googleMapsWidgetContextToken,
  };
}

function resolvePublicMapsKey(): string {
  const candidate =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.MAPS_API_KEY ||
    '';
  if (!candidate || candidate === 'MY_GOOGLE_MAPS_API_KEY') {
    return '';
  }
  return candidate;
}

function injectMapsKeyIntoHtml(html: string): string {
  const key = resolvePublicMapsKey();
  const scriptTag = `<script>window.__GMP_API_KEY__=${JSON.stringify(key)};</script>`;
  if (html.includes('</head>')) {
    return html.replace('</head>', `${scriptTag}</head>`);
  }
  return `${scriptTag}${html}`;
}

app.get('/api/maps-config', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ apiKey: resolvePublicMapsKey() });
});

app.post('/api/grounding/verify-club', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
    return;
  }

  const lat = typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : 26.279;
  const lng = typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : 50.208;
  const language = req.body?.language === 'ar' ? 'Arabic' : 'English';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Look up "World Striker TKD Academy" and "Talent Ville" in Al Khobar, Saudi Arabia on Google Maps. Provide an accurate, concise verification summary in ${language} covering:
1. Exact verified place listing(s) found on Google Maps (World Striker TKD Academy and Talent Ville Al Khobar).
2. Street/district context, nearby major roads in Al Khobar, and practical visitor arrival & parking context.
3. Any available rating, hours, or nearby landmarks around Talent Ville.`,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: lat,
              longitude: lng,
            },
          },
        },
      },
    });

    const { sources, widgetContextToken } = extractGroundingSources(response);
    res.json({
      text: response.text ?? '',
      sources,
      widgetContextToken,
    });
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
    const message = errorObj?.message || 'Failed to query Google Maps grounding.';
    res.status(status).json({ error: message });
  }
});

app.post('/api/grounding/ask', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
    return;
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 500) {
    res.status(400).json({ error: 'Please enter a valid question (1–500 characters).' });
    return;
  }

  const lat = typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : 26.279;
  const lng = typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : 50.208;
  const placeName =
    typeof req.body?.placeName === 'string' && req.body.placeName.trim()
      ? req.body.placeName.trim()
      : 'World Striker TKD Academy at Talent Ville, Al Khobar, Saudi Arabia';
  const language = req.body?.language === 'ar' ? 'Arabic' : 'English';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Context: The user is viewing the map for ${placeName} (coordinates: ${lat}, ${lng}) in Al Khobar, Eastern Province, Saudi Arabia.
User question: ${question}

Answer in ${language} using live Google Maps data. Be concise, accurate, and cite specific nearby streets, landmarks, or places returned by Google Maps.`,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: lat,
              longitude: lng,
            },
          },
        },
      },
    });

    const { sources, widgetContextToken } = extractGroundingSources(response);
    res.json({
      text: response.text ?? '',
      sources,
      widgetContextToken,
    });
  } catch (err: unknown) {
    const errorObj = err as { status?: number; message?: string };
    const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
    const message = errorObj?.message || 'Failed to query Google Maps grounding.';
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req: Request, res: Response, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const html = injectMapsKeyIntoHtml(transformed);
        res.status(200).set({ 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        const html = injectMapsKeyIntoHtml(fs.readFileSync(indexFile, 'utf-8'));
        res.status(200).set({ 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }).send(html);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
