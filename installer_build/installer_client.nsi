Unicode True
SetCompressor /SOLID lzma
RequestExecutionLevel user

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

; =========================================================================
; General Settings - Clean Client Edition
; =========================================================================
Name "نظام أسعار الصرف - نسخة العميل"
Caption "Exchange Rates Setup - تثبيت نظام أسعار الصرف للعميل"
OutFile "../ATAA-Rates-Client-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Exchange Rates"
InstallDirRegKey HKCU "Software\ExchangeRatesClient" "InstallDir"

VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Exchange Rates Client Edition"
VIAddVersionKey "CompanyName" "Exchange Solutions"
VIAddVersionKey "LegalCopyright" "© 2026 All rights reserved."
VIAddVersionKey "FileDescription" "Exchange Rates Desktop Application - Clean Client Edition"
VIAddVersionKey "FileVersion" "1.0.0.0"

!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "مرحباً بك في برنامج أسعار الصرف$\r$\n(نسخة العميل المستقلة)"
!define MUI_WELCOMEPAGE_TEXT "سيقوم هذا المعالج بتثبيت نسخة نظيفة وجاهزة تماماً من برنامج أسعار الصرف على جهازك.$\r$\n$\r$\nالنسخة نظيفة وخالية من أي أسعار سابقة وبحساب المدير فقط، وجاهزة لإدخال اسم شركتك وعملاتك وأسعارك الخاصة.$\r$\n$\r$\nاضغط [التالي] للمتابعة."

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_RUN "$INSTDIR\ATAA Rates.exe"
!define MUI_FINISHPAGE_RUN_TEXT "تشغيل برنامج أسعار الصرف الآن"
!define MUI_FINISHPAGE_TEXT "تم تثبيت نسخة العميل بنجاح على جهازك.$\r$\n$\r$\nتم إنشاء اختصار على سطح المكتب وقائمة ابدأ."
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"

Section "Client Application" SecMain
  SetOutPath "$INSTDIR"
  
  WriteRegStr HKCU "Software\ExchangeRatesClient" "InstallDir" "$INSTDIR"

  ; Copy clean client files
  File /r "../client_installer_payload\*.*"

  ; Explicitly bundle the full dist directory
  SetOutPath "$INSTDIR\dist"
  File "../dist\server.cjs"
  File "../dist\index.html"
  File "../dist\manifest.json"
  File "../dist\favicon.ico"
  File "../dist\app-icon.png"
  File "../dist\sw.js"
  File "../dist\web.config"
  SetOutPath "$INSTDIR\dist\assets"
  File /r "../dist\assets\*.*"
  SetOutPath "$INSTDIR\dist\sounds"
  File /r "../dist\sounds\*.*"
  SetOutPath "$INSTDIR"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateShortCut "$DESKTOP\Exchange Rates.lnk" "$INSTDIR\ATAA Rates.exe" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Exchange Rates"
  CreateShortCut "$DESKTOP\Start Server.lnk" "$INSTDIR\start_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Start Server"
  CreateShortCut "$DESKTOP\Diagnose Server.lnk" "$INSTDIR\diagnose_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Diagnose Server"

  CreateDirectory "$SMPROGRAMS\Exchange Rates"
  CreateShortCut "$SMPROGRAMS\Exchange Rates\Exchange Rates.lnk" "$INSTDIR\ATAA Rates.exe" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Exchange Rates"
  CreateShortCut "$SMPROGRAMS\Exchange Rates\Start Server.lnk" "$INSTDIR\start_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Start Server"
  CreateShortCut "$SMPROGRAMS\Exchange Rates\Diagnose Server.lnk" "$INSTDIR\diagnose_server.bat" "" "$INSTDIR\app.ico" 0 SW_SHOWNORMAL "" "Diagnose Server"
  CreateShortCut "$SMPROGRAMS\Exchange Rates\Uninstall.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "DisplayName" "Exchange Rates Client"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "DisplayIcon" "$INSTDIR\app.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ExecShell "" "taskkill" "/F /IM node.exe" SW_HIDE
  Sleep 500

  Delete "$DESKTOP\Exchange Rates.lnk"
  Delete "$DESKTOP\Start Server.lnk"
  Delete "$DESKTOP\Diagnose Server.lnk"
  Delete "$SMPROGRAMS\Exchange Rates\Exchange Rates.lnk"
  Delete "$SMPROGRAMS\Exchange Rates\Start Server.lnk"
  Delete "$SMPROGRAMS\Exchange Rates\Diagnose Server.lnk"
  Delete "$SMPROGRAMS\Exchange Rates\Uninstall.lnk"
  RMDir "$SMPROGRAMS\Exchange Rates"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExchangeRatesClient"
  DeleteRegKey HKCU "Software\ExchangeRatesClient"

  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\dist"
  RMDir /r "$INSTDIR\scripts"
  Delete "$INSTDIR\ATAA Rates.exe"
  Delete "$INSTDIR\app.ico"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\web.config"
  Delete "$INSTDIR\*.bat"
  RMDir /r "$INSTDIR\data"
  RMDir "$INSTDIR"
SectionEnd
