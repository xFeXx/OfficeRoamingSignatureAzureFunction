param(
  [Parameter(Mandatory=$true)]
  [string]$RequestBodyJson
)

try {
  $data = $RequestBodyJson | ConvertFrom-Json
} catch {
  throw "Invalid JSON body."
}

$upn = $data.upn
if ([string]::IsNullOrWhiteSpace($upn)) { throw "Missing 'upn'." }

$delete = $false
if ($data.PSObject.Properties.Name -contains 'delete') { $delete = [bool]$data.delete }

$AppId     = Get-AutomationVariable -Name 'EXO_AppId'
$Org       = Get-AutomationVariable -Name 'EXO_Organization'   # <tenant>.onmicrosoft.com
$CertThumb = Get-AutomationVariable -Name 'EXO_CertThumb'

Import-Module ExchangeOnlineManagement -ErrorAction Stop
Connect-ExchangeOnline -AppId $AppId -Organization $Org -CertificateThumbprint $CertThumb -ShowBanner:$false

try {
  if ($delete) {
    Set-MailboxMessageConfiguration -Identity $upn `
      -SignatureHtml "" `
      -SignatureText "" `
      -AutoAddSignature:$false
    Write-Output "Signature removed for $upn"
  } else {
    $html = [string]$data.signatureHtml
    $txt  = [string]$data.signatureText
    $auto = [bool]$data.autoAddSignature

    Set-MailboxMessageConfiguration -Identity $upn `
      -SignatureHtml $html `
      -SignatureText $txt `
      -AutoAddSignature:$auto
    Write-Output "Signature updated for $upn"
  }
}
finally {
  Disconnect-ExchangeOnline -Confirm:$false
}