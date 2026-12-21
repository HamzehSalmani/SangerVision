#define Product "SangerVision"
#define Home "https://github.com/HamzehSalmani/SangerVision"
[Setup]
AppId=HamzehSalmani.SangerVision
AppName={#Product}
AppVersion={#ReleaseVersion}
AppPublisher=Hamzeh Salmani
AppPublisherURL={#Home}
AppSupportURL={#Home}/issues
AppUpdatesURL={#Home}/releases/latest
VersionInfoVersion={#ReleaseVersion}.0
VersionInfoCompany=Hamzeh Salmani
VersionInfoDescription=SangerVision Setup
DefaultDirName={localappdata}\SangerVision\App
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
WizardImageFile=wizard.bmp
WizardSmallImageFile=badge.bmp
SetupIconFile=source\App\vision\Vision.ico
UninstallDisplayIcon={app}\vision\Vision.ico
UninstallDisplayName=SangerVision
OutputDir=output
OutputBaseFilename=SangerVision-Setup-x64
Compression=lzma2/fast
SolidCompression=yes
DisableWelcomePage=no
DisableReadyPage=no
ShowLanguageDialog=no
CloseApplications=yes
RestartApplications=no
ShowComponentSizes=no
[Messages]
WelcomeLabel1=Welcome to SangerVision
WelcomeLabel2=Review Sanger chromatograms in your browser with a local analysis service.%n%nSetup will install SangerVision {#ReleaseVersion} for your Windows account. Save open projects and close any running copy before updating.%n%nFor Research Use Only (RUO). Not intended for clinical diagnosis. All results require independent expert verification.
FinishedHeadingLabel=SangerVision is ready
FinishedLabel=Open SangerVision from the Start menu. Your default browser will display the local workspace.%n%nYour saved projects and reference data stay on this computer.
[Tasks]
Name: desktopicon; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts"
[Files]
Source: "source\App\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{userprograms}\SangerVision"; Filename: "{app}\python\pythonw.exe"; Parameters: "-I -B vision\start.py"; WorkingDir: "{app}"; IconFilename: "{app}\vision\Vision.ico"
Name: "{userdesktop}\SangerVision"; Filename: "{app}\python\pythonw.exe"; Parameters: "-I -B vision\start.py"; WorkingDir: "{app}"; IconFilename: "{app}\vision\Vision.ico"; Tasks: desktopicon
[Run]
Filename: "{app}\python\pythonw.exe"; Parameters: "-I -B vision\start.py"; WorkingDir: "{app}"; Description: "Open SangerVision in my browser"; Flags: nowait postinstall skipifsilent
