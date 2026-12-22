; Before 0.3.0 the app was called Filebench and installed in a folder of that name. Once the new one is in place, run the
; old one's own uninstaller. It's silent and isn't told to delete app data, so settings, keys and saved files stay.
!define OLDNAME "Filebench"

!macro NSIS_HOOK_POSTINSTALL
  Push $R0
  Push $R1
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLDNAME}" "UninstallString"
  ${If} $R0 != ""
    StrCpy $R0 $R0 -1 1   ; without its quotes
    ${GetParent} $R0 $R1
    ${If} ${FileExists} "$R0"
      ; an update doesn't make shortcuts, because it expects them to be there: replace the old ones, if they still are
      ${If} ${FileExists} "$SMPROGRAMS\${OLDNAME}.lnk"
        CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
        !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      ${EndIf}
      ${If} ${FileExists} "$DESKTOP\${OLDNAME}.lnk"
        CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
        !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
      ${EndIf}
      ExecWait '"$R0" /S _?=$R1'   ; _? makes it wait, and leaves its own file for us to delete
      Delete "$R0"
      RMDir "$R1"
    ${EndIf}
  ${EndIf}
  Pop $R1
  Pop $R0
!macroend
