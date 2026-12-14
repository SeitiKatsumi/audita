param([switch]$Remover)
$ErrorActionPreference = 'Stop'
$name = 'br.com.audita.navegador'
$dir = Join-Path $env:LOCALAPPDATA 'Audita\Navegador'
$manifest = Join-Path $dir "$name.json"
$launcher = Join-Path $dir 'audita.cmd'
$scriptPath = Join-Path $dir 'host.mjs'
$keys = 'Google\Chrome','Chromium' | ForEach-Object { "HKCU:\Software\$_\NativeMessagingHosts\$name" }

foreach ($key in $keys) {
    if ((Test-Path -LiteralPath $key) -and (Get-Item -LiteralPath $key).GetValue('') -ne $manifest) {
        throw 'Ja existe outro registro deste host. Confira a instalacao anterior.'
    }
}
if ($Remover) {
    foreach ($path in $keys + @($launcher, $scriptPath, $manifest)) {
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    Write-Host 'Ponte da Audita removida do usuario atual.'
    return
}

$node = (Get-Command node.exe -CommandType Application -TotalCount 1).Source
$codex = (Get-Command codex.exe -CommandType Application -TotalCount 1 -ErrorAction SilentlyContinue).Source
if (-not $codex) {
    $package = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
    if ($package) { $codex = Join-Path $package.InstallLocation 'app\resources\codex.exe' }
}
if (-not $codex -or -not (Test-Path -LiteralPath $codex -PathType Leaf)) {
    throw 'Instale o Codex e entre com sua conta antes de continuar.'
}

$null = New-Item -ItemType Directory -Path $dir -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'host.mjs') -Destination $scriptPath -Force
$utf8 = [Text.UTF8Encoding]::new($false)
$command = '@"{0}" "%~dp0host.mjs" "%~1" "{1}"' -f $node.Replace('%','%%'), $codex.Replace('%','%%')
[IO.File]::WriteAllText($launcher, "@echo off`r`n@chcp 65001 >nul 2>&1`r`n$command`r`n", $utf8)
$config = @{
    name = $name
    description = 'Navegador da Audita para advogados'
    path = $launcher
    type = 'stdio'
    allowed_origins = @('chrome-extension://nlbnnflhafnpkkfkkellpeocialdbkoe/')
}
[IO.File]::WriteAllText($manifest, ($config | ConvertTo-Json), $utf8)
foreach ($key in $keys) {
    $null = New-Item -Path $key -Force
    Set-Item -LiteralPath $key -Value $manifest
}
Write-Host 'Ponte da Audita instalada para o usuario atual no Google Chrome e Chromium.'
