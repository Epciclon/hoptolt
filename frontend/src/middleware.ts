import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const PUBLIC_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/terms',
  '/privacy',
];

const GUEST_ONLY_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
];

const AUTHENTICATED_ONLY_PATHS = ['/active-session'];

function isRecoverySession(accessToken?: string): boolean {
  if (!accessToken) return false
  try {
    const parts = accessToken.split('.')
    if (parts.length < 2) return false
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64))
    return (
      Array.isArray(payload.amr) &&
      payload.amr.some((item: { method?: string }) => item.method === 'recovery')
    )
  } catch {
    return false
  }
}

function buildResetRedirect(request: NextRequest, searchParams: URLSearchParams): NextResponse {
  const resetUrl = new URL('/reset-password', request.url);
  searchParams.forEach((val, key) => {
    resetUrl.searchParams.set(key, val);
  });
  return NextResponse.redirect(resetUrl);
}

function checkRecoveryParamRedirect(request: NextRequest, pathname: string): NextResponse | null {
  const searchParams = request.nextUrl.searchParams;
  const typeParam = searchParams.get('type');

  if (pathname.startsWith('/verify-email') && searchParams.toString().length > 0) {
    if (typeParam === 'recovery') {
      return buildResetRedirect(request, searchParams);
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (typeParam === 'signup' || typeParam === 'email') {
    return null;
  }

  const isRecoveryParam =
    typeParam === 'recovery' ||
    searchParams.has('token_hash') ||
    searchParams.has('code');

  if (isRecoveryParam && !pathname.startsWith('/reset-password')) {
    return buildResetRedirect(request, searchParams);
  }
  return null;
}

function checkUserAccessRedirect(user: any, pathname: string, isGuestOnly: boolean, isPublic: boolean, request: NextRequest): NextResponse | null {
  if (user && pathname === '/') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  if (user && isGuestOnly) {
    return NextResponse.redirect(new URL('/active-session', request.url));
  }
  if (!user && !isPublic) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const recoveryRedirect = checkRecoveryParamRedirect(request, pathname);
  if (recoveryRedirect) return recoveryRedirect;

  const isExplicitAuthenticatedOnly = AUTHENTICATED_ONLY_PATHS.some((p) => pathname.startsWith(p));
  const isPublic = !isExplicitAuthenticatedOnly && PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  const isRecoveryLink = pathname.startsWith('/reset-password') && (
    request.nextUrl.searchParams.has('code') ||
    request.nextUrl.searchParams.has('token_hash')
  );
  const isGuestOnly = GUEST_ONLY_PATHS.some((p) => pathname.startsWith(p)) && !isRecoveryLink;

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const isE2EAllowed =
    process.env.NODE_ENV !== 'production' ||
    process.env.E2E_BYPASS_ENABLED === 'true' ||
    process.env.NEXT_PUBLIC_E2E_BYPASS === 'true';

  if (isE2EAllowed && request.cookies.get('e2e_bypass')?.value === 'true') {
    return response;
  }

  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;

  if (session?.access_token && isRecoverySession(session.access_token) && !pathname.startsWith('/reset-password')) {
    return NextResponse.redirect(new URL('/reset-password', request.url));
  }

  const accessRedirect = checkUserAccessRedirect(user, pathname, isGuestOnly, isPublic, request);
  if (accessRedirect) return accessRedirect;

  if (!isPublic || pathname.startsWith('/verify-email')) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    response.headers.set('Surrogate-Control', 'no-store');
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest|robots.txt|sitemap.xml|api/).*)',
  ],
}
