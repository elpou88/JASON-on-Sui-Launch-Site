---
name: Pollinations image generation
description: Current access and reliability constraints for the meme scene generator.
---

The legacy public image endpoint can generate images without a project secret, but it is not an unlimited or reliability-guaranteed free tier and may return 429s or time out. The current unified API requires authentication.

**Why:** The app needs a no-secret prototype path, while production traffic needs an authenticated/user-authorized Pollinations flow.

**How to apply:** Keep the UI error state and retry guidance for the public endpoint. For a public launch, move generation behind a server-side key or Pollinations user-wallet authorization rather than exposing a secret in browser code.