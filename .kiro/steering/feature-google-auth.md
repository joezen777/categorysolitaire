---
inclusion: manual
---
# Feature: Google sign-in (shared)

Include with `#feature-google-auth` only when the user asks for accounts.
- Module `app/src/features/auth/`. Games depend on a small `AuthProvider` interface, not on Google SDK types.
- Client ID comes from env (`VITE_GOOGLE_CLIENT_ID`). Never commit secrets. Never log tokens.
- Guest play stays available. Sign-in is optional unless the user says otherwise.
- Verify any ID token on a server, never trust the client alone. No backend exists yet: ask before adding one.
