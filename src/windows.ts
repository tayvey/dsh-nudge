import { execFile } from 'node:child_process'
import { win32 } from 'node:path'
import type { Output } from './settings.js'

// A single short chime. Scale the PCM samples, leaving the Windows mixer alone.
export function chime(volume: number): Buffer {
  const rate = 22050
  const frames = Math.round(rate * 0.45)
  const wav = Buffer.alloc(44 + frames * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20) // PCM
  wav.writeUInt16LE(1, 22) // mono
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(frames * 2, 40)
  const peak = 26000 * Math.max(0, Math.min(volume, 100)) / 100
  for (let i = 0; i < frames; i++) {
    const t = i / rate
    const envelope = Math.min(1, t / 0.008, (frames - 1 - i) / 440) * Math.exp(-8 * t)
    const phase = 2 * Math.PI * 880 * t
    const sample = 0.8 * Math.sin(phase) + 0.2 * Math.sin(1.5 * phase)
    wav.writeInt16LE(Math.round(peak * envelope * sample), 44 + i * 2)
  }
  return wav
}

// The script is constant. Pipe data separately as ASCII so Windows PowerShell
// 5.1 can decode Unicode text even with a non-UTF-8 console code page.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))
$data = ConvertFrom-Json -InputObject $json
$failed = $false
if ($data.wave) {
  try {
    $stream = [IO.MemoryStream]::new([Convert]::FromBase64String($data.wave))
    $player = [System.Media.SoundPlayer]::new($stream)
    $player.PlaySync()
  } catch {
    [Console]::Error.WriteLine('Sound playback failed: ' + $_.Exception.Message)
    $failed = $true
  } finally {
    if ($player) { $player.Dispose() }
    if ($stream) { $stream.Dispose() }
  }
}
if ($data.toast) {
  try {
    $null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime]
    $null = [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType=WindowsRuntime]
    $doc = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType=WindowsRuntime]::new()
    # Single quotes survive the Windows command-line argument parser.
    $doc.LoadXml('<toast><visual><binding template=''ToastGeneric''><text/><text/></binding></visual><audio silent=''true''/></toast>')
    $nodes = $doc.GetElementsByTagName('text')
    $null = $nodes[0].AppendChild($doc.CreateTextNode($data.toast.title))
    $null = $nodes[1].AppendChild($doc.CreateTextNode($data.toast.body))
    $toast = [Windows.UI.Notifications.ToastNotification]::new($doc)
    $toast.ExpirationTime = [DateTimeOffset]::Now.AddMinutes(5)
    try {
      $app = Get-StartApps -Name 'DSH*' |
        Where-Object { $_.Name -eq 'DSH NEXT' -or $_.Name -eq 'DSH' } |
        Select-Object -First 1 -ExpandProperty AppID
    } catch { $app = $null }
    if (!$app) { $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe' }
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show($toast)
  } catch {
    [Console]::Error.WriteLine('Windows notification failed: ' + $_.Exception.Message)
    $failed = $true
  }
}
if ($failed) { exit 1 }
`

export function windowsRequest({ volume, toast }: Output) {
  const wave = volume > 0 ? chime(volume).toString('base64') : undefined
  const input = Buffer.from(JSON.stringify({ wave, toast }), 'utf8').toString('base64')
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script]
  return { args, input }
}

export async function notifyWindows(output: Output, signal: AbortSignal): Promise<void> {
  if (signal.aborted || (!output.toast && output.volume <= 0)) return
  const windows = process.platform === 'win32'
  if (!windows && !process.env.WSL_DISTRO_NAME && !process.env.WSL_INTEROP) return
  const exe = windows
    ? win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    : 'powershell.exe'
  const { args, input } = windowsRequest(output)
  await new Promise<void>((resolve, reject) => {
    const child = execFile(exe, args, { windowsHide: true, timeout: 15000, signal }, (error, _, stderr) => {
      if (error) reject(new Error(stderr.trim() || error.code?.toString() || 'Windows helper failed'))
      else resolve()
    })
    child.stdin?.on('error', reject)
    child.stdin?.end(input)
  })
}
