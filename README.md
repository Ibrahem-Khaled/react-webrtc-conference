# لمّة / Lamma — WebRTC Video Calls & Collaborative Whiteboard

<p align="center">
  <img src="https://img.shields.io/badge/React-19.x-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8.x-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/WebRTC-Peer--to--Peer-333333?style=for-the-badge&logo=webrtc&logoColor=white" alt="WebRTC" />
  <img src="https://img.shields.io/badge/Node.js-WebSocket-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" />
</p>

<p align="center">
  A warm, open-source space for multi-party video calls, a synchronized whiteboard, screen sharing, in-call chat, and live network diagnostics. Built with <b>React 19</b>, <b>Vite</b>, the <b>native WebRTC API</b>, and a lightweight <b>Node.js WebSocket signaling server</b>.
</p>

<p align="center">
  <img src="./docs/lamma-lobby.jpg" alt="واجهة لمّة: الردهة قبل الانضمام إلى الغرفة" width="920" />
</p>

<p align="center">
  <img src="./docs/lamma-call.jpg" alt="مكالمة فيديو بين مشاركين" width="49%" />
  <img src="./docs/lamma-chat.jpg" alt="لوحة المحادثة والحضور" width="49%" />
</p>
<p align="center">
  <img src="./docs/lamma-whiteboard.jpg" alt="السبورة التعاونية" width="49%" />
  <img src="./docs/lamma-settings.jpg" alt="إعدادات الصوت والصورة" width="49%" />
</p>
<p align="center">
  <img src="./docs/lamma-stats.jpg" alt="تشخيص اتصال WebRTC" width="70%" />
</p>

---

## 🌟 Key Features

### 📹 1. Ultra-Low Latency Video & Audio (WebRTC Mesh)
- **Mesh Peer-to-Peer Architecture**: Direct encrypted audio/video streaming between peers without costly intermediate media servers.
- **Adaptive Video Grid**: Responsive grid layout with automatic spotlighting for active speakers and presentation modes.
- **Seamless Screen Sharing**: Hot-swap tracks using `RTCRtpSender.replaceTrack` without renegotiation overhead or call drops.
- **Real-Time Audio Level Detection (VAD)**: Live voice activity indicators powered by the Web Audio API.

### 🎨 2. Collaborative Real-time Whiteboard
- **Synchronized Vector Canvas**: Multi-user interactive whiteboard with Pen, Shapes (Rect, Circle, Line, Arrow), Text, and Eraser.
- **Live Peer Cursors**: See remote peers' cursor movements and drawing positions in real time with distinctive color tags.
- **State Synchronization**: Automatic canvas history replay and state synchronization for participants joining late.
- **Dual Presentation Modes**: 
  - **Stage Mode**: Prominent whiteboard canvas with mini video ribbons.
  - **Split Mode**: Side-by-side responsive layout for balanced collaboration.
- **Export & Undo/Redo**: Undo/redo history stack and one-click PNG export.

### 💬 3. In-Call Chat & Real-Time Presence
- **Instant Messaging**: Lightweight text chat with timestamping, user badges, and unread notification indicators.
- **Room State Synchronization**: Instant notifications when participants join, leave, mute audio, or toggle cameras.

### ⚙️ 4. Device Management & WebRTC Diagnostics
- **Live Device Hot-Swapping**: Switch cameras, microphones, and audio outputs on the fly without refreshing.
- **In-Depth Diagnostic Stats Modal**: Live WebRTC statistics via `RTCPeerConnection.getStats()`:
  - Jitter, Bitrate, Round Trip Time (RTT), and Packet Loss.
  - Current Resolution, Frame Rate (FPS), Audio/Video Codecs (VP8/VP9/Opus).
  - ICE Connection State & Candidate Pair diagnostics.

### 🎨 5. Warm, Editorial UI/UX
- **Dark & Light Mode**: A warm-ink dark theme and a paper-light theme, with persistent preference.
- **Pre-Call Lobby**: Camera preview, microphone level, device switching, and room options before joining.
- **One-Click Invitation**: Generate and copy direct room join links.
- **Quiet by default**: Circular controls, arch-shaped media, hairline dividers, and no noisy dashboard chrome.
- **Arabic-first & multilingual**: Full RTL Arabic, English, and French interfaces. Add another language by dropping a dictionary into `src/i18n/translations.js`.

---

## 🏗️ Architecture Overview

```mermaid
sequenceDiagram
    autonumber
    actor PeerA as Participant A (Browser)
    participant Sig as Signaling Server (Node.js WebSocket)
    actor PeerB as Participant B (Browser)
    participant STUN as STUN / TURN Server (Coturn)

    Note over PeerA,PeerB: 1. Room Discovery & Signaling
    PeerA->>Sig: JOIN_ROOM (roomId, userName, roomConfig)
    Sig-->>PeerA: ROOM_JOINED (peerId, hostPeerId, existingPeers)
    Sig-->>PeerB: PEER_JOINED (PeerA)

    Note over PeerA,PeerB: 2. WebRTC Offer / Answer Exchange
    PeerA->>PeerA: Create RTCPeerConnection & SDP Offer
    PeerA->>Sig: OFFER (targetPeerId: PeerB, sdp)
    Sig->>PeerB: OFFER (fromPeerId: PeerA, sdp)
    PeerB->>PeerB: Set Remote SDP & Create SDP Answer
    PeerB->>Sig: ANSWER (targetPeerId: PeerA, sdp)
    Sig->>PeerA: ANSWER (fromPeerId: PeerB, sdp)

    Note over PeerA,PeerB: 3. ICE Candidate Trickle & NAT Traversal
    PeerA->>STUN: Discover Public IP / Ports
    PeerB->>STUN: Discover Public IP / Ports
    PeerA->>Sig: ICE_CANDIDATE -> PeerB
    PeerB->>Sig: ICE_CANDIDATE -> PeerA

    Note over PeerA,PeerB: 4. Media & Collaboration Channels
    PeerA<<-->>PeerB: Direct P2P SRTP (Audio / Video / Screen Share)
    PeerA<<-->>Sig: WebSocket Relay (Chat, Whiteboard Sync, Room State)
```

---

## 📂 Project Structure

```bash
webrtc-call/
├── server/
│   ├── index.js                   # Node.js WebSocket Signaling Server + Health Check
│   └── index.test.js              # Node test suite (validation, rate limit, host handover)
├── src/
│   ├── components/
│   │   ├── Whiteboard/
│   │   │   ├── Whiteboard.jsx     # Multi-user vector canvas with cursor sync
│   │   │   └── WhiteboardToolbar.jsx # Drawing tools, shapes, colors, undo/redo
│   │   ├── Brand.jsx              # لمّة wordmark & signal mark
│   │   ├── ChatPanel.jsx          # Real-time room messaging component
│   │   ├── ControlsBar.jsx        # Floating media dock (Mic, Cam, Screen, Board)
│   │   ├── DeviceSettingsModal.jsx# Media input/output hardware selector
│   │   ├── LanguagePicker.jsx     # Compact language selector
│   │   ├── Lobby.jsx              # Pre-join media check & room selector
│   │   ├── StageHeader.jsx        # In-call room, layout, presence & supervision
│   │   ├── StatsModal.jsx         # WebRTC diagnostics (Bitrate, RTT, Packet Loss)
│   │   ├── Toast.jsx              # Status & connection notifications
│   │   ├── VideoGrid.jsx          # Responsive video conferencing layout
│   │   └── VideoTile.jsx          # Individual participant stream container
│   ├── i18n/
│   │   ├── LanguageContext.jsx    # Language provider: locale, direction, persistence
│   │   ├── language-context.js    # Shared React context
│   │   ├── useLanguage.js         # Translation hook
│   │   └── translations.js        # Arabic, English, French dictionaries
│   ├── utils/
│   │   └── avatar.js              # Deterministic warm avatar tones & initials
│   ├── constants/
│   │   └── webrtcConfig.js        # ICE Servers (STUN/TURN) & config constants
│   ├── hooks/
│   │   ├── useAudioLevel.js       # Web Audio API voice activity detection
│   │   ├── useMediaStream.js      # User media capture, tracks, & hardware switching
│   │   ├── useTheme.js            # Dark/Light theme state manager
│   │   ├── useWebRTC.js           # Core WebRTC mesh connection manager
│   │   └── useWhiteboard.js       # Collaborative canvas state & sync engine
│   ├── App.jsx                    # Application root container & state coordinator
│   ├── index.css                  # Lamma design system, themes & responsive layout
│   └── main.jsx                   # React 19 entry point
├── docs/
│   ├── lamma-lobby.jpg            # Lobby UI screenshot
│   ├── lamma-call.jpg             # Video call grid screenshot
│   ├── lamma-chat.jpg             # Chat & presence panel screenshot
│   ├── lamma-whiteboard.jpg       # Collaborative whiteboard screenshot
│   ├── lamma-settings.jpg         # Audio/video settings modal screenshot
│   └── lamma-stats.jpg            # WebRTC live diagnostics modal screenshot
├── COTURN_AND_DEPLOYMENT_GUIDE.md # Production Coturn TURN setup guide
├── LICENSE
├── package.json
└── vite.config.js
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm** or **pnpm** / **yarn**

### 1. Installation
Clone the repository and install dependencies:

```bash
# Clone the repository
git clone https://github.com/Ibrahem-Khaled/react-webrtc-conference.git
cd react-webrtc-conference

# Install dependencies
npm install
```

### 2. Run the Signaling Server
Start the WebSocket signaling backend:

```bash
npm run server
```
> Server runs at `ws://localhost:3001` (Health Check: `http://localhost:3001/health`)

### 3. Run the Frontend Client
In a separate terminal window, launch the Vite development server:

```bash
npm run dev
```
> Application opens at `http://localhost:5173`

---

## ⚙️ Environment Variables

Create a `.env.local` file in the root directory if you need to point the client to a remote signaling server:

```env
# URL for the WebSocket Signaling Server (client)
VITE_SIGNALING_SERVER=ws://localhost:3001
```

Optional environment variables for `server/index.js` in production:

```env
# HTTP / WebSocket listening port (default: 3001)
PORT=3001

# Comma-separated list of allowed WebSocket/CORS origins (optional; defaults to open in dev)
ALLOWED_ORIGINS=https://your-domain.com
```

---

## 🗣️ Languages

The interface ships in **Arabic (RTL)**, **English**, and **French**. Language and text direction are handled by a small context in [`src/i18n/LanguageContext.jsx`](./src/i18n/LanguageContext.jsx).

To add another language:

1. Add an entry to `LANGUAGES` in [`src/i18n/translations.js`](./src/i18n/translations.js) with its code, native name, and `dir`.
2. Copy the English dictionary and translate the values (missing keys fall back to English, then Arabic).
3. That is it — the picker, `dir`, and document metadata update automatically.

---

## 🌐 Testing Over Public Internet (HTTPS & Mobile)

Browsers (especially Mobile Chrome and Safari) require **HTTPS** or `localhost` to grant camera and microphone permissions. For fast remote testing:

1. **Expose the Frontend via Ngrok**:
   ```bash
   ngrok http 5173
   ```
2. **Expose the Signaling Server via Ngrok**:
   ```bash
   ngrok http 3001
   ```
3. Update `.env.local` with the secure WebSocket URL:
   ```env
   VITE_SIGNALING_SERVER=wss://your-signaling-subdomain.ngrok-free.app
   ```
4. Open the generated HTTPS URL on your phone or share it with external testers.

---

## 🛡️ Production TURN Server (Coturn) Setup

For environments with restrictive Symmetric NATs or enterprise firewalls, a dedicated TURN server is recommended. A comprehensive setup guide is available in [`COTURN_AND_DEPLOYMENT_GUIDE.md`](./COTURN_AND_DEPLOYMENT_GUIDE.md).

Quick STUN/TURN configuration in [`src/constants/webrtcConfig.js`](./src/constants/webrtcConfig.js):

```javascript
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  {
    urls: 'turn:YOUR_TURN_SERVER_IP:3478',
    username: 'your_turn_username',
    credential: 'your_turn_password',
  },
];
```

---

## 🛠️ Tech Stack & Libraries

| Domain | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 + Vite 8 | Ultra-fast rendering, HMR, and modern component tree |
| **P2P Engine** | WebRTC Native API | `RTCPeerConnection`, `MediaStream`, `RTCDataChannel` |
| **Signaling Backend** | Node.js + `ws` | Low-overhead WebSocket exchange for SDP and ICE candidates |
| **Audio Processing** | Web Audio API | Live Voice Activity Detection (VAD) & audio analyzers |
| **Icons & Design** | Lucide React + CSS3 | Warm editorial design system with full dark/light themes |
| **Linter & Performance**| Oxlint | High-speed linting and code quality validation |

---

## 📄 License

This project is open-sourced under the [MIT License](LICENSE).
