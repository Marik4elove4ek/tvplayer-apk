Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
Name "Lupo Player"
OutFile "Lupo-Player-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Lupo Player"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "icon.ico"
UninstallIcon "icon.ico"
BrandingText "Lupo Player"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Lupo Player.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Run Lupo Player"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Hebrew"

Function .onInit
  IfSilent 0 +2
  Sleep 2500
FunctionEnd
Function .onInstSuccess
  IfSilent 0 done
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/norun" $R1
  IfErrors 0 done
  Exec '"$INSTDIR\Lupo Player.exe"'
  done:
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\locales"
  File /r "dist\Lupo Player\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe"
  CreateDirectory "$SMPROGRAMS\Lupo Player"
  CreateShortcut "$SMPROGRAMS\Lupo Player\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LupoPlayer" "DisplayName" "Lupo Player"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LupoPlayer" "DisplayIcon" "$INSTDIR\Lupo Player.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LupoPlayer" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LupoPlayer" "UninstallString" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Lupo Player.lnk"
  RMDir /r "$SMPROGRAMS\Lupo Player"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LupoPlayer"
  RMDir /r "$INSTDIR"
SectionEnd
