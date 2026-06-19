# Kiro Claude SEO Gateway

A unified automation repository to configure, run, and manage **Claude Code** utilizing a **Kiro Code** subscription, with integrated automated setup for the **Claude SEO** auditing suite.

This package bridges standard Anthropic API requests from the Claude Code CLI and translates them to Kiro's AWS Bedrock/CodeWhisperer coding backends.

## Features

- **Zero Anthropic API Key Cost**: Route Claude Code requests completely through your active Kiro SSO credentials for free.
- **One-Click Installation**: Auto-probes environment prerequisites, installs Claude Code, bypasses regional/onboarding blocks, and installs the Claude SEO plugin.
- **Auto-Running Utility**: Starts the Node.js API proxy silently in the background, launches Claude Code in the foreground, and shuts down the proxy cleanly on exit.
- **Robust Model Mapping**: Resolves new Claude 4.x models (Opus 4.8, Sonnet 4.6) and handles context suffixes (e.g. `[1m]`) cleanly by mapping them to Kiro's premium Bedrock engines.
- **Custom /v1/models Mock Endpoint**: Bypasses Claude Code's client-side validation logic by mock-publishing model permissions.

---

## Folder Structure

```
kiro2cc/
├── proxy.js              # Node.js API Translation proxy server
├── setup.ps1             # Windows Installer (PowerShell)
├── setup.sh              # macOS/Linux Installer (Bash)
├── run.bat               # Windows launcher script
├── run.sh                # macOS/Linux launcher script
└── README.md             # This guide
```

---

## Installation & Setup

### Prerequisites
Before running, ensure you have:
1. **Node.js** (v18+) installed.
2. **Python 3** (v3.10+) installed.
3. **Git** installed.
4. **Kiro Editor / CLI** installed and logged in (creates your local credential file `~/.aws/sso/cache/kiro-auth-token.json`).

---

### One-Click Installer

#### **On Windows (PowerShell)**
Open PowerShell as an Administrator or inside the repository folder, and run:
```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1
```

#### **On macOS / Linux (Terminal)**
Give execution permissions to the setup script and run:
```bash
chmod +x setup.sh
./setup.sh
```

---

## Running the System

Once installation completes, you no longer need to start the proxy and Claude Code in separate windows. Simply run the launcher:

#### **On Windows**
Double-click `run.bat` or run it from the console:
```cmd
run.bat
```

#### **On macOS / Linux**
Give execution permissions and launch:
```bash
chmod +x run.sh
./run.sh
```

*This will start the local proxy on port `8080` in the background, open a `npx @anthropic-ai/claude-code` session in the foreground, and automatically kill the proxy once you type `/exit`.*

---

## Working with Claude SEO

Inside your Claude Code session, you can run all SEO commands directly:

```bash
# Run a full parallel site audit
/seo audit https://example.com

# Run a deep single-page audit
/seo page https://example.com/about

# Verify structured JSON-LD data
/seo schema https://example.com

# Audit Generative Engine Optimization / AI Search citation
/seo geo https://example.com
```

---

## Model Support & Pricing

| Selected CLI Model | Mapped Backend ID | Kiro Credit Cost |
|--------------------|-------------------|------------------|
| **Sonnet 4.6 (1M context)** | `CLAUDE_SONNET_4_20250514_V1_0` | 1.3x credits |
| **Opus 4.8 (1M context)** | `CLAUDE_SONNET_4_20250514_V1_0` | 2.2x credits |
| **Haiku 4.5** | `CLAUDE_3_7_SONNET_20250219_V1_0` | 0.4x credits |

*Note: All model changes inside Claude Code (`/model`) are intercepted by `proxy.js` and normalized to protect against invalid backend ID errors.*

## License
MIT License. Free to customize, deploy, and push to GitHub.
