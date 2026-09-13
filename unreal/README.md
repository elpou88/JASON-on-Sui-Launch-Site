# JASON Casino Unreal host

This folder is the external Unreal Engine host for the web app. Replit hosts the
JASON site and API; Unreal must run on a Windows GPU machine or another GPU
provider. Railway cannot run this part because its containers do not provide
GPU access.

## Free browser mode

The web app does not require Unreal to show animated characters. With no
`VITE_UNREAL_PIXEL_STREAM_URL`, it uses Mesh2Motion's CC0 human models and
human-base animation library directly in Three.js. This is the free,
browser-rendered path. It is a real rig and real skeletal clips, but it is not
MetaHuman-level photorealism.

The source assets are:

- https://github.com/Mesh2Motion/mesh2motion-app
- https://github.com/Mesh2Motion/mesh2motion-assets

Both repositories publish the relevant source/art assets under permissive
licenses; keep the included license files and attribution with any redistributed
asset bundle.

## Create the MetaHuman scene

1. Install Unreal Engine 5.6 or newer through the Epic Games Launcher.
2. Open `JasonCasino.uproject`.
3. Enable MetaHuman Creator, MetaHuman Animator, and Pixel Streaming 2 if the
   editor has not enabled them automatically.
4. Create or download the Jason, dealer, and other player MetaHumans.
5. Build a casino level at `Content/JasonCasino/Maps/Casino`.
6. Add seated characters with real animation assets:
   - breathing / idle
   - look at table and cards
   - reach for chips
   - place chips
   - pick up cards
   - deal cards
   - win and lose reactions
7. Add the Pixel Streaming 2 plugin to the packaged build and test the player
   page locally before moving the build to a cloud GPU host.

## Start the stream

Package the project as a Windows build, then launch the packaged executable
with the Pixel Streaming infrastructure's signalling server:

```powershell
JasonCasino.exe `
  -PixelStreamingURL=ws://127.0.0.1:8888 `
  -RenderOffScreen `
  -Unattended `
  -AudioMixer `
  -AllowPixelStreamingCommands `
  -ResX=1920 `
  -ResY=1080
```

Use the public player URL from the signalling server as
`VITE_UNREAL_PIXEL_STREAM_URL` in the JASON web deployment. The web app sends
table action messages to the player iframe using:

```json
{ "type": "jason.casino.action", "action": "idle|deal|look|celebrate" }
```

The Unreal project should map those messages to the corresponding animation
state in its player/dealer animation blueprint. The exact signalling URL,
TURN server, firewall rules, and GPU machine depend on the provider hosting the
packaged build.