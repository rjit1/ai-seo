# setup.ps1 - One-click Installer for Windows
$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "|   Kiro Claude SEO - Setup Script     |" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Helper to check if a command exists
function Test-CommandExists($command) {
    return ($null -ne (Get-Command -Name $command -ErrorAction SilentlyContinue))
}

# 1. Prerequisite Verification
Write-Host "=> Step 1: Checking Prerequisites..." -ForegroundColor Yellow

if (-not (Test-CommandExists "node")) {
    Write-Host "[x] Node.js is required but was not found. Please install Node.js (v18+) from https://nodejs.org/" -ForegroundColor Red
    exit 1
}
$nodeVersion = node --version
Write-Host "[+] Node.js detected: $nodeVersion" -ForegroundColor Green

if (-not (Test-CommandExists "git")) {
    Write-Host "[x] Git is required but was not found. Please install Git from https://git-scm.com/" -ForegroundColor Red
    exit 1
}
$gitVersion = git --version
Write-Host "[+] Git detected: $gitVersion" -ForegroundColor Green

# Resolve python candidate
$pythonExe = $null
if (Test-CommandExists "py") {
    $pythonExe = "py"
} elseif (Test-CommandExists "python") {
    $pythonExe = "python"
} elseif (Test-CommandExists "python3") {
    $pythonExe = "python3"
}

if ($null -eq $pythonExe) {
    Write-Host "[x] Python is required but was not found. Please install Python 3 (v3.10+) from https://python.org/" -ForegroundColor Red
    exit 1
}
$pythonVersion = & $pythonExe --version 2>&1
Write-Host "[+] Python detected: $pythonVersion" -ForegroundColor Green

# 2. Verify Kiro SSO Credentials
Write-Host ""
Write-Host "=> Step 2: Checking Kiro SSO Credentials..." -ForegroundColor Yellow
$tokenPath = "$env:USERPROFILE\.aws\sso\cache\kiro-auth-token.json"
if (-not (Test-Path $tokenPath)) {
    Write-Host "[WARNING] Kiro authentication token not found at: $tokenPath" -ForegroundColor Yellow
    Write-Host "Please make sure you have installed Kiro Code and logged in first using Kiro Editor or Kiro CLI." -ForegroundColor Yellow
    Write-Host "Press enter when logged in to retry, or Ctrl+C to cancel..." -ForegroundColor Cyan
    Read-Host
    if (-not (Test-Path $tokenPath)) {
        Write-Host "[x] Kiro auth token still missing. Setup aborted." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[+] Kiro credentials found!" -ForegroundColor Green

# 3. Setup Claude Code Configuration
Write-Host ""
Write-Host "=> Step 3: Configuring Claude Code..." -ForegroundColor Yellow

# Ensure global folders exist
$claudeConfigDir = "$env:USERPROFILE\.claude"
if (-not (Test-Path $claudeConfigDir)) {
    New-Item -ItemType Directory -Force -Path $claudeConfigDir | Out-Null
}

# Auto-install Claude Code globally if not found
if (-not (Test-CommandExists "claude")) {
    Write-Host "Claude Code not found. Installing globally via npm..." -ForegroundColor Cyan
    try {
        npm install -g @anthropic-ai/claude-code
    } catch {
        Write-Host "[x] Failed to install Claude Code. Make sure you run PowerShell as Administrator or check npm write permissions." -ForegroundColor Red
        exit 1
    }
}

# Bypass onboarding configuration (~/.claude.json)
$claudeJsonPath = "$env:USERPROFILE\.claude.json"
$onboardingData = @{
    "hasCompletedOnboarding" = $true
    "kiro2cc" = $true
}

if (Test-Path $claudeJsonPath) {
    try {
        $existingData = Get-Content $claudeJsonPath -Raw | ConvertFrom-Json
        $existingData.hasCompletedOnboarding = $true
        $existingData.kiro2cc = $true
        $existingData | ConvertTo-Json -Depth 100 | Out-File -FilePath $claudeJsonPath -Encoding utf8 -Force
    } catch {
        $onboardingData | ConvertTo-Json -Depth 100 | Out-File -FilePath $claudeJsonPath -Encoding utf8 -Force
    }
} else {
    $onboardingData | ConvertTo-Json -Depth 100 | Out-File -FilePath $claudeJsonPath -Encoding utf8 -Force
}
Write-Host "[+] Bypassed Claude Code onboarding rules." -ForegroundColor Green

# Write settings.json pointing to local proxy
$settingsJsonPath = "$claudeConfigDir\settings.json"
$kiroToken = Get-Content $tokenPath -Raw | ConvertFrom-Json
$accessToken = $kiroToken.accessToken

$settingsData = @{
    "autoUpdatesChannel" = "latest"
    "model" = "sonnet[1m]"
    "env" = @{
        "ANTHROPIC_BASE_URL" = "http://localhost:8080"
        "ANTHROPIC_API_KEY" = $accessToken
    }
}
$settingsData | ConvertTo-Json -Depth 100 | Out-File -FilePath $settingsJsonPath -Encoding utf8 -Force
Write-Host "[+] Configured settings.json to route through local proxy (port 8080)." -ForegroundColor Green

# 4. Install Claude SEO Skill
Write-Host ""
Write-Host "=> Step 4: Installing Claude SEO skill..." -ForegroundColor Yellow

$parentDir = (Get-Item $PSScriptRoot).Parent.FullName
$seoRepoPath = Join-Path $parentDir "claude-seo"

if (-not (Test-Path $seoRepoPath)) {
    Write-Host "Cloning Claude SEO repository from GitHub..." -ForegroundColor Cyan
    try {
        git clone --depth 1 "https://github.com/AgriciDaniel/claude-seo.git" $seoRepoPath
    } catch {
        Write-Host "[x] Failed to clone Claude SEO repository." -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "Claude SEO folder already exists. Syncing/Pulling latest..." -ForegroundColor Cyan
    try {
        Push-Location $seoRepoPath
        git pull
        Pop-Location
    } catch {
        Write-Host "[!] Git pull failed; proceeding with existing local files." -ForegroundColor Yellow
    }
}

$seoInstallerPath = Join-Path $seoRepoPath "install.ps1"
if (Test-Path $seoInstallerPath) {
    Write-Host "Running Claude SEO installer..." -ForegroundColor Cyan
    try {
        powershell -ExecutionPolicy Bypass -File $seoInstallerPath
    } catch {
        Write-Host "[x] Claude SEO native installation failed: $_" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "[x] Could not find installer script: $seoInstallerPath" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "[+] Setup completed successfully!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "You can now run the system using:" -ForegroundColor Cyan
Write-Host "  .\run.bat" -ForegroundColor Cyan
Write-Host ""
