import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function proxy(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  
  const pathname = request.nextUrl.pathname;

  // A fresh nonce per request: Next puts it on its own inline scripts, so the CSP needs no 'unsafe-inline' for scripts
  const nonce = btoa(crypto.randomUUID());
  const isProd = process.env.NODE_ENV === 'production';
  const cspHeader = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isProd ? '' : " 'unsafe-eval'"};
    style-src 'self' 'nonce-${nonce}';
    style-src-attr 'unsafe-inline';
    img-src 'self' blob: data: https://*.supabase.co https://*.tile.openstreetmap.org https://unpkg.com https://images.unsplash.com https://via.placeholder.com https://cdnjs.cloudflare.com;
    font-src 'self' data:;
    object-src 'none';
    worker-src 'self';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
    connect-src 'self' https://*.supabase.co wss://*.supabase.co https://nominatim.openstreetmap.org;
    ${isProd ? 'upgrade-insecure-requests;' : ''}
  `.replace(/\s{2,}/g, ' ').trim();
  // style-src-attr: React style={} attributes (progress bars, map markers, charts) cannot carry a nonce

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);

  // Double-submit CSRF token for /login form (defense-in-depth alongside Next.js Server Action Origin checks)
  const existingCsrf = request.cookies.get('csrf_token')?.value;
  const csrfToken = existingCsrf || crypto.randomUUID().replace(/-/g, '');
  if (pathname.startsWith('/login')) {
    requestHeaders.set('x-csrf-token', csrfToken);
  }

  let response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { secure: isProd, sameSite: 'lax' },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          requestHeaders.set('cookie', request.headers.get('cookie') ?? '')
          response = NextResponse.next({
            request: { headers: requestHeaders },
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Static assets, images, and public routes skip auth checks
  const isStaticOrPublic = 
    pathname.startsWith('/_next') || 
    pathname.startsWith('/favicon.ico') || 
    pathname.startsWith('/api') || 
    pathname.startsWith('/assets') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/portfolio') ||
    // Public on purpose: the Privacy notice and Terms (Google Play links to them) and the app download page
    ['/privacy', '/terms', '/download'].includes(pathname) ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.jpeg') ||
    pathname.endsWith('.webp') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.ico') ||
    pathname.endsWith('.webmanifest') ||
    pathname.endsWith('.woff') ||
    pathname.endsWith('.woff2');

  if (isStaticOrPublic) {
    // static asset bypass: skip auth checks
  } else if (!user && !pathname.startsWith('/login')) {
    // Redirect unauthenticated users to login
    const loginUrl = new URL('/login', request.url);
    response = NextResponse.redirect(loginUrl);
  } else if (user) {
    // Handle authenticated routing logic
    const defaultRoute: string = user.user_metadata?.default_dashboard_route || '/login';
    const section = pathname.split('/')[1];
    const isRoleSection = ['ceo', 'hr', 'coordinator', 'technician'].includes(section);
    // Each role stays inside its own dashboard (/ceo, /hr, /coordinator, /technician).
    const isOtherRolesSection = isRoleSection && `/${section}` !== defaultRoute;

    if (pathname === '/' || (pathname.startsWith('/login') && defaultRoute !== '/login') || isOtherRolesSection) {
      const url = request.nextUrl.clone();
      url.pathname = defaultRoute;
      response = NextResponse.redirect(url);
    }
  }

  // Set security and anti-clickjacking headers on ALL responses
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Server', 'Webserver');
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  response.headers.set('Content-Security-Policy', cspHeader);
  if (pathname.startsWith('/login') && !existingCsrf) {
    response.cookies.set('csrf_token', csrfToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
  }

  // Handle CORS for API routes
  if (request.nextUrl.pathname.startsWith('/api/') && origin) {
    const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');
    const isSameOrigin = host ? origin.includes(host) : false;

    if (isSameOrigin || isLocalhost) {
      response.headers.set('Access-Control-Allow-Origin', origin);
      response.headers.set('Access-Control-Allow-Credentials', 'true');
      response.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    } else {
      response.headers.set('Access-Control-Allow-Origin', 'null');
    }
  }
  
  return response;
}

export const config = {
  matcher: '/:path*',
};
