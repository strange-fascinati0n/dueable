---
paths:
  - "src/**"
  - "*.config.*"
  - "next.config.ts"
  - "package.json"
---

# Stack rules

Docs first: check the installed version's docs (`node_modules/next/dist/docs/`, next-devtools
`nextjs_docs`, library docs in `node_modules/<pkg>`), not memory.

## Traps hit (add every new one here)

- Next.js 16 uses `src/proxy.ts` (export `proxy`), not `middleware.ts`. Proxy does optimistic redirects only.
- Next.js 16.4 `create-next-app` enables `cacheComponents` + `partialPrefetching`. We turned both off:
  every page is signed-in, per-user data, so pages render per request. Don't use `"use cache"`.
- Tailwind v4 is configured in CSS (`@import "tailwindcss"`, `@theme`), no `tailwind.config.js`. Here it
  runs through the `@tailwindcss/turbopack` loader in `next.config.ts` (no PostCSS config).
- `LayoutProps`/`PageProps` globals come from `next typegen`; `pnpm typecheck` runs it first.
- shadcn here uses the Radix base (`radix-ui` package) and the `cn` package from shadcn (not clsx +
  tailwind-merge). Components in `src/components/ui/` are generated: re-add with the CLI, don't hand-edit
  unless needed.
- pnpm 12 blocks dependency build scripts; allow them in `pnpm-workspace.yaml` (`allowBuilds`).
- Zod 4: `z.email()`, `z.url()`, `z.uuid()` are top-level; `.error.issues` not `.errors`.
- shadcn button/input were made taller on touch screens (`pointer-coarse:h-11`) for 44 px targets; re-apply after re-adding them with the CLI.
- `pg` warns about `sslmode=require` semantics changing; harmless with Neon URLs (TLS still on).
- Node 24 `process.loadEnvFile` loads `.env.local` in scripts (`scripts/load-env.ts`); `@next/env` is not a direct dependency.
