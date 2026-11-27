// Reads the result of a sign-in link. After the link in the email is opened,
// Supabase redirects back to the app with the session tokens (or an error)
// in the URL's #fragment, e.g.
//   foodtracker://sign-in#access_token=...&refresh_token=...&type=magiclink
//   foodtracker://sign-in#error=access_denied&error_code=otp_expired&error_description=...

export type AuthLinkResult =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string };

/** The tokens or error carried by a sign-in redirect URL, or null for any other URL. */
export function parseAuthLink(url: string): AuthLinkResult | null {
  const params = readParams(url);

  const error = params.get('error_description') ?? params.get('error');
  if (error) {
    const message =
      params.get('error_code') === 'otp_expired'
        ? 'This sign-in link has expired or was already used. Send a new one.'
        : error;
    return { kind: 'error', message };
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) {
    return { kind: 'session', accessToken, refreshToken };
  }
  return null;
}

/** Query and fragment parameters together (fragment wins on clashes). */
function readParams(url: string): Map<string, string> {
  const hashIndex = url.indexOf('#');
  const beforeHash = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const queryIndex = beforeHash.indexOf('?');
  const query = queryIndex === -1 ? '' : beforeHash.slice(queryIndex + 1);
  const fragment = hashIndex === -1 ? '' : url.slice(hashIndex + 1);

  const params = new Map<string, string>();
  for (const pair of `${query}&${fragment}`.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const key = decode(eq === -1 ? pair : pair.slice(0, eq));
    const value = decode(eq === -1 ? '' : pair.slice(eq + 1));
    params.set(key, value);
  }
  return params;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}
