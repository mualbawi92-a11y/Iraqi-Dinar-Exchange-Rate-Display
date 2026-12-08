Unicode True
SetCompressor /SOLID lzma
RequestExecutionLevel user

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

; =========================================================================
; General Settings
; =========================================================================
Name "ATAA Rates"
Caption "ATAA Rates Setup - تثبيت نظام أسعار الصرف"
OutFile "../ATAA-Rates-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\ATAA Rates"
InstallDirRegKey HKCU "Software\ATAARates" "InstallDir"

; Application Details
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "ATAA Rates"
VIAddVersionKey "CompanyName" "Ataa Al-Ghari Exchange"
VIAddVersionKey "LegalCopyright" "© 2026 Ataa Al-Ghari Exchange. All rights reserved."
VIAddVersionKey "FileDescription" "ATAA Rates Desktop Application Installer"
VIAddVersionKey "FileVersion" "1.0.0.0"

; Icons
!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"

; Header and Welcome graphics
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "مرحباً بك في برنامج أسعار الصرف$\r$\nشركة عطاء الغري"
!define MUI_WELCOMEPAGE_TEXT "سيقوم هذا المعالج بتثبيت تطبيق ATAA Rates على جهازك بالكامل مع كافة المحركات وقواعد البيانات المدمجة.$\r$\n$\r$\nلا حاجة لتثبيت أي برامج إضافية (Node.js أو Python).$\r$\n$\r$\nاضغط [التالي] للمتابعة."

; =========================================================================
; Pages
; =========================================================================
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

; Finish page with auto-launch option
!define MUI_FINISHPAGE_RUN "$INSTDIR\ATAA Rates.exe"
!define MUI_FINISHPAGE_RUN_TEXT "تشغيل برنامج ATAA Rates الآن"
!define MUI_FINISHPAGE_TEXT "تم تثبيت برنامج ATAA Rates بنجاح على جهازك.$\r$\n$\r$\nتم إنشاء اختصار على سطح المكتب وقائمة ابدأ."
!insertmacro MUI_PAGE_FINISH

; Uninstaller Pages
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; Languages (Arabic and English)
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"

; =========================================================================
; Installer Sections
; =========================================================================
Section "ATAA Rates Application" SecMain
  SetOutPath "$INSTDIR"
  
  ; Store Installation Folder
  WriteRegStr HKCU "Software\ATAARates" "InstallDir" "$INSTDIR"

  ; Copy all application files recursively from installer_payload
  File /r "../installer_payload/*.*"

  ; Explicitly bundle the full dist directory
  SetOutPath "$INSTDIR\dist"
  File "../dist/server.cjs"
  File "../dist/index.html"
  File "../dist/manifest.json"
  File "../dist/favicon.ico"
  File "../dist/app-icon.png"
  File "../dist/sw.js"
  SetOutPath "$INSTDIR\dist\icons"
  File /nonfatal "../public/icons/*.png"
  SetOutPath "$INSTDIR\dist\assets"
  File "../dist/assets/*.js"
  File "../dist/assets/*.css"

  ; Ensure SSL certs folder exists cleanly
  CreateDirectory "$INSTDIR\certs"

  ; Bundle Client Installer Package for 100% offline client exports on the user's PC
  SetOutPath "$INSTDIR\packages"
  File "/oname=ATAA-Rates-Client-Setup.exe" "../ATAA-Rates-Client-Setup.exe"
  File "/oname=ATAA-Rates-TV.apk" "../public/ATAA-Rates-TV.apk"

  SetOutPath "$INSTDIR"

  ; Create Uninstaller
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Create Desktop Shortcuts
  CreateShortCut "$DESKTOP\ATAA Rates.lnk" "$INSTDIR\ATAA Rates.exe" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "ATAA Rates"
  CreateShortCut "$DESKTOP\Start Server.lnk" "$INSTDIR\start_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Start ATAA Rates Server"
  CreateShortCut "$DESKTOP\Diagnose Server.lnk" "$INSTDIR\diagnose_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Diagnose ATAA Rates Server"

  ; Create Start Menu Shortcuts
  CreateDirectory "$SMPROGRAMS\ATAA Rates"
  CreateShortCut "$SMPROGRAMS\ATAA Rates\ATAA Rates.lnk" "$INSTDIR\ATAA Rates.exe" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "ATAA Rates"
  CreateShortCut "$SMPROGRAMS\ATAA Rates\Start Server.lnk" "$INSTDIR\start_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Start Server"
  CreateShortCut "$SMPROGRAMS\ATAA Rates\Diagnose Server.lnk" "$INSTDIR\diagnose_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Diagnose Server"
  CreateShortCut "$SMPROGRAMS\ATAA Rates\Uninstall ATAA Rates.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0

  ; Register in Windows Settings > Apps & Features
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "DisplayName" "ATAA Rates"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "Publisher" "Ataa Al-Ghari Exchange"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "DisplayIcon" "$INSTDIR\app.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "NoRepair" 1

  ; Calculate installed size for Windows Settings
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates" "EstimatedSize" "$0"
SectionEnd

; =========================================================================
; Uninstaller Section
; =========================================================================
Section "Uninstall"
  ; Stop only node instances running from our install directory
  ExecShell "" "powershell" '-NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process -Filter ''Name=\"node.exe\"'' | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith(''$INSTDIR'', [System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"' SW_HIDE
  Sleep 500

  ; Remove shortcuts
  Delete "$DESKTOP\ATAA Rates.lnk"
  Delete "$DESKTOP\Start Server.lnk"
  Delete "$DESKTOP\Diagnose Server.lnk"
  Delete "$SMPROGRAMS\ATAA Rates\ATAA Rates.lnk"
  Delete "$SMPROGRAMS\ATAA Rates\Start Server.lnk"
  Delete "$SMPROGRAMS\ATAA Rates\Diagnose Server.lnk"
  Delete "$SMPROGRAMS\ATAA Rates\Uninstall ATAA Rates.lnk"
  RMDir "$SMPROGRAMS\ATAA Rates"

  ; Remove Registry Keys
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ATAARates"
  DeleteRegKey HKCU "Software\ATAARates"

  ; Remove Installed Files (preserve database if desired or clean uninstall)
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\dist"
  RMDir /r "$INSTDIR\packages"
  RMDir /r "$INSTDIR\scripts"
  Delete "$INSTDIR\ATAA Rates.exe"
  Delete "$INSTDIR\app.ico"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\web.config"
  Delete "$INSTDIR\*.bat"

  ; Remove instdir if empty
  RMDir /r "$INSTDIR\data"
  RMDir "$INSTDIR"
SectionEnd
