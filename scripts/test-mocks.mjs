// Loader hooks (thread terpisah): mock next/* dan resolusi import tanpa ekstensi ke .ts.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  // Alias TypeScript "@/..." → src/...
  if (specifier.startsWith("@/")) {
    const base = new URL("../src/" + specifier.slice(2), import.meta.url);
    for (const cand of [base, new URL(base.href + ".ts"), new URL(base.href + ".tsx")]) {
      if (existsSync(fileURLToPath(cand))) return { url: cand.href, shortCircuit: true };
    }
  }
  if (specifier === "next/headers" || specifier === "next/cache" || specifier === "next/navigation" || specifier === "next/server") {
    return { url: "mock:" + specifier, shortCircuit: true };
  }
  if (specifier === "server-only") {
    return { url: "mock:server-only", shortCircuit: true };
  }
  // Resolusi relatif tanpa ekstensi → coba .ts / .tsx
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
    try {
      const r = await nextResolve(specifier, context);
      return r;
    } catch {
      for (const ext of [".ts", ".tsx"]) {
        try {
          return await nextResolve(specifier + ext, context);
        } catch {}
      }
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url === "mock:server-only") {
    return { format: "module", shortCircuit: true, source: "export default {};" };
  }
  if (url === "mock:next/server") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        export class NextRequest {
          constructor(input, init = {}) {
            const url = typeof input === 'string' ? input : input.url;
            this.nextUrl = new URL(url);
            this.headers = new Headers(init.headers);
            this.method = init.method || 'GET';
            this.cookies = {
              get: (name) => {
                const value = (this.headers.get('cookie') || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
                return value === undefined ? undefined : { name, value: decodeURIComponent(value) };
              },
            };
          }
        }
        export class NextResponse extends Response {
          constructor(body, init = {}) {
            super(body, init);
            const cookies = new Map();
            this.cookies = {
              set: (name, value, options = {}) => cookies.set(name, { name, value, ...options }),
              get: (name) => cookies.get(name),
            };
          }
          static json(value, init = {}) {
            const headers = new Headers(init.headers);
            if (!headers.has('content-type')) headers.set('content-type', 'application/json');
            return new NextResponse(JSON.stringify(value), { ...init, headers });
          }
        }
      `,
    };
  }
  if (url === "mock:next/headers") {
    return {
      format: "module",
      shortCircuit: true,
      source: `
        const jar = globalThis.__cookieJar;
        export async function cookies() {
          return {
            get: (name) => jar.has(name) ? { name, value: jar.get(name) } : undefined,
            set: (name, value) => { jar.set(name, typeof value === 'string' ? value : value.value); },
            delete: (name) => { jar.delete(name); },
            has: (name) => jar.has(name),
          };
        }
        export async function headers() {
          return globalThis.__requestHeaders || new Headers();
        }
      `,
    };
  }
  if (url === "mock:next/cache") {
    return {
      format: "module",
      shortCircuit: true,
      source: `export function revalidatePath(p) { globalThis.__revalidated.push(p); }
               export function revalidateTag(t) { globalThis.__revalidated.push(t); }`,
    };
  }
  if (url === "mock:next/navigation") {
    return {
      format: "module",
      shortCircuit: true,
      source: `export function redirect(url) { globalThis.__redirects.push(url); const e = new Error('NEXT_REDIRECT'); e.digest = 'NEXT_REDIRECT;' + url; throw e; }
               export function notFound() { const e = new Error('NEXT_NOT_FOUND'); e.digest = 'NEXT_NOT_FOUND'; throw e; }`,
    };
  }
  return nextLoad(url, context);
}
