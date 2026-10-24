Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
SilentInstall silent
OutFile "ATAARates.exe"
Name "ATAA Rates"

!include "LogicLib.nsh"

Section "Main"
  SetOutPath "$EXEDIR"
  
  ; Start node backend silently in the background
  ExecShell "" "$EXEDIR\runtime\node.exe" "dist\server.cjs" SW_HIDE
  
  ; Give backend 800ms to start
  Sleep 800
  
  ; Open in clean app window using Microsoft Edge (available on all Win 10 & 11)
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  ${If} $0 != ""
  ${AndIf} ${FileExists} $0
    ExecShell "" "$0" "--app=http://localhost:3000 --window-size=1280,800" SW_SHOWNORMAL
  ${ElseIf} ${FileExists} "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
    ExecShell "" "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe" "--app=http://localhost:3000 --window-size=1280,800" SW_SHOWNORMAL
  ${ElseIf} ${FileExists} "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe"
    ExecShell "" "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe" "--app=http://localhost:3000 --window-size=1280,800" SW_SHOWNORMAL
  ${Else}
    ExecShell "open" "http://localhost:3000"
  ${EndIf}
SectionEnd
