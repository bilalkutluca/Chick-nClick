# Art, font and sound sources and licences

Every image, font and sound the game ships is listed here with its source and licence (PBI-37, PBI-45). The working
files (Pixelorama `.pxo` sources, generator scripts, raw audio projects) stay in the team's `Design/` folder; this
folder holds the exported copies the game uses.

| Asset | Files in the game | Source | Licence |
| --- | --- | --- | --- |
| Meadow, Twilight and Royal coop border decorations (#539) | `apps/web/src/ui/cosmetics.css` | Original CSS artwork created for this project; previews reuse the team's chicken sprite listed below | Project-owned source artwork; no external asset or licence dependency |
| Chicken sprites, 10 levels (Base, Brown, Turkish, American, Bavarian, Chinese, Jedi, Priest, Sith, Queen): static, idle (8 frames) and walk (4 frames), 24×24 | `apps/web/src/ui/assets/chickens/` | Drawn by the team (`Design/01-chickens/`) | Own work of the team |
| Auto-clicker sprites, 5 levels (Default, Silver, Gold, Diamond, Rainbow): idle frame and the 9-move hit animation sheet, 43×44 frames; timings and hit points in `clicker_anim.json` | `apps/web/src/ui/assets/clickers/` | Drawn by the team; levels generated from Level 1 with the team's script (`Design/02-clickers/`) | Own work of the team |
| Coop scene: square fence, posts, gate and grass, 240×240; the empty clicker slot marker, 64×64 | `apps/web/src/ui/assets/coop/` | Drawn by the team (`Design/03-coop/`, `Design/04-effects/`) | Own work of the team |
| Icons: prestige (normal and glowing), feeds (Corn, Worm, Mystery Feed, 48×72), double click badge | `apps/web/src/ui/assets/icons/` | Drawn by the team (`Design/05-icons/`) | Own work of the team |
| Tapping hand of the "Tap the coop" hint, cut from the game logo | `apps/web/src/ui/assets/icons/tap_hand.png` | Drawn by the team (`Design/07-logo-pwa/logo.png`) | Own work of the team |
| Effects: egg and golden egg, 24×24 | `apps/web/src/ui/assets/effects/` | Drawn by the team (`Design/04-effects/`) | Own work of the team |
| UI kit: buttons, windows, bars, toggles, cards, badges, 7×7 and 9×9 icon strips | `apps/web/src/ui/kit/` | Made by the team (`Design/06-ui/`) | Own work of the team |
| Sound effects (click, critical hit, buy, merge, level up, achievement, prestige, feeds, chicken) and the music `ChicknClick_Master` with its loop points | `apps/web/src/ui/assets/audio/` | Composed and produced for the game by Kadir Eray Güven (`Design/08-audio/`) | Own work of the team |
| Pixelify Sans (font), Regular and Bold | `apps/web/src/ui/kit/fonts/` | https://github.com/eifetx/Pixelify-Sans · Google Fonts; © 2021 The Pixelify Sans Project Authors | SIL Open Font License 1.1 (`apps/web/src/ui/kit/fonts/OFL.txt`, kept with the font) |

Part of the team's own art was made with the help of Claude (Anthropic): the `.pxo` sources and the generator
scripts in `Design/`. No asset comes from a third party except the font.

Sounds and music (PBI-45) are added to this list when they are added to the game.
