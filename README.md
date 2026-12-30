# Crystal VR Station

A browser-based VR lobby prototype with a Three.js station room, WebXR headset mode, optional hand tracking, controller selection, a game library, and a Python game publisher.

## Run it

1. Install Python 3.10 or newer.
2. From this folder, run `python server.py`.
3. Open `http://127.0.0.1:8000` in a recent browser.

The room uses Three.js from jsDelivr and Manrope/DM Mono from Google Fonts, so the first page load needs internet access. VR mode requires a WebXR-capable browser and a secure context. `localhost` is considered secure; opening the station from a headset over a LAN IP usually requires HTTPS.

## Publish a game

Paste a complete HTML page into the **Game HTML** field and publish it. The station saves it in `games/<game-slug>/index.html`, adds it to `games/catalog.json`, and refreshes the library. Games are standalone HTML files; linked external assets must be reachable by the player's browser.

The included Python server is a local prototype, not a public hosting service. To let a headset on your network reach it, use `python server.py --host 0.0.0.0` on a trusted network and open the computer's address from the headset. Do not expose this unauthenticated publisher directly to the public internet. For a public/global catalog, deploy behind HTTPS with authentication, storage, and moderation.

## VR notes

The VR button requests `immersive-vr` with `local-floor` and `hand-tracking` as optional features. Compatible headsets show tracked hand models; pinch a floating game tile to select it. Controllers can also point and select tiles. In this prototype, launch a selected game from the library after leaving immersive mode.
