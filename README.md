## Advanced Akinator (React + Express + MongoDB)

### What’s included
- **React frontend** (`akinator-web/`): Yes/No/Maybe/Don’t know buttons, progress bar, animated-ish UI, ranked guesses with confidence + image.
- **Express API** (`server/`): entropy / information-gain question selection + Bayesian probability updates, learning endpoint.
- **MongoDB**: characters/questions/sessions stored via Mongoose.
- **Seed dataset**: 30+ famous people/characters with attributes.
- **Wikipedia integration**: backend fetches and caches **thumbnail + short extract** for top guesses (and when learning).
- **Embeddings rerank (optional)**: vector similarity reranking (posterior × similarity) to match “similar” characters even with sparse/unknown answers.
- **Bonus LLM (optional)**: uses `OPENAI_API_KEY` to propose new questions + infer missing attributes when learning.

### Prereqs
- Node.js + npm
- MongoDB running locally

### 1) Backend setup
```bash
cd server
copy .env.example .env
```

Edit `server/.env` if needed (MongoDB URI, client origin).
Optional flags:
- `EMBEDDINGS_ENABLED=true|false` (defaults to true)
- `OPENAI_API_KEY=...` (optional)

Seed the DB:
```bash
cd server
npm run seed
```

Run the API:
```bash
cd server
npm run dev
```

API runs on `http://localhost:4000`.

### 2) Frontend setup
```bash
cd akinator-web
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

The Vite dev server proxies `/api/*` to the backend.

### API endpoints
- `GET /question?sessionId=...` → best next question (creates session if missing)
- `POST /answer` → updates session posterior + returns ranked guesses
- `GET /guess?sessionId=...` → current best guess + top list
- `POST /learn` → saves new character using session answers (+ optional LLM inference)
- `GET /wiki?title=...` → fetch Wikipedia summary (thumbnail/extract/pageUrl)

