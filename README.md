# Hyundai Automotive AI Assistant (RAG)

AI consultant that answers questions about Hyundai cars using ONLY uploaded PDF brochures.

## Architecture
- Next.js (App Router): UI + API routes (`/api/documents/upload`, `/api/chat`)
- Supabase: email/password auth, private `brochures` storage bucket, Postgres tables (`documents`, `document_chunks`) and pgvector similarity search
- Google Gemini API: `gemini-embedding-001` (768-dim embeddings) + `gemini-3.8-flash` (answers)
- Vercel: hosting

## Tech Stack
Next.js, TypeScript, Tailwind CSS, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), `@google/genai`, `pdf-parse`, `react-markdown`, `remark-gfm`, `lucide-react`

## Local Setup
```bash
git clone [https://github.com/Rajdeep32-create/hyundai-ai-assist.git](https://github.com/Rajdeep32-create/hyundai-ai-assist.git)
cd hyundai-ai-assist
npm install
# create .env.local with the 4 keys below, then:
npm run dev
# open http://localhost:3000