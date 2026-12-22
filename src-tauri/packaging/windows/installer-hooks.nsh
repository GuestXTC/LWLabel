; LWLabel Explorer preview handler registration (per-user HKCU).
; Tauri's NSIS bundler includes this file via bundle.windows.nsis.installerHooks.
; The preview DLL is 64-bit, while NSIS runs as a 32-bit process, so built-in
; RegDLL/UnRegDLL cannot load it. Invoke the 64-bit regsvr32 explicitly via the
; WOW64 Sysnative alias (falls back to the native path on 32-bit Windows).

!macro LWLabel_PreviewReg
  IfFileExists "$INSTDIR\resources\lwlabel-preview.dll" lwlabel_preview_reg
  Goto lwlabel_preview_reg_done
lwlabel_preview_reg:
  IfFileExists "$WINDIR\Sysnative\regsvr32.exe" lwlabel_preview_reg_64
  ExecWait '"$SYSDIR\regsvr32.exe" /s "$INSTDIR\resources\lwlabel-preview.dll"'
  Goto lwlabel_preview_reg_done
lwlabel_preview_reg_64:
  ExecWait '"$WINDIR\Sysnative\regsvr32.exe" /s "$INSTDIR\resources\lwlabel-preview.dll"'
lwlabel_preview_reg_done:
!macroend

!macro LWLabel_PreviewUnreg
  IfFileExists "$INSTDIR\resources\lwlabel-preview.dll" lwlabel_preview_unreg
  Goto lwlabel_preview_unreg_done
lwlabel_preview_unreg:
  IfFileExists "$WINDIR\Sysnative\regsvr32.exe" lwlabel_preview_unreg_64
  ExecWait '"$SYSDIR\regsvr32.exe" /s /u "$INSTDIR\resources\lwlabel-preview.dll"'
  Goto lwlabel_preview_unreg_done
lwlabel_preview_unreg_64:
  ExecWait '"$WINDIR\Sysnative\regsvr32.exe" /s /u "$INSTDIR\resources\lwlabel-preview.dll"'
lwlabel_preview_unreg_done:
!macroend

; The preview DLL is loaded into Explorer's prevhost.exe while a preview pane is
; open; stop it before copying/removing files so the DLL is not left locked.
!macro LWLabel_ClosePrevhost
  nsExec::Exec 'taskkill /f /im prevhost.exe'
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro LWLabel_ClosePrevhost
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro LWLabel_PreviewReg
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro LWLabel_ClosePrevhost
  !insertmacro LWLabel_PreviewUnreg
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Fallback cleanup in case the DLL was already missing or could not unregister.
  DeleteRegKey HKCU "Software\Classes\CLSID\{B6D8E6F2-6C1B-4B7E-9D0E-2D5B2C8F7A41}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\PreviewHandlers\{B6D8E6F2-6C1B-4B7E-9D0E-2D5B2C8F7A41}"
  DeleteRegKey HKCU "Software\Classes\.lw\ShellEx\{8895B1C6-B41F-4C1C-A562-0D564250836F}"
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.lw\ShellEx\{8895B1C6-B41F-4C1C-A562-0D564250836F}"
  DeleteRegKey HKCU "Software\Classes\LWLabel.Design\ShellEx\{8895B1C6-B41F-4C1C-A562-0D564250836F}"
!macroend