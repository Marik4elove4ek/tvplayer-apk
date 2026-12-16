Unicode true
!include "LogicLib.nsh"
!include "FileFunc.nsh"
Name "Lupo Player"
OutFile "dist/Lupo-Player-Setup.exe"
Icon "icon.ico"
UninstallIcon "icon.ico"
InstallDir "$LOCALAPPDATA\Programs\Lupo Player"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SilentInstall silent
Section
  nsExec::Exec 'taskkill /F /IM "Lupo Player.exe"'
  Sleep 1500
  SetOutPath "$INSTDIR"
  File /r "dist/win-unpacked/*.*"
  File "icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall Lupo Player.exe"
  CreateShortCut "$DESKTOP\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe" "" "$INSTDIR\icon.ico"
  CreateDirectory "$SMPROGRAMS"
  CreateShortCut "$SMPROGRAMS\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "DisplayName" "Lupo Player"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "DisplayVersion" "1.45.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "UninstallString" '"$INSTDIR\Uninstall Lupo Player.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "DisplayIcon" "$INSTDIR\icon.ico"
  ${GetParameters} $0
  ${GetOptions} $0 "/norun" $1
  ${If} ${Errors}
    Exec '"$INSTDIR\Lupo Player.exe"'
  ${EndIf}
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM "Lupo Player.exe"'
  Sleep 1000
  Delete "$DESKTOP\Lupo Player.lnk"
  Delete "$SMPROGRAMS\Lupo Player.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop"
SectionEnd
