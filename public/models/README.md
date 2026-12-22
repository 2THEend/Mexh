# Where to Upload Your 3D Models

When you connect this project to GitHub, upload your `.glb` (recommended) or `.gltf` files into these folders:

- `public/models/mechs/` — Playable mech chassis models
- `public/models/weapons/` — Weapons and shoulder pods
- `public/models/props/` — Arena cover, buildings, vehicles, and props

## How to Add a Model to the Game

1. Upload your file (for example: `public/models/mechs/my-mech.glb`).
2. Open `src/game/modelRegistry.ts` and add a new entry pointing to `/models/mechs/my-mech.glb`.
   (Or just ask me after uploading and I will wire it up, adjust scale/rotation, and hook up any animations!)
3. You can also preview any `.glb` file instantly from your computer using the **Models** button inside the game before uploading it.
4. For **large models (25MB–90MB+)** that GitHub rejects on mobile/web uploads, open **Models → Google Drive** inside the game to upload and load them straight from your **`IRONFIELD Models`** Google Drive folder.

## Tips for Best Results

- Prefer **`.glb`** (single self-contained file with textures packed inside).
- Keep files reasonably light (under ~15–20 MB each) so the game loads fast on phones and browsers.
- Facing `-Z` or `+Z` with feet near the bottom works best — our loader automatically centers and scales every model.
