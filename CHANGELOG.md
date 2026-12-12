# Changelog

All notable changes to zodiak are listed here, newest first. Every release tag (`vX.Y.Z`) has a section with the same version; the release workflow fails without one.

## [Unreleased]

## [2.9.2] - 2026-12-11

### Fixed
- Streaming no longer disconnects you from voice when the stream briefly goes above the bitrate limit, for example after a game hitch. When the voice server asks for less, the stream lowers its bitrate for a while and then returns to your quality setting; the stream and the call keep going.

## [2.9.1] - 2026-12-06

### Fixed
- Release publishing accepts annotated tags checked out by GitHub Actions while still verifying that the remote tag matches the packaged source.

Includes the diagnostic recorder from 2.9.0.

## [2.9.0] - 2026-12-06

### Added
- Start and stop diagnostic log recording at the bottom of Settings > System, and open the saved log location.
- Local logs capture voice and stream lifecycle events, WebSocket close details, heartbeat failures, reconnect attempts, WebRTC state changes and connection statistics, application errors, and system suspend/resume events.
- Recording continues until stopped or the app exits. Logs contain no audio or video; authentication credentials and session descriptions are redacted.

## [2.8.1] - 2026-11-27

Includes everything from 2.8.0, with the fixes below.

### Added
- A "What's new" window after an update lists the changes since the version you last used.
- User profiles open when you click a name or avatar: account number (UID), when the account was created and when the user joined the server, and a button to send a message.
- Voice channels can show the server's member list, with a toggle to hide it.
- Server owners are marked with a crown.
- While you read a text channel during a call, the stream you watch keeps playing in a small player you can drag to any corner; click it to return to the call.

### Changed
- Dragging a volume slider reaches every percent, including 1%.
- The invite window keeps showing the server's working invite until it expires or is deleted; create a new one with its own expiry and use limit, or delete it with the X button. Deleting a server, channel or invite asks Yes/No first.
- Messages can be up to 500 characters; the composer counts down the last 50. Sending too fast or repeating the same text keeps your draft and shows when you can send again.
- The member list fills the whole right side in text and voice channels; the channel header ends where the list begins.
- Profiles say "Account created at" instead of "Member of zodiak since".

### Fixed
- Voice reconnects on its own after a network drop, and short network hiccups no longer disconnect you from voice.
- The speaking indicator keeps updating while zodiak is unfocused or a stream is fullscreen.
- Voice channels no longer push the whole window right and down, leaving a gap on the left.

## [2.8.0] - 2026-11-27

### Added
- A "What's new" window after an update lists the changes since the version you last used.
- User profiles open when you click a name or avatar: account number (UID), when the user joined zodiak and the server, and a button to send a message.
- Voice channels can show the server's member list, with a toggle to hide it.
- Server owners are marked with a crown.
- While you read a text channel during a call, the stream you watch keeps playing in a small player you can drag to any corner; click it to return to the call.

### Changed
- Dragging a volume slider reaches every percent, including 1%.
- The invite window keeps showing the server's working invite until it expires or is deleted; create a new one with its own expiry and use limit, or delete it with the X button. Deleting a server, channel or invite asks Yes/No first.
- Messages can be up to 500 characters; the composer counts down the last 50. Sending too fast or repeating the same text keeps your draft and shows when you can send again.

### Fixed
- Voice reconnects on its own after a network drop, and short network hiccups no longer disconnect you from voice.
- The speaking indicator keeps updating while zodiak is unfocused or a stream is fullscreen.

## [2.7.0] - 2026-11-20

### Changed
- zodiak stops drawing while it is behind a fullscreen game, and pauses meters, previews and stream statistics while unfocused to save CPU and GPU time.

## [2.6.0] - 2026-11-20

### Added
- @ mentions with name suggestions while typing.

### Changed
- Direct messages open as chat tabs.

## [2.5.0] - 2026-11-20

### Added
- Direct messages.
- Keybinds for mute and deafen.
- zodiak remembers whether you were muted or deafened.

### Changed
- Text and voice channels are created separately.

## [2.4.0] - 2026-11-19

### Added
- Copy button and options for server invites.

### Fixed
- Screen audio no longer crashes in the middle of a share.

## [2.3.0] - 2026-11-18

### Added
- Reorder stream tiles by dragging them.

### Changed
- Stream volume moves in 1% steps.

### Fixed
- Focus view and fullscreen layout.
- Razer helper windows are hidden from the screen picker.

## [2.2.0] - 2026-11-13

### Added
- Linux support: an AppImage with PipeWire screen audio, Wayland screen capture through the desktop portal and automatic updates.

## [2.1.0] - 2026-11-12

### Added
- Volume, mute and screen-share volume per person, saved on your account.

## [2.0.0] - 2026-11-12

### Added
- zodiak accounts, servers, text channels with saved history, and invites through zodiak-api.
- Voice and screen sharing through zodiak's own media server.
- Members column with online status; the voice panel sits under the connected channel.
- When a server removes you from voice, zodiak shows the reason; name changes appear live.

### Changed
- People in voice channels look the same before and after joining, with one avatar style everywhere and red mute icons.
- The main window runs sandboxed and trusts only the production certificate authority.

### Removed
- LiveKit and the room chat. Data and keys saved by the LiveKit versions are deleted on first start.

### Fixed
- Garbled characters in names and messages.

## [1.3.7] - 2026-10-30

### Added
- Changing hardware acceleration offers to restart zodiak right away.

## [1.3.6] - 2026-10-28

### Added
- Hardware acceleration setting.

## [1.3.5] - 2026-10-25

### Fixed
- Excluding Discord audio from a share works again.

## [1.3.4] - 2026-10-25

### Fixed
- Screen audio works with more audio devices.

## [1.3.3] - 2026-10-25

### Fixed
- Screen shares without audio.

## [1.3.2] - 2026-10-25

### Changed
- Lower CPU and memory use overall.

## [1.3.1] - 2026-10-05

### Added
- Noise gate with automatic or manual input sensitivity.
- Echo cancellation and automatic gain control settings.

### Changed
- Chat starts hidden.

## [1.3.0] - 2026-10-05

### Added
- Send images in chat and view them full size.
- Noise suppression with adjustable strength, and a microphone test.
- Update window with download progress.

## [1.2.1] - 2026-10-02

### Changed
- zodiak does less work while its window is hidden.

## [1.2.0] - 2026-10-02

### Added
- Voice chat.
- Text chat.
- Beta update channel.

## [1.2.0-beta] - 2026-10-02

### Added
- Voice chat and text chat, available on the new Beta update channel.

## [1.1.0] - 2026-09-30

### Fixed
- System audio capture crashing with error 3221225477.

## [1.0.8] - 2026-09-30

### Fixed
- Volume slider.

## [1.0.7] - 2026-09-28

### Fixed
- Automatic updates.

## [1.0.6] - 2026-09-28

### Changed
- New app icon and installer artwork.

## [1.0.5] - 2026-09-28

### Added
- Automatic updates.

### Changed
- Faster video encoding.

## [1.0.4] - 2026-09-28

### Added
- Hide a stream you are watching.

### Fixed
- People are shown with the names the server reports.

## [1.0.3] - 2026-09-28

### Added
- Fixed bitrate option for screen sharing.

### Changed
- Refreshed interface.

## [1.0.2] - 2026-09-27

### Changed
- Better screen share video quality.

## [1.0.1] - 2026-09-27

### Added
- Volume control for the stream you are watching.
- Fullscreen streams.
- Exclude Discord audio from a screen share.

## [1.0.0] - 2026-09-27

### Added
- First release: share a screen or window with audio and watch other people's shares.
