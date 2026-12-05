param(
    [switch]$Dev,
    [switch]$NoBrowser,
    [switch]$Rebuild
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$DistIndex = Join-Path $FrontendDir "dist\index.html"

if (-not (Test-Path $VenvPython)) {
    Write-Host "Python virtual environment not found at $VenvPython" -ForegroundColor Red
    Write-Host "Run initial backend setup first (see README.md)." -ForegroundColor Yellow
    exit 1
}

function Open-WhenReady {
    param(
        [string]$HealthUrl,
        [string]$AppUrl
    )
    if ($NoBrowser) { return }
    Start-Job -ScriptBlock {
        param($health, $app)
        for ($i = 0; $i -lt 40; $i++) {
            try {
                $resp = Invoke-WebRequest -Uri $health -UseBasicParsing -TimeoutSec 2
                if ($resp.StatusCode -eq 200) {
                    Start-Process $app
                    return
                }
            } catch {
                Start-Sleep -Milliseconds 300
            }
        }
    } -ArgumentList $HealthUrl, $AppUrl | Out-Null
}

if ($Dev) {
    Write-Host "Starting ZeBacklog in Dev Mode (hot reload)..." -ForegroundColor Cyan
    if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
        Push-Location $FrontendDir
        try { npm install } finally { Pop-Location }
    }

    $BackendProc = Start-Process -FilePath $VenvPython `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000" `
        -WorkingDirectory $BackendDir `
        -NoNewWindow -PassThru

    try {
        Open-WhenReady -HealthUrl "http://127.0.0.1:8000/api/health" -AppUrl "http://localhost:5173"
        Write-Host "App URL: http://localhost:5173  (Press Ctrl+C to stop both servers)" -ForegroundColor Green
        Push-Location $FrontendDir
        try {
            npm run dev
        } finally {
            Pop-Location
        }
    } finally {
        if ($BackendProc -and -not $BackendProc.HasExited) {
            Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
        }
    }
    exit 0
}

# Default: single-server mode (FastAPI serves built frontend + API on port 8000)
$NeedsBuild = $Rebuild -or (-not (Test-Path $DistIndex))
if (-not $NeedsBuild) {
    $DistTime = (Get-Item $DistIndex).LastWriteTimeUtc
    $LatestSrc = Get-ChildItem -Path (Join-Path $FrontendDir "src") -Recurse -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1
    $HtmlItem = Get-Item (Join-Path $FrontendDir "index.html")
    if (($LatestSrc -and $LatestSrc.LastWriteTimeUtc -gt $DistTime) -or ($HtmlItem.LastWriteTimeUtc -gt $DistTime)) {
        $NeedsBuild = $true
    }
}

if ($NeedsBuild) {
    Write-Host "Building frontend bundle..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    try {
        if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
            npm install
        }
        npm run build
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }
    } finally {
        Pop-Location
    }
}

Open-WhenReady -HealthUrl "http://127.0.0.1:8000/api/health" -AppUrl "http://127.0.0.1:8000"
Write-Host "Starting ZeBacklog at http://127.0.0.1:8000  (Press Ctrl+C to stop)" -ForegroundColor Green

Push-Location $BackendDir
try {
    & $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000
} finally {
    Pop-Location
}
