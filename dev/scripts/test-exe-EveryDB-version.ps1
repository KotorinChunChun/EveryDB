#Requires -Version 7.0
param([Parameter(Mandatory)][string]$Executable,[Parameter(Mandatory)][string]$Version)
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot 'EveryDB.Distribution.psm1') -Force
$info=[Diagnostics.FileVersionInfo]::GetVersionInfo([IO.Path]::GetFullPath($Executable))
$definition=[pscustomobject]@{id='every-db';appId='KotorinToys.EveryDB';version=$Version}
$plan=Get-EveryDBDistributionPlan $definition $info
if($plan.file -cne "EveryDB-$Version-setup.exe" -or $plan.appId -cne 'KotorinToys.EveryDB'){throw '台帳の版・製品IDが変化しました'}
$mismatch=if($Version -eq '0.1.3'){'0.1.3.1'}else{'0.1.3'}
foreach($invalid in @('0.1.3.0','0.1.3.01','0.1.3.65536','0.1.3+1','0.1.3.1.1',$mismatch)){
    $definition.version=$invalid;$rejected=$false
    try{[void](Get-EveryDBDistributionPlan $definition $info)}catch{$rejected=$true}
    if(-not $rejected){throw "不正な版を受け入れました: $invalid"}
}
$definition.version=$Version;$definition.appId='別製品';$rejected=$false
try{[void](Get-EveryDBDistributionPlan $definition $info)}catch{$rejected=$true}
if(-not $rejected){throw '製品ID差し替えを受け入れました'}
Write-Output "PASS: 実EXEの数値版 $Version、製品ID、配布名、不正形式・不一致7ケース"
