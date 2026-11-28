# Zodiak

<p align="center">
  <img width="96" height="96" alt="icon" src="https://github.com/user-attachments/assets/6fe87a16-b1f6-4c1d-8511-89a476d38c81" />
</p>

Zodiak is a Windows and Linux app for servers, text chat, voice chat and screen sharing. It connects to its own backend, [zodiak-api](https://github.com/1ukah/zodiak-api).

## Download

From [the latest release](https://github.com/1ukah/zodiak/releases/latest):

- Windows: `zodiak-setup.exe`.
- Linux (x86_64): `zodiak-linux-x86_64.AppImage`. Make it executable (`chmod +x zodiak-linux-x86_64.AppImage`) and run it. Screen sharing on Wayland uses the desktop's screen picker; system audio needs PipeWire.

Both versions update themselves from GitHub Releases.

## Features

- Create an account, create servers and invite people with a code.
- Text channels with saved message history.
- Voice channels with noise suppression.
- Share a screen or window with audio (H.264, up to 1080p 60 fps).
- Watch several screen shares at the same time.
- Exclude Discord audio from your screen share.

## Setup

- [Run from source](docs/run-from-source.md)

## Changelog

[CHANGELOG.md](CHANGELOG.md) lists every release. Add user-facing changes under `## [Unreleased]` as you go; when releasing, rename it to `## [X.Y.Z] - YYYY-MM-DD` matching `VERSION` and start a new empty `Unreleased`. The release workflow and `npm run release` fail without that section (`npm run changelog:check`), and the app shows it in its "What's new" window after updating.

## Screenshot

<img width="1920" height="1032" alt="zodiak_OqYoc5MnII" src="https://github.com/user-attachments/assets/92bdeaa6-db57-487a-97d9-5f5329e378b1" />
