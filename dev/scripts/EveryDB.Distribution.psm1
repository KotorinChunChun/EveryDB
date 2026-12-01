# 署名・導入・公開を実行せず、共通配布の製品識別と数値版を照合する。
function Get-EveryDBDistributionPlan {
    param([Parameter(Mandatory)]$Definition,[Parameter(Mandatory)][Diagnostics.FileVersionInfo]$ExecutableInfo)
    $version=$Definition.version
    if($Definition.id -cne 'every-db' -or $Definition.appId -cne 'KotorinToys.EveryDB' -or
       $version -isnot [string] -or $version -cnotmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.([1-9]\d*))?$' -or
       @($version.Split('.') | Where-Object { [double]$_ -gt 65535 }).Count){throw 'EveryDBの製品識別または版が不正です'}
    $actual="$($ExecutableInfo.FileMajorPart).$($ExecutableInfo.FileMinorPart).$($ExecutableInfo.FileBuildPart)"
    if($ExecutableInfo.FilePrivatePart -gt 0){$actual+=".$($ExecutableInfo.FilePrivatePart)"}
    if($ExecutableInfo.ProductName -cne 'EveryDB' -or $actual -cne $version){throw 'EveryDBのEXEと配布定義が一致しません'}
    [pscustomobject]@{version=$version;appId=$Definition.appId;file="EveryDB-$version-setup.exe"}
}
Export-ModuleMember -Function Get-EveryDBDistributionPlan
