#!/usr/bin/env node
// The unpacked Microsoft Store package of a web app on this site, laid out as PWABuilder's modern package is (a manifest
// that starts Edge, icons, no program), for .github/workflows/store-package.yml to pack with the Windows SDK.
//   node scripts/store-package.mjs <options.json> <folder>     options: the body PWABuilder's /msix/generatezip takes
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EDGE = 'Microsoft.MicrosoftEdge.Stable_8wekyb3d8bbwe!MSEDGE';
const SCALES = [100, 125, 150, 200, 400];
const TARGETS = [16, 20, 24, 30, 32, 36, 40, 44, 48, 60, 64, 72, 80, 96, 256];
const TILES = { StoreLogo: [50, 50], Square44x44Logo: [44, 44], SmallTile: [71, 71], Square150x150Logo: [150, 150], Wide310x150Logo: [310, 150], LargeTile: [310, 310], SplashScreen: [620, 300] };
const xml = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const sha256 = b => createHash('sha256').update(b).digest();

/** Edge's app id: the manifest id (resolved against the start page's origin) hashed twice, 16 bytes in the letters a-p. */
export function appId(manifest, manifestUrl) {
  const start = new URL(manifest.start_url, manifestUrl);
  const id = new URL(manifest.id ?? start.href, start.origin).href;
  return [...sha256(sha256(id)).toString('hex').slice(0, 32)].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

/** @returns {{ file: string, width: number, height: number }[]} the icons no taller than the picture they are made from */
export function icons(source) {
  const tiles = Object.entries(TILES).flatMap(([name, [w, h]]) => SCALES.map(s => ({ file: `${name}.scale-${s}.png`, width: Math.floor(w * s / 100), height: Math.floor(h * s / 100) })));
  const targets = ['', 'altform-unplated_', 'altform-lightunplated_'].flatMap(form => TARGETS.map(t => ({ file: `Square44x44Logo.${form}targetsize-${t}.png`, width: t, height: t })));
  return [...tiles, ...targets].filter(i => i.height <= source);
}

export function appxManifest(o) {
  const run = `--app-id=${appId(o.manifest, o.manifestUrl)} --ip-edge-aumid=${EDGE} --app-fallback-url=${o.url} --display-mode=${o.manifest.display ?? 'standalone'} --windows-store-app`;
  const name = xml(o.name);
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3" xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap uap3 rescap">
  <Identity Name="${xml(o.packageId)}" Publisher="${xml(o.publisher.commonName)}" Version="${xml(o.version)}.0" ProcessorArchitecture="neutral"/>
  <Properties>
    <DisplayName>${name}</DisplayName>
    <PublisherDisplayName>${xml(o.publisher.displayName)}</PublisherDisplayName>
    <Logo>Images\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.19041.0"/>
    <TargetDeviceFamily Name="Windows.Holographic" MinVersion="10.0.19041.0" MaxVersionTested="10.0.19041.0"/>
    <uap10:HostRuntimeDependency Name="Microsoft.MicrosoftEdge.Stable" Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US" MinVersion="1.0.0.0"/>
  </Dependencies>
  <Resources>
${o.resourceLanguage.split(',').map(l => `    <Resource Language="${xml(l.trim())}"/>`).join('\n')}
  </Resources>
  <Applications>
    <Application Id="App" uap10:HostId="PWA" uap10:Parameters="${xml(run)}">
      <uap:VisualElements DisplayName="${name}" Description="${xml(o.manifest.description ?? o.name)}" BackgroundColor="transparent" Square150x150Logo="Images\\Square150x150Logo.png" Square44x44Logo="Images\\Square44x44Logo.png">
        <uap:DefaultTile Square71x71Logo="Images\\SmallTile.png" Wide310x150Logo="Images\\Wide310x150Logo.png" Square310x310Logo="Images\\LargeTile.png">
          <uap:ShowNameOnTiles>
            <uap:ShowOn Tile="square150x150Logo"/>
            <uap:ShowOn Tile="wide310x150Logo"/>
            <uap:ShowOn Tile="square310x310Logo"/>
          </uap:ShowNameOnTiles>
        </uap:DefaultTile>
      </uap:VisualElements>
      <Extensions>
        <uap3:Extension Category="windows.appExtension">
          <uap3:AppExtension Name="microsoft.store.edgePWA" Id="MicrosoftEdge" DisplayName="Microsoft Edge" Description="Microsoft Edge" PublicFolder="Public"/>
        </uap3:Extension>
        <uap3:Extension Category="windows.appExtension">
          <uap3:AppExtension Name="com.ms.webapp.internals.4" Id="${xml(o.packageId)}" PublicFolder="Public" DisplayName="Edge External WebApp Internals" Description="${xml(`parameters?${run};profile-directory?Default;start-url?${o.url}`)}"/>
        </uap3:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust"/>
  </Capabilities>
</Package>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: sharp } = await import('sharp');
  const o = JSON.parse(fs.readFileSync(process.argv[2], 'utf-8'));
  const out = process.argv[3];
  const res = await fetch(o.images.baseImage);
  if (!res.ok) throw new Error(`${o.images.baseImage}: ${res.status}`);
  const icon = Buffer.from(await res.arrayBuffer());
  const { height } = await sharp(icon).metadata();
  fs.mkdirSync(path.join(out, 'Images'), { recursive: true });
  fs.writeFileSync(path.join(out, 'AppxManifest.xml'), appxManifest(o));
  for (const i of icons(height)) {
    await sharp(icon).resize(i.width, i.height, { fit: 'contain', background: '#0000' }).png().toFile(path.join(out, 'Images', i.file));
  }
  console.log(`${out}: ${appId(o.manifest, o.manifestUrl)}, ${icons(height).length} icons from ${height} px`);
}
