# MI RADAR XAUUSD — herramientas/servidor-local.ps1
# Servidor mínimo, solo en esta computadora (localhost), para ver las pruebas
# en el navegador de Claude. Usted no lo necesita: puede abrir pruebas.html con doble clic.
param([int]$Puerto = 8765)
$raiz = Split-Path -Parent $PSScriptRoot
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Puerto/")
$listener.Start()
Write-Host "Sirviendo $raiz en http://localhost:$Puerto/"
$tipos = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.css' = 'text/css; charset=utf-8' }
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  if ($ctx.Request.HttpMethod -eq 'OPTIONS') {
    $ctx.Response.Headers.Add('Access-Control-Allow-Origin', 'https://es.tradingview.com')
    $ctx.Response.Headers.Add('Access-Control-Allow-Private-Network', 'true')
    $ctx.Response.StatusCode = 204
    $ctx.Response.Close()
    continue
  }
  $ruta = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
  if ($ruta -eq '') { $ruta = 'pruebas/pruebas.html' }
  $archivo = [System.IO.Path]::GetFullPath((Join-Path $raiz $ruta))
  if ($archivo.StartsWith($raiz) -and (Test-Path $archivo -PathType Leaf)) {
    $bytes = [System.IO.File]::ReadAllBytes($archivo)
    $ext = [System.IO.Path]::GetExtension($archivo)
    $ctx.Response.ContentType = $(if ($tipos[$ext]) { $tipos[$ext] } else { 'application/octet-stream' })
    $ctx.Response.Headers.Add('Cache-Control', 'no-store')
    # Solo para pruebas de Claude: deja que la pestaña de TradingView lea estos archivos locales.
    $ctx.Response.Headers.Add('Access-Control-Allow-Origin', 'https://es.tradingview.com')
    $ctx.Response.Headers.Add('Access-Control-Allow-Private-Network', 'true')
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $ctx.Response.StatusCode = 404
  }
  $ctx.Response.Close()
}
