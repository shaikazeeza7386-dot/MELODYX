# MELODYX — Modern Web Music Player

A stylish, responsive web-based music player built with **HTML, CSS, and Vanilla JavaScript**. Works out of the box with 6 curated built-in musical tracks (generated via an offline Web Audio PCM-to-WAV synthesizer) and supports importing your own local audio files.

## Features

### Core Requirements
- **Modern Interface**: Dark glassmorphic UI with dynamic accent theming that adapts to the active album cover, spinning vinyl mode, and live frequency-bar audio visualizer.
- **Media Controls**: Play, Pause, Next, and Previous buttons with smooth transitions and keyboard shortcuts.
- **Rich Track Metadata**: Displays song title, artist name, album name, genre, custom album artwork, and duration across the hero card, library list, queue, and bottom player bar.
- **Interactive Progress & Seek Bar**: Click or drag to seek seamlessly on desktop and mobile with live hover timestamp preview.
- **Volume & Mute**: Custom volume slider with percentage tooltip and dynamic mute/unmute toggle that remembers the previous level.
- **Automatic Time Updates**: Real-time elapsed time (`mm:ss`) and progress syncing.
- **Responsive Design**: Tailored layouts for desktop (sidebar + main + queue panel), tablet, and mobile (mini-player bar + bottom nav + full-screen Now Playing sheet).

### Bonus Features
- **Playlists**: Pre-seeded curated playlists (`Chill Vibes`, `Late Night Focus`, `Sunset Drive`) plus creating, editing, deleting custom playlists, and adding/removing songs (saved in `localStorage`).
- **Shuffle Mode**: Smart Fisher-Yates shuffle without immediate song repetition.
- **Repeat Mode**: Cycles through `Off`, `Repeat All`, and `Repeat One` (with a `1` badge).
- **Autoplay**: Dedicated toggle synced across the hero view, queue panel, bottom bar, and mobile sheet.
- **Favorite Songs**: Heart/like any track and browse your dedicated Favorites collection (saved in `localStorage`).
- **Local Audio Import**: Upload or drag-and-drop `.mp3`, `.wav`, `.ogg`, `.m4a`, `.flac`, `.aac`, or `.webm` files to play them directly.
- **Search & Genre Filters**: Instant filtering by title, artist, album, or genre.

## Keyboard Shortcuts
| Action | Shortcut |
| --- | --- |
| Play / Pause | `Space` |
| Seek -5s / +5s | `←` / `→` |
| Previous / Next | `Shift + ←` / `Shift + →` |
| Volume Up / Down | `↑` / `↓` |
| Mute / Unmute | `M` |
| Shuffle | `S` |
| Repeat Mode | `R` |
| Favorite Track | `L` |
| Quick Search | `/` |

## How to Run
Simply open `index.html` in any modern web browser — no build step or server required.
