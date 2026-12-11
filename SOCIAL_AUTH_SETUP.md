# Google and GitHub sign-in setup

PhishGuard AI supports OAuth sign-in through Google and GitHub. These credentials are separate from the Gmail mailbox integration.

## 1. Google OAuth client

1. Open https://console.cloud.google.com/apis/credentials.
2. Select or create a Google Cloud project.
3. Configure the OAuth consent screen with the app name, support email, authorized domains, and privacy policy.
4. Create an OAuth client ID of type **Web application**.
5. Add the exact backend callback URL to **Authorized redirect URIs**:
   - Local: `http://localhost:8000/api/auth/oauth/google/callback`
   - Production: `https://YOUR_API_HOST/api/auth/oauth/google/callback`
6. Copy the client ID and client secret into the backend environment.

The application requests only the OpenID Connect `openid email profile` scopes.

## 2. GitHub OAuth app

1. Open https://github.com/settings/developers.
2. Select **OAuth Apps**, then **New OAuth App**.
3. Set the homepage URL to your frontend URL.
4. Set the authorization callback URL:
   - Local: `http://localhost:8000/api/auth/oauth/github/callback`
   - Production: `https://YOUR_API_HOST/api/auth/oauth/github/callback`
5. Generate a client secret and store it only in the backend environment.

The application requests `read:user user:email`. It uses only a verified email returned by GitHub.

## 3. Backend environment variables

Set these in the backend host's secret/environment settings (not in frontend `VITE_` variables):

```dotenv
GOOGLE_OAUTH_CLIENT_ID=your-google-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-google-client-secret
GOOGLE_OAUTH_REDIRECT_URI=https://YOUR_API_HOST/api/auth/oauth/google/callback

GITHUB_OAUTH_CLIENT_ID=your-github-client-id
GITHUB_OAUTH_CLIENT_SECRET=your-github-client-secret
GITHUB_OAUTH_REDIRECT_URI=https://YOUR_API_HOST/api/auth/oauth/github/callback

FRONTEND_URL=https://YOUR_FRONTEND_HOST
```

Use the exact same callback URL in the provider console and the backend environment. Do not commit real client secrets to GitHub.

## 4. Deployment and verification

1. Deploy the backend with the new `authlib` dependency.
2. Deploy the frontend containing the Google/GitHub buttons and `/auth/callback` route.
3. Confirm `GET https://YOUR_API_HOST/api/auth/oauth/providers` returns `true` for each configured provider.
4. Test a new account and an existing account with each provider.
5. Confirm the browser lands on the dashboard and the account email is marked verified.

OAuth sign-in creates a regular PhishGuard account when the verified provider email is new. If that verified email already belongs to an account, the provider sign-in continues into that account. A random unusable password is stored for social-only accounts; the provider access token is not stored.