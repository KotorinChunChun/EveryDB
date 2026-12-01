#Requires -Version 7.0
<# 共通Innoを使用し、本体・保守・アンインストーラー・setupに開発者署名を付ける。 #>
param([Parameter(Mandatory)][string]$Payload,[Parameter(Mandatory)][string]$ParentSource,[Parameter(Mandatory)][string]$Output)
$ErrorActionPreference='Stop'
$repo=Split-Path (Split-Path $PSScriptRoot)
$ParentSource=[IO.Path]::GetFullPath($ParentSource)
$Payload=[IO.Path]::GetFullPath($Payload)
$packageRoot=[IO.Path]::GetFullPath((Join-Path $ParentSource 'artifacts/packages'))+[IO.Path]::DirectorySeparatorChar
if(-not $Payload.StartsWith($packageRoot,[StringComparison]::OrdinalIgnoreCase)){throw '署名対象は固定ソースから生成したpackages配下に限定します'}
if(@(Get-ChildItem -LiteralPath $Payload -Recurse -Force | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count){throw '配布物に再解析ポイントがあります'}
Import-Module (Join-Path $PSScriptRoot 'EveryDB.Distribution.psm1') -Force
$definition=Get-Content (Join-Path $Payload 'tool.json') -Raw | ConvertFrom-Json
$plan=Get-EveryDBDistributionPlan $definition ([Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $Payload 'EveryDB.exe')))
$compiler=Join-Path $ParentSource 'artifacts/dependencies/inno-7.1.0/ISCC.exe'
$common=Join-Path $ParentSource 'installers/product.iss'
$signTool='C:/Program Files (x86)/Windows Kits/10/bin/10.0.26100.0/x64/signtool.exe'
foreach($file in @($compiler,$common,$signTool)){if(-not(Test-Path -LiteralPath $file -PathType Leaf)){throw "必要な配布ツールがありません: $file"}}
$thumb='475BABC3C3D1E871D90503D45CC5236216D85EE8'
$certificate=@(Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Thumbprint -ceq $thumb -and $_.Subject -ceq 'CN=KotorinChunChun' -and $_.HasPrivateKey -and $_.NotBefore -le (Get-Date) -and $_.NotAfter -gt (Get-Date) })
if($certificate.Count -ne 1){throw '採用済み開発者証明書がありません'}
New-Item -ItemType Directory -Path $Output -Force | Out-Null
$records=@()
function Assert-DeveloperSignature([string]$File){
    & $signTool verify /pa /all /tw $File | Out-Host
    if($LASTEXITCODE){throw "署名検証失敗: $File"}
    $signature=Get-AuthenticodeSignature -LiteralPath $File
    if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -cne $thumb -or -not $signature.TimeStamperCertificate){throw "発行元または時刻印の不一致: $File"}
    return [ordered]@{file=[IO.Path]::GetFileName($File);sha256=(Get-FileHash $File).Hash.ToLowerInvariant();status='Valid';publisher=$signature.SignerCertificate.Subject;thumbprint=$thumb;timestamped=$true}
}
$owned=@((Join-Path $Payload 'EveryDB.exe'))+@(Get-ChildItem -LiteralPath $Payload -Filter KotorinToys.Maintenance.exe -Recurse -File | Select-Object -ExpandProperty FullName)
if($owned.Count -lt 2){throw '保守用EXEがありません'}
foreach($file in $owned){
    $signature=Get-AuthenticodeSignature -LiteralPath $file
    if($signature.Status -eq 'NotSigned'){
        & $signTool sign /sha1 $thumb /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 $file | Out-Host
        if($LASTEXITCODE){throw '署名に失敗しました'}
    }
    $records+=Assert-DeveloperSignature $file
}
$signedOutput=Join-Path $Output 'signed-uninstaller';New-Item -ItemType Directory -Path $signedOutput -Force | Out-Null
$command='$q{0}$q sign /sha1 {1} /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 $f' -f $signTool,$thumb
$wrapper=Join-Path $repo 'dev/installer/everydb-managed.iss'
& $compiler "--signtool=developer=$command" "--define=CommonInstaller=$common" '--define=ProductName=EveryDB' '--define=ProductAppId=KotorinToys.EveryDB' "--define=ProductVersion=$($definition.version)" "--define=Payload=$Payload" "--define=OutputDirectory=$Output" "--define=SignedOutput=$signedOutput" $wrapper 2>&1 | Tee-Object (Join-Path $Output 'EveryDB-compile.log') | Out-Host
if($LASTEXITCODE){throw '署名付きインストーラーの生成に失敗しました'}
$setup=Join-Path $Output $plan.file
$records+=Assert-DeveloperSignature $setup
[ordered]@{publisher='CN=KotorinChunChun';selfSigned=$true;algorithm='SHA256';rfc3161=$true;files=$records} | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $Output 'EveryDB-signatures.json') -Encoding utf8
Write-Output $setup
