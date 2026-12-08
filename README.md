# Letspeak

Letspeak is a pnpm + Turborepo monorepo with a Next.js web app and a FastAPI backend.

## Requirements

- Node.js 20.9 or newer
- pnpm 10
- Python 3.12 or newer
- [uv](https://docs.astral.sh/uv/)

## Setup

```bash
corepack enable
pnpm install
cd apps/api
uv sync
cd ../..
```

## Development

Run both apps from the repository root:

```bash
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:8000
- API docs: http://localhost:8000/docs

Or run either app individually:

```bash
pnpm --filter @letspeak/web dev
pnpm --filter @letspeak/api dev
```

## Checks

```bash
pnpm build
pnpm lint
pnpm typecheck
```

The API's Python dependencies are managed by uv in `apps/api/pyproject.toml`.
