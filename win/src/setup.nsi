Unicode true
; Номер версии: makensis -DVER=1.53.0 setup.nsi
!ifndef VER
  !error "VER is not set: makensis -DVER=<version> setup.nsi"
!endif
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
; 24.12: сначала ждём, пока Lupo закроется сам (до 15 секунд), и только потом закрываем принудительно.
; Полный путь к системным программам: подложенный рядом с установщиком файл с тем же именем не запустится
Function WaitLupo
  StrCpy $R2 0
  wl_loop:
    nsExec::ExecToStack '"$SYSDIR\cmd.exe" /c ""$SYSDIR\tasklist.exe" /FI "IMAGENAME eq Lupo Player.exe" /NH | "$SYSDIR\find.exe" /I "Lupo Player.exe""'
    Pop $R3
    Pop $R4
    StrCmp $R3 "0" 0 wl_gone
    IntOp $R2 $R2 + 1
    IntCmp $R2 30 wl_kill 0 wl_kill
    Sleep 500
    Goto wl_loop
  wl_kill:
  wl_gone:
    ; Уже закрылся — команда ничего не делает; проверка выше не сработала — закрываем, как раньше
    nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "Lupo Player.exe"'
    Sleep 1500
FunctionEnd
Section
  Sleep 1000
  Call WaitLupo
  SetOutPath "$INSTDIR"
  File /r "dist/win-unpacked/*.*"
  File "icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall Lupo Player.exe"
  CreateShortCut "$DESKTOP\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe" "" "$INSTDIR\icon.ico"
  CreateDirectory "$SMPROGRAMS"
  CreateShortCut "$SMPROGRAMS\Lupo Player.lnk" "$INSTDIR\Lupo Player.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "DisplayName" "Lupo Player"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop" "DisplayVersion" "${VER}"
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
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "Lupo Player.exe"'
  Sleep 1000
  Delete "$DESKTOP\Lupo Player.lnk"
  Delete "$SMPROGRAMS\Lupo Player.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.lupoplayer.desktop"
SectionEnd
