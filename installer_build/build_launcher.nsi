Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
SilentInstall silent
OutFile "ATAA Rates.exe"
Name "ATAA Rates"
Icon "app.ico"

!include "LogicLib.nsh"

Section "Main"
  ; Set working directory to installation folder
  SetOutPath "$EXEDIR"
  
  ; 1. Launch node engine cleanly in background using ExecShell with SW_HIDE
  ${If} ${FileExists} "$EXEDIR\runtime\node.exe"
  ${AndIf} ${FileExists} "$EXEDIR\dist\server.cjs"
    ExecShell "open" "$EXEDIR\runtime\node.exe" '"$EXEDIR\dist\server.cjs"' SW_HIDE
  ${ElseIf} ${FileExists} "$EXEDIR\dist\server.cjs"
    ExecShell "open" "node.exe" '"$EXEDIR\dist\server.cjs"' SW_HIDE
  ${EndIf}
  
  ; 2. Wait 4500ms for backend server to bind port 3000 (allows Defender scan time on first boot)
  Sleep 4500
  
  ; 3. Check for Microsoft Edge App Mode or Chrome or Default Browser
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  ${If} $0 != ""
  ${AndIf} ${FileExists} $0
    ExecShell "open" "$0" "--app=http://127.0.0.1:3000 --window-size=1300,850" SW_SHOWNORMAL
  ${ElseIf} ${FileExists} "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
    ExecShell "open" "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe" "--app=http://127.0.0.1:3000 --window-size=1300,850" SW_SHOWNORMAL
  ${ElseIf} ${FileExists} "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe"
    ExecShell "open" "$PROGRAMFILES\Microsoft\Edge\Application\msedge.exe" "--app=http://127.0.0.1:3000 --window-size=1300,850" SW_SHOWNORMAL
  ${Else}
    ; Fallback: Open in system default browser with direct loopback IP
    ExecShell "open" "http://127.0.0.1:3000"
  ${EndIf}
SectionEnd
