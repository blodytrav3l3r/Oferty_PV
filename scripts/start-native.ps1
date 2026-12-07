param(
    [switch]$Watch,
    [switch]$StartTestDatabase
)

$ErrorActionPreference = 'Stop'

$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$cluster = $null
$pgCtl = $null
$startedPostgresHere = $false
$postgresStartupTimeoutSeconds = 300
$exitCode = 1
$previousValues = @{
    DATABASE_URL = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
    HOST = [Environment]::GetEnvironmentVariable('HOST', 'Process')
    PORT = [Environment]::GetEnvironmentVariable('PORT', 'Process')
    NODE_ENV = [Environment]::GetEnvironmentVariable('NODE_ENV', 'Process')
    APP_COMMIT_SHA = [Environment]::GetEnvironmentVariable('APP_COMMIT_SHA', 'Process')
    APP_GIT_BRANCH = [Environment]::GetEnvironmentVariable('APP_GIT_BRANCH', 'Process')
    POSTGRES_TEST_PORT = [Environment]::GetEnvironmentVariable('POSTGRES_TEST_PORT', 'Process')
    POSTGRES_TEST_URL = [Environment]::GetEnvironmentVariable('POSTGRES_TEST_URL', 'Process')
}

function Find-NativePostgresRoot {
    param([string]$RepositoryRoot)

    $performanceRoot = Join-Path $RepositoryRoot 'data\perf'
    if (-not (Test-Path -LiteralPath $performanceRoot)) {
        throw 'Native PostgreSQL setup was not found under data\perf.'
    }

    $candidates = @(
        Get-ChildItem -LiteralPath $performanceRoot -Directory -Filter 'sok-native-pg18-*' |
            Where-Object {
                (Test-Path (Join-Path $_.FullName 'cluster-native\PG_VERSION')) -and
                (Test-Path (Join-Path $_.FullName 'runtime\pgsql\bin\pg_ctl.exe')) -and
                (Test-Path (Join-Path $_.FullName 'native-db-password.txt'))
            } |
            Sort-Object Name -Descending
    )

    if ($candidates.Count -eq 0) {
        throw 'Native PostgreSQL 18 is not installed. Install the local PostgreSQL setup first.'
    }

    return $candidates[0].FullName
}

function Find-AvailableAppPort {
    for ($port = 3000; $port -le 3100; $port++) {
        $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        $probe.ExclusiveAddressUse = $true
        try {
            $probe.Start()
            return $port
        } catch [System.Net.Sockets.SocketException] {
            if ($_.Exception.SocketErrorCode -notin @(
                    [System.Net.Sockets.SocketError]::AddressAlreadyInUse,
                    [System.Net.Sockets.SocketError]::AccessDenied
                )) {
                throw
            }
        } finally {
            $probe.Stop()
        }
    }

    throw 'No free application port is available between 3000 and 3100.'
}

function Find-NativePostgresPort {
    for ($port = 55432; $port -le 55532; $port++) {
        $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        $probe.ExclusiveAddressUse = $true
        try {
            $probe.Start()
            return $port
        } catch [System.Net.Sockets.SocketException] {
            if ($_.Exception.SocketErrorCode -notin @(
                    [System.Net.Sockets.SocketError]::AddressAlreadyInUse,
                    [System.Net.Sockets.SocketError]::AccessDenied
                )) {
                throw
            }
        } finally {
            $probe.Stop()
        }
    }

    throw 'No free native PostgreSQL port is available between 55432 and 55532.'
}

function Read-NativePostgresPort {
    param([string]$Cluster)

    $pidFile = Join-Path $Cluster 'postmaster.pid'
    $pidLines = Get-Content -LiteralPath $pidFile -TotalCount 4
    $port = 0
    if ($pidLines.Count -lt 4 -or -not [int]::TryParse($pidLines[3], [ref]$port)) {
        throw 'Could not read the native PostgreSQL port from postmaster.pid.'
    }

    if ($port -lt 1 -or $port -gt 65535) {
        throw 'The native PostgreSQL port in postmaster.pid is outside the valid range.'
    }

    return $port
}

function Wait-PostgresReady {
    param(
        [string]$PgIsReady,
        [int]$Port,
        [int]$TimeoutSeconds = 60
    )

    for ($attempt = 0; $attempt -lt ($TimeoutSeconds * 2); $attempt++) {
        & $PgIsReady --host=127.0.0.1 "--port=$Port" *> $null
        if ($LASTEXITCODE -eq 0) {
            return $true
        }
        Start-Sleep -Milliseconds 500
    }

    return $false
}

function Start-TestDatabase {
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
        throw 'Docker Desktop is required by start-dev.bat to run the isolated PostgreSQL test database.'
    }

    & docker.exe info *> $null
    if ($LASTEXITCODE -ne 0) {
        throw 'Docker is not running. Start Docker Desktop and retry start-dev.bat.'
    }

    & docker.exe compose -f docker-compose.postgres-test.yml config --quiet
    if ($LASTEXITCODE -ne 0) {
        throw 'PostgreSQL test database configuration is invalid. Check POSTGRES_TEST_* in .env.'
    }

    $runningContainer = & docker.exe compose -f docker-compose.postgres-test.yml ps --status running --quiet postgres-test
    if ($LASTEXITCODE -eq 0 -and $runningContainer) {
        & docker.exe compose -f docker-compose.postgres-test.yml up -d --wait
        if ($LASTEXITCODE -eq 0) {
            & node.exe scripts/postgres-test-url.cjs
            if ($LASTEXITCODE -eq 0) {
                Write-Host 'Reusing the running PostgreSQL test database.'
                return
            }
        }
    }

    $started = $false
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $portConfigJson = & node.exe scripts/postgres-test-url.cjs --prepare-port
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not select a local port for the PostgreSQL test database. Check POSTGRES_TEST_* in .env.'
        }
        $portConfig = ($portConfigJson -join '') | ConvertFrom-Json
        $env:POSTGRES_TEST_PORT = [string]$portConfig.port
        $env:POSTGRES_TEST_URL = [string]$portConfig.url
        if ($portConfig.changed) {
            Write-Host "Test database port is occupied; using port $($portConfig.port). Local .env test settings were updated."
        }

        & docker.exe compose -f docker-compose.postgres-test.yml config --quiet
        if ($LASTEXITCODE -ne 0) {
            throw 'PostgreSQL test database configuration is invalid. Check POSTGRES_TEST_* in .env.'
        }

        & docker.exe compose -f docker-compose.postgres-test.yml up -d --wait
        if ($LASTEXITCODE -eq 0) {
            $started = $true
            break
        }

        $nextPortConfigJson = & node.exe scripts/postgres-test-url.cjs --prepare-port
        if ($LASTEXITCODE -ne 0) { break }
        $nextPortConfig = ($nextPortConfigJson -join '') | ConvertFrom-Json
        if (-not $nextPortConfig.changed) { break }
        $env:POSTGRES_TEST_PORT = [string]$nextPortConfig.port
        $env:POSTGRES_TEST_URL = [string]$nextPortConfig.url
        Write-Host "Port $($portConfig.port) became occupied; retrying with port $($nextPortConfig.port)."
    }

    if (-not $started) {
        throw 'Could not start the PostgreSQL test database on a free local port.'
    }

    & node.exe scripts/postgres-test-url.cjs
    if ($LASTEXITCODE -ne 0) {
        throw 'PostgreSQL test database is not reachable. Check POSTGRES_TEST_URL in .env.'
    }

    Write-Host "PostgreSQL test database is ready on port $env:POSTGRES_TEST_PORT."
}

try {
    Set-Location -LiteralPath $repoRoot

    $appPort = Find-AvailableAppPort
    if ($appPort -ne 3000) {
        Write-Host "Port 3000 is occupied; using http://localhost:$appPort instead."
    }

    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) {
        throw 'Node.js was not found. Install Node.js before starting S.O.K.'
    }
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
        throw 'npm was not found. Install Node.js with npm before starting S.O.K.'
    }
    if (-not (Test-Path (Join-Path $repoRoot 'node_modules'))) {
        throw 'node_modules is missing. Run npm install first.'
    }
    if ($StartTestDatabase) {
        Start-TestDatabase
    }
    $nativeRoot = Find-NativePostgresRoot -RepositoryRoot $repoRoot
    $cluster = Join-Path $nativeRoot 'cluster-native'
    $pgBin = Join-Path $nativeRoot 'runtime\pgsql\bin'
    $pgCtl = Join-Path $pgBin 'pg_ctl.exe'
    $pgIsReady = Join-Path $pgBin 'pg_isready.exe'
    $passwordFile = Join-Path $nativeRoot 'native-db-password.txt'

    $statusArgs = @('status', "--pgdata=$cluster")
    & $pgCtl @statusArgs *> $null
    $targetClusterRunning = $LASTEXITCODE -eq 0
    $postgresPort = 55432
    if ($targetClusterRunning) {
        $postgresPort = Read-NativePostgresPort -Cluster $cluster
    }
    & $pgIsReady --host=127.0.0.1 "--port=$postgresPort" *> $null
    $postgresReady = $LASTEXITCODE -eq 0

    if ($postgresReady -and -not $targetClusterRunning) {
        throw "Port $postgresPort belongs to another PostgreSQL server. No database was changed."
    }

    if (-not $postgresReady -and $targetClusterRunning) {
        if (-not (
            Wait-PostgresReady -PgIsReady $pgIsReady -Port $postgresPort -TimeoutSeconds $postgresStartupTimeoutSeconds
        )) {
            throw 'The native PostgreSQL cluster is running but not accepting connections.'
        }
    }

    if (-not $postgresReady -and -not $targetClusterRunning) {
        $pidFile = Join-Path $cluster 'postmaster.pid'
        if (Test-Path -LiteralPath $pidFile) {
            $oldPid = [int](Get-Content -LiteralPath $pidFile -TotalCount 1)
            if (Get-Process -Id $oldPid -ErrorAction SilentlyContinue) {
                throw 'The PostgreSQL PID file points to a running process; refusing to remove it.'
            }
            Remove-Item -LiteralPath $pidFile
        }

        $postgresPort = Find-NativePostgresPort
        $postgresLogDirectory = Join-Path $env:LOCALAPPDATA 'SOK\native-postgres'
        New-Item -ItemType Directory -Path $postgresLogDirectory -Force | Out-Null
        $postgresLogPath = Join-Path $postgresLogDirectory "$(Split-Path -Path $nativeRoot -Leaf)-host.log"
        $startArgs = @(
            'start',
            "--pgdata=$cluster",
            "--log=$postgresLogPath",
            "--options=-h 127.0.0.1 -p $postgresPort",
            '--wait',
            "--timeout=$postgresStartupTimeoutSeconds"
        )
        & $pgCtl @startArgs
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not start the native PostgreSQL cluster.'
        }
        $startedPostgresHere = $true

        if (-not (
            Wait-PostgresReady -PgIsReady $pgIsReady -Port $postgresPort -TimeoutSeconds $postgresStartupTimeoutSeconds
        )) {
            throw "Native PostgreSQL did not become ready on port $postgresPort."
        }
    }

    $password = (Get-Content -LiteralPath $passwordFile -Raw).Trim()
    if (-not $password) {
        throw 'The local PostgreSQL password file is empty.'
    }

    $escapedPassword = [uri]::EscapeDataString($password)
    $env:DATABASE_URL = "postgresql://sok_dev:$escapedPassword@127.0.0.1:$postgresPort/sok_dev?schema=public"
    $env:HOST = '127.0.0.1'
    $env:PORT = [string]$appPort
    $env:NODE_ENV = 'development'

    $commitInfoScript = Join-Path $repoRoot 'scripts\commit-info.mjs'
    $commitInfoLines = & node.exe $commitInfoScript --batch
    if ($LASTEXITCODE -eq 0) {
        $commitInfo = @{}
        foreach ($line in $commitInfoLines) {
            $parts = $line -split '=', 2
            if ($parts.Count -eq 2) {
                $commitInfo[$parts[0]] = $parts[1]
            }
        }
        $env:APP_COMMIT_SHA = $commitInfo['APP_COMMIT_SHA']
        $env:APP_GIT_BRANCH = $commitInfo['APP_GIT_BRANCH']
        foreach ($key in @('INFO_LOCAL', 'INFO_REMOTE', 'INFO_STATE', 'INFO_DIRTY')) {
            if ($commitInfo.ContainsKey($key)) {
                Write-Host "[INFO] $($commitInfo[$key])"
            }
        }
    } else {
        $env:APP_COMMIT_SHA = 'unknown'
        $env:APP_GIT_BRANCH = 'unknown'
        Write-Host '[WARN] Could not read Git commit metadata; starting local files.'
    }

    if (-not (Test-Path (Join-Path $repoRoot 'generated\prisma-postgres\client.d.ts'))) {
        Write-Host 'Generating Prisma Client...'
        & npx.cmd prisma generate
        if ($LASTEXITCODE -ne 0) {
            throw 'Prisma Client generation failed.'
        }
    }

    & node.exe scripts/check-db.js
    if ($LASTEXITCODE -ne 0) {
        throw 'The local database is not ready. No migrations or seed were run.'
    }

    Write-Host 'Applying pending PostgreSQL migrations before starting S.O.K.'
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) {
        throw 'PostgreSQL migrations failed. S.O.K. was not started.'
    }

    Write-Host "Starting S.O.K. at http://localhost:$appPort. Press Ctrl+C to stop."
    if ($Watch) {
        & npm.cmd run dev
    } else {
        & node.exe -r ts-node/register/transpile-only server.ts
    }
    $exitCode = $LASTEXITCODE
} catch {
    Write-Host "[ERROR] $($_.Exception.Message)"
    $exitCode = 1
} finally {
    foreach ($name in $previousValues.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previousValues[$name], 'Process')
    }

    if ($startedPostgresHere -and $pgCtl -and $cluster) {
        $stopArgs = @('stop', "--pgdata=$cluster", '--mode=fast', '--wait', '--timeout=30')
        & $pgCtl @stopArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Host '[WARN] Native PostgreSQL did not stop cleanly.'
        }
    }
}

exit $exitCode
