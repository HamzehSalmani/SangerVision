# Install SangerVision

[راهنمای فارسی](INSTALL.fa.md) · [GitHub Releases](https://github.com/HamzehSalmani/SangerVision/releases/latest)

SangerVision opens in your default browser at `http://127.0.0.1:8742/`. Use macOS on Apple Silicon (M-series) or Windows x64 for the desktop packages. See the [source instructions](../README.md#run-from-source) for the open-source edition.

## Verify the download

Download the installer and `SHA256SUMS.txt` from the **same** official [GitHub release](https://github.com/HamzehSalmani/SangerVision/releases/latest). Compare the SHA-256 result with the entry for the exact filename.

**macOS**, in Terminal:

```sh
cd ~/Downloads
shasum -a 256 SangerVision-macOS-arm64.zip
```

**Windows**, in PowerShell:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\SangerVision-Setup-x64.exe" -Algorithm SHA256
```

A matching digest checks the downloaded bytes against that release. If the digest differs, discard the file and download it again from GitHub.

## macOS on Apple Silicon

1. Extract `SangerVision-macOS-arm64.zip`, move **SangerVision.app** to **Applications**, then double-click the app.
2. If macOS cannot verify the developer, dismiss the alert. This package does not have an Apple Developer ID certificate or notarization.
3. If you have verified the download and trust the source, open **System Settings → Privacy & Security** and scroll to the message for **SangerVision.app**.
4. If **Open Anyway** is available for this app, select it and confirm **Open**. The workspace opens in the default browser.

If macOS reports malware, or a managed Mac disallows the app, stop and contact the administrator. See the illustrated [Apple guide to opening an unnotarized app](https://support.apple.com/en-us/102445).

## Windows x64

1. Run the verified `SangerVision-Setup-x64.exe`. The wizard installs for the current account and offers a desktop shortcut.
2. The installer is unsigned. If Microsoft Defender SmartScreen displays **Windows protected your PC** for an unrecognized app, use **More info** to check the displayed filename. If it matches and you trust the verified download, select **Run anyway** when that option is offered.
3. In the wizard, select **Install** and then **Finish**. Use **SangerVision** in the Start menu to open it again. You can also use the desktop shortcut if you selected it.

If Windows reports malware, the PC is managed, or Smart App Control blocks the installer without a continuation option, stop and contact the administrator. [Microsoft SmartScreen guidance](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) · [Smart App Control FAQ](https://support.microsoft.com/en-gb/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)

The Windows ZIP is also available for the legacy `Install.cmd` workflow. To use it, verify the ZIP’s own checksum, extract all files and run `Install.cmd` from the extracted folder under the same Windows account.

## First launch

The guided tour introduces file import and reference selection, then continues after you open a read. You can skip it and return through **Settings → Replay guided tour**. [Review your first trace](../README.md#review-your-first-trace)

## Update or uninstall

- **Update** · Save your work and close the current SangerVision session and background app before replacing the Mac app or running a new Windows installer. Install a Windows update under the same account, including when upgrading from `Install.cmd`.
  If an interactive Windows installer detects that SangerVision is still running, save your work and confirm that Setup can close the app and continue. Windows Setup replaces the previous installation in place.
  If the Mac app detects an older SangerVision service after replacement, save your work and choose **Close Older Version and Continue**.
- **Uninstall** · Remove `SangerVision.app` from Applications on macOS or use **Settings → Apps → Installed apps** on Windows.
- **Local data** · Back up `~/Library/Application Support/SangerVision` on macOS or `%LOCALAPPDATA%\SangerVision` on Windows before updating. These folders hold user data and references separately from the application.
