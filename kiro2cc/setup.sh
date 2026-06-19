#!/bin/bash
# setup.sh - One-click Installer for macOS / Linux
set -e

# Color definitions
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}|   Kiro Claude SEO - Setup Script     |${NC}"
echo -e "${CYAN}========================================${NC}"
echo ""

# Helper to check command existence
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# 1. Prerequisite Verification
echo -e "${YELLOW}=> Step 1: Checking Prerequisites...${NC}"

if ! command_exists node; then
    echo -e "${RED}[x] Node.js is required but was not found. Please install Node.js (v18+) from https://nodejs.org/${NC}"
    exit 1
fi
echo -e "${GREEN}[+] Node.js detected: $(node --version)${NC}"

if ! command_exists git; then
    echo -e "${RED}[x] Git is required but was not found. Please install Git.${NC}"
    exit 1
fi
echo -e "${GREEN}[+] Git detected: $(git --version)${NC}"

python_exe=""
if command_exists python3; then
    python_exe="python3"
elif command_exists python; then
    python_exe="python"
fi

if [ -z "$python_exe" ]; then
    echo -e "${RED}[x] Python is required but was not found. Please install Python 3 (v3.10+) from https://python.org/${NC}"
    exit 1
fi
echo -e "${GREEN}[+] Python detected: $($python_exe --version)${NC}"

# 2. Verify Kiro SSO Credentials
echo ""
echo -e "${YELLOW}=> Step 2: Checking Kiro SSO Credentials...${NC}"
token_path="$HOME/.aws/sso/cache/kiro-auth-token.json"
if [ ! -f "$token_path" ]; then
    echo -e "${YELLOW}[WARNING] Kiro authentication token not found at: $token_path${NC}"
    echo -e "${YELLOW}Please make sure you have installed Kiro Code and logged in first using Kiro Editor or Kiro CLI.${NC}"
    echo -e "${CYAN}Press Enter when logged in to retry, or Ctrl+C to cancel...${NC}"
    read -r
    if [ ! -f "$token_path" ]; then
        echo -e "${RED}[x] Kiro auth token still missing. Setup aborted.${NC}"
        exit 1
    fi
fi
echo -e "${GREEN}[+] Kiro credentials found!${NC}"

# 3. Setup Claude Code Configuration
echo ""
echo -e "${YELLOW}=> Step 3: Configuring Claude Code...${NC}"

# Ensure configuration folder exists
mkdir -p "$HOME/.claude"

# Auto-install Claude Code if missing
if ! command_exists claude; then
    echo -e "${CYAN}Claude Code not found. Installing globally via npm...${NC}"
    if ! npm install -g @anthropic-ai/claude-code; then
        echo -e "${RED}[x] Failed to install Claude Code. Re-run setup with sudo (sudo ./setup.sh) or check npm write permissions.${NC}"
        exit 1
    fi
fi

# Bypass onboarding configuration (~/.claude.json)
claude_json_path="$HOME/.claude.json"
if [ -f "$claude_json_path" ] && command_exists node; then
    # Merge existing json with onboarding flags
    node -e "
    const fs = require('fs');
    try {
        const data = JSON.parse(fs.readFileSync('$claude_json_path', 'utf8'));
        data.hasCompletedOnboarding = true;
        data.kiro2cc = true;
        fs.writeFileSync('$claude_json_path', JSON.stringify(data, null, 2), 'utf8');
        console.log('Onboarding state successfully updated.');
    } catch (e) {
        fs.writeFileSync('$claude_json_path', JSON.stringify({ hasCompletedOnboarding: true, kiro2cc: true }, null, 2), 'utf8');
    }
    "
else
    echo -e '{\n  "hasCompletedOnboarding": true,\n  "kiro2cc": true\n}' > "$claude_json_path"
fi
echo -e "${GREEN}[+] Bypassed Claude Code onboarding rules.${NC}"

# Write settings.json pointing to local proxy
settings_json_path="$HOME/.claude/settings.json"
if command_exists node; then
    node -e "
    const fs = require('fs');
    const token = JSON.parse(fs.readFileSync('$token_path', 'utf8'));
    const settings = {
        autoUpdatesChannel: 'latest',
        model: 'sonnet[1m]',
        env: {
            ANTHROPIC_BASE_URL: 'http://localhost:8080',
            ANTHROPIC_API_KEY: token.accessToken
        }
    };
    fs.writeFileSync('$settings_json_path', JSON.stringify(settings, null, 2), 'utf8');
    "
    echo -e "${GREEN}[+] Configured settings.json to route through local proxy (port 8080).${NC}"
else
    echo -e "${RED}[x] Node.js parsing failed. Unable to create settings.json.${NC}"
    exit 1
fi

# 4. Install Claude SEO Skill
echo ""
echo -e "${YELLOW}=> Step 4: Installing Claude SEO skill...${NC}"

script_dir="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
parent_dir="$(dirname "$script_dir")"
seo_repo_path="$parent_dir/claude-seo"

if [ ! -d "$seo_repo_path" ]; then
    echo -e "${CYAN}Cloning Claude SEO repository from GitHub...${NC}"
    if ! git clone --depth 1 "https://github.com/AgriciDaniel/claude-seo.git" "$seo_repo_path"; then
        echo -e "${RED}[x] Failed to clone Claude SEO repository.${NC}"
        exit 1
    fi
else
    echo -e "${CYAN}Claude SEO folder already exists. Syncing/Pulling latest...${NC}"
    cd "$seo_repo_path" && git pull || echo -e "${YELLOW}[!] Git pull failed; proceeding with existing local files.${NC}"
fi

seo_installer_path="$seo_repo_path/install.sh"
if [ -f "$seo_installer_path" ]; then
    echo -e "${CYAN}Running Claude SEO installer...${NC}"
    chmod +x "$seo_installer_path"
    if ! bash "$seo_installer_path"; then
        echo -e "${RED}[x] Claude SEO native installation failed.${NC}"
        exit 1
    fi
else
    echo -e "${RED}[x] Could not find installer script: $seo_installer_path${NC}"
    exit 1
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}[+] Setup completed successfully!${NC}"
echo -e "${GREEN}========================================${NC}"
echo -e "You can now run the system using:"
echo -e "  chmod +x run.sh && ./run.sh"
echo ""
