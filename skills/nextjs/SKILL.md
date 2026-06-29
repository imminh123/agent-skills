---
name: nextjs
description: Next.js App Router patterns — use when building or reviewing Next.js applications. Covers server vs client components, data fetching, caching, server actions, routing, and performance patterns.
---

# Next.js App Router

## Server vs Client components

**Default to Server Components.** Only add `"use client"` when you need:
- Event handlers (`onClick`, `onChange`)
- Browser APIs (`window`, `localStorage`)
- React state or lifecycle (`useState`, `useEffect`)
- Context providers

```tsx
// app/dashboard/page.tsx — Server Component (no directive needed)
export default async function DashboardPage() {
  const data = await fetchData()  // direct async/await, no useEffect
  return <Dashboard data={data} />
}

// components/counter.tsx — must be client
"use client"
import { useState } from "react"

export function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(c => c + 1)}>{count}</button>
}
```

**Push `"use client"` to leaf nodes.** A Server Component can import a Client Component; the reverse requires `children` prop pattern:

```tsx
// Wrap client providers around server children
"use client"
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={...}>{children}</ThemeContext.Provider>
}
```

## Data fetching

```tsx
// Fetch in Server Components — runs on the server, no API route needed
async function UserProfile({ id }: { id: string }) {
  const user = await db.user.findUnique({ where: { id } })
  if (!user) notFound()
  return <div>{user.name}</div>
}

// Parallel fetching — don't await sequentially
const [user, posts] = await Promise.all([
  fetchUser(id),
  fetchPosts(id),
])

// Streaming with Suspense
export default function Page() {
  return (
    <Suspense fallback={<Skeleton />}>
      <SlowComponent />
    </Suspense>
  )
}
```

## Caching

```tsx
// fetch() is extended — cache by default
const data = await fetch("https://api.example.com/data")           // cached
const data = await fetch("...", { cache: "no-store" })              // always fresh
const data = await fetch("...", { next: { revalidate: 3600 } })     // ISR every hour
const data = await fetch("...", { next: { tags: ["products"] } })   // tag-based revalidation

// Revalidate by tag from Server Action or Route Handler
import { revalidateTag } from "next/cache"
revalidateTag("products")

// unstable_cache for non-fetch data sources (DB queries)
import { unstable_cache } from "next/cache"
const getCachedUser = unstable_cache(
  async (id: string) => db.user.findUnique({ where: { id } }),
  ["user"],
  { tags: ["users"], revalidate: 300 }
)
```

## Server Actions

```tsx
// app/actions.ts
"use server"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

export async function createPost(formData: FormData) {
  const title = formData.get("title") as string
  // validate input
  if (!title) throw new Error("Title is required")
  
  await db.post.create({ data: { title } })
  revalidatePath("/posts")
  redirect("/posts")
}

// Use in a form (no JS required for basic submit)
export default function NewPostForm() {
  return (
    <form action={createPost}>
      <input name="title" />
      <button type="submit">Create</button>
    </form>
  )
}
```

## Route structure

```
app/
├── layout.tsx                    # Root layout (always rendered)
├── page.tsx                      # /
├── loading.tsx                   # Suspense boundary for page
├── error.tsx                     # Error boundary for segment ("use client")
├── not-found.tsx                 # 404 for segment
├── (marketing)/                  # Route group — no URL segment
│   ├── about/page.tsx            # /about
│   └── pricing/page.tsx          # /pricing
├── dashboard/
│   ├── layout.tsx                # Nested layout
│   ├── page.tsx                  # /dashboard
│   └── [id]/
│       └── page.tsx              # /dashboard/[id]
└── api/
    └── webhook/route.ts          # API route handler
```

## Route handlers

```ts
// app/api/users/route.ts
import { NextRequest } from "next/server"

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const id = searchParams.get("id")
  
  const user = await db.user.findUnique({ where: { id } })
  if (!user) return Response.json({ error: "Not found" }, { status: 404 })
  
  return Response.json(user)
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  const user = await db.user.create({ data: body })
  return Response.json(user, { status: 201 })
}
```

## Middleware

```ts
// middleware.ts (root of project)
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  const token = request.cookies.get("session")?.value
  
  if (!token && request.nextUrl.pathname.startsWith("/dashboard")) {
    return NextResponse.redirect(new URL("/login", request.url))
  }
  
  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
}
```

## Image optimization

```tsx
import Image from "next/image"

// Always provide width/height for static images
<Image src="/hero.jpg" alt="Hero" width={1200} height={600} priority />

// For dynamic sizes use fill with a sized parent
<div className="relative h-64 w-full">
  <Image src={url} alt={alt} fill className="object-cover" />
</div>
```

## Common mistakes

- Importing a Server Component inside a Client Component — use `children` or slot pattern instead
- Calling `cookies()`, `headers()`, or `searchParams` in a cached context — these are dynamic and opt out of caching
- Using `useRouter().push()` instead of `redirect()` in Server Actions
- Missing `generateStaticParams` for dynamic routes that should be statically generated
- Using `<a>` instead of `<Link>` — misses client-side navigation and prefetching
