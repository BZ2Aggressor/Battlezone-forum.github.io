# Profile customization — v0.3

Open your profile from the gear next to your alias or Settings → Edit profile and appearance. Click another member's name or avatar to view their profile banner and avatar.

- Avatar: center-cropped square (192 × 192).
- Banner: center-cropped 3:1 (960 × 320).
- Personal chat wallpaper: center-cropped 1280 × 800, with adjustable darkness (55–95%).
- JPG, PNG and WebP inputs up to 10 MB; uploads are resized and re-encoded as JPEG, stripping original metadata and animation. Each image can be removed independently.
- Preview shows the staged changes. Save changes applies them. In preview mode, each sample account has independent settings stored in the browser.
- In connected mode, avatars and banners are stored in the shared profile_appearance table and visible to signed-in, active community members; wallpapers are stored only in this browser, keyed by account ID, and are never shared. Clearing browser data removes the local wallpaper. They do not synchronize across devices.
- Apply the original database schema first, then migrations/003_profile_appearance.sql in Supabase. The migration restricts profile image writes to the owning active account and reads to active members. The application remains a demo until the backend is connected and verified.
- The database constrains text size and JPEG data-URL format; before public enrollment, add server-side decoded-image validation, content moderation, abuse prevention, and scalable object storage. No remote image URLs are accepted by the UI, preventing third-party image tracking. Custom images are static, not GIFs or video.
- Test login, access rules, cross-account profile isolation, upload formats, and clearing images on desktop and mobile before production launch.
