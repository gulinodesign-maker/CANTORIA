# CANTORIA — AI preflight (not a TestFlight build)

Base: CANTORIA 1.3 build 106. This directory is deliberately not loaded by the current iOS app. No user credentials, no API key, no payment or live inference was used. Keep the existing OCR and reader untouched until authorization is resolved.

## Tested core
- Select only models explicitly returned as visible by the user's authorized OpenAI model catalog.
- Prepare the Responses request with the current CANTORIA prompt and technical reference fetched from the owner's public GitHub branch. Adapt the chat prompt to raw JSON output; accept only user-provided score photos, and restrict optional web search to metadata.
- Require a terminal successful response before validating JSON; reject interrupted/refused/quota-exceeded responses, without retrying paid inference.
- Validate the format, sections, chord slots, character offsets (using the build 106 tokenizer), and allowed liturgical roles. Keep the song unverified for visual review. Generate IDs/timestamps locally and discard unrecognized properties. This is structural validation, not a proof of musical fidelity.
- No charge estimate is shown until the actual authorized rate card/usage information is known. API equivalent estimates must not masquerade as billed plan credits.

Run: `node --test ai-preflight/cantoria-ai-core.test.mjs`

## Remaining before activation
1. Confirm OpenAI eligibility: public repository alone does not establish an open-source license. Do not change licensing without the owner's explicit authorization. For native iOS OAuth, obtain approved public client ID and exact registered HTTPS callback; configure the associated domain and AASA. See https://developers.openai.com/siwc/native-mobile and https://developers.openai.com/siwc/request-client-id. The OSS direct-registration guide currently documents loopback callback, not a native HTTPS callback; confirm applicability before selecting that flow.
2. Implement native OAuth with Apple's authentication session, PKCE/state/nonce, JWKS signature/identity validation and granted plan-sharing scopes. Store credentials in Keychain, refresh atomically; keep tokens outside WKWebView. Never use a developer API key or fallback to another account. Support revocation, sign-out and separate accounts.
3. Build the acquisition UI with the signed-in user's live model list, explicit consent to send photos to OpenAI, and truthful progress stages. Retain the classic offline/local option. Only import a completed validated result; protect against stale input and duplicate imports. Verify save failures and retain original photos for review.
4. Test on a real iPhone through Xcode Cloud, including denial, depleted usage, failure, cancellation, model availability, secure callback, logout and no duplicate import. No GitHub Actions.
